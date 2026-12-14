'use server'

// 관리자 대시보드의 대응 버튼. 액션마다 requireAdmin() 으로 다시 확인한 뒤 서비스 키로 실행하고 admin_actions 에 남긴다.
// 지운 글 내용은 기록하지 않는다. (nav) 밖에 둔다 — Turbopack client→server action 바인딩 문제.

import { revalidatePath } from 'next/cache'

import { deleteCloudinaryImages } from '@/lib/cloudinary-delete'
import { isAllowedEmail, isDeveloper } from '@/lib/constants'
import { getLatestDoc } from '@/lib/guide-wiki/read'
import { revertGuide } from '@/lib/guide-wiki/actions'
import { posterImageUrlsOf } from '@/lib/posters/cleanup'
import { setHungPoster } from '@/lib/posters/hang-db'
import { closeDomainOfPrivateProject } from '@/lib/projects/actions'
import { releaseLiveDomain } from '@/lib/projects/release-domain'
import { createAdminClient } from '@/lib/supabase/server'
import type { Database, Json } from '@/lib/types'

import { cleanLabel } from '@/lib/awards'

import { banUntil, type BanDuration } from './ban'
import { requireAdmin } from './guard'
import { personLabel } from './people'
import { loadFeed } from './read'
import type { ContentKind, FeedItem } from './today'

export type AdminActionResult = { ok: true } | { ok: false; error: string }

const NOT_ADMIN: AdminActionResult = { ok: false, error: '관리자만 할 수 있어요.' }
const FAILED: AdminActionResult = { ok: false, error: '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }

type Admin = ReturnType<typeof createAdminClient>
type ActionLog = Database['public']['Tables']['admin_actions']['Insert']

const CONTENT_KINDS: ContentKind[] = ['project', 'project_comment', 'idea', 'guide', 'profile']
const BAN_DURATIONS: BanDuration[] = ['1d', '7d', '30d', 'forever']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const TABLE: Record<Exclude<ContentKind, 'guide' | 'profile'>, 'projects' | 'project_comments' | 'ideas'> = {
  project: 'projects',
  project_comment: 'project_comments',
  idea: 'ideas',
}

function valid(kind: string, id: string): kind is ContentKind {
  return CONTENT_KINDS.includes(kind as ContentKind) && UUID.test(id)
}

async function record(admin: Admin, row: ActionLog) {
  const { error } = await admin.from('admin_actions').insert(row)
  if (error) console.error('[admin] 기록 실패', error.message)
}

function done(): AdminActionResult {
  revalidatePath('/admin')
  return { ok: true }
}

async function deleteOne(admin: Admin, actorId: string, kind: ContentKind, id: string): Promise<AdminActionResult> {
  if (kind === 'guide') return { ok: false, error: '위키 수정은 되돌리기로 처리해요.' }
  if (kind === 'profile') {
    // 계정은 두고 닉네임·소개만 비운다 — 다음 접속 때 닉네임을 다시 정한다
    const { error } = await admin.from('users').update({ nickname: null, bio: null }).eq('id', id)
    return error ? FAILED : { ok: true }
  }
  // 포스터 그림 주소는 행이 CASCADE 로 사라지기 전에 챙겨 지운 뒤 Cloudinary 에서도 지운다
  let posterUrls: string[] = []
  if (kind === 'project') {
    // 주소가 남은 프로젝트는 삭제 트리거가 막는다 — 먼저 반납
    if (!(await releaseLiveDomain(admin, actorId, id, 'admin_deleted'))) return FAILED
    posterUrls = await posterImageUrlsOf([id])
  }
  const { error } = await admin.from(TABLE[kind]).delete().eq('id', id)
  if (error) {
    console.error('[admin] 삭제 실패', kind, error.message)
    return FAILED
  }
  await deleteCloudinaryImages(posterUrls)
  return { ok: true }
}

export async function adminDeleteContent(kind: ContentKind, id: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!valid(kind, id)) return FAILED
  const admin = createAdminClient()
  const res = await deleteOne(admin, actor.id, kind, id)
  if (!res.ok) return res
  await record(admin, { action: 'delete', target_kind: kind, target_id: id })
  revalidatePath('/explore')
  return done()
}

/** 몰아 올린 묶음에서 가장 먼저 올린 하나만 남기고 지운다 */
export async function adminDeleteBurstExceptFirst(kind: ContentKind, items: { id: string; createdAt: string }[]): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (items.length < 2 || !items.every((i) => valid(kind, i.id))) return FAILED
  const admin = createAdminClient()
  const [, ...rest] = [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  for (const i of rest) {
    const res = await deleteOne(admin, actor.id, kind, i.id)
    if (!res.ok) return res
    await record(admin, { action: 'delete', target_kind: kind, target_id: i.id, detail: { burst: true } })
  }
  revalidatePath('/explore')
  return done()
}

/** 글의 작성자와 익명 여부를 서버에서 다시 찾는다 — 화면에는 작성자 id 를 넘기지 않는다 */
async function authorOf(admin: Admin, kind: ContentKind, id: string): Promise<{ userId: string; anonymous: boolean } | null> {
  switch (kind) {
    case 'project': {
      const { data } = await admin.from('projects').select('author_id, author_role').eq('id', id).maybeSingle()
      return data ? { userId: data.author_id, anonymous: data.author_role === 'anonymous' } : null
    }
    case 'project_comment': {
      const { data } = await admin.from('project_comments').select('user_id, public_user_id').eq('id', id).maybeSingle()
      return data ? { userId: data.user_id, anonymous: data.public_user_id === null } : null
    }
    case 'idea': {
      const { data } = await admin.from('ideas').select('author_id').eq('id', id).maybeSingle()
      return data ? { userId: data.author_id, anonymous: false } : null
    }
    case 'guide': {
      const { data } = await admin.from('guide_revisions').select('author_id').eq('id', id).maybeSingle()
      return data?.author_id ? { userId: data.author_id, anonymous: false } : null
    }
    case 'profile':
      return { userId: id, anonymous: false }
  }
}

async function ban(
  admin: Admin,
  actorId: string,
  target: { userId: string; anonymous: boolean },
  duration: BanDuration,
  reason: string,
  source: { kind: string; id: string } | null,
): Promise<AdminActionResult> {
  if (!BAN_DURATIONS.includes(duration)) return FAILED
  if (target.userId === actorId) return { ok: false, error: '나는 차단할 수 없어요.' }
  const { data: authUser } = await admin.auth.admin.getUserById(target.userId)
  const email = authUser?.user?.email
  if (!email) return { ok: false, error: '사용자를 찾지 못했어요.' }
  const { data: adminRow } = await admin.from('admins').select('user_id').eq('user_id', target.userId).maybeSingle()
  if (isDeveloper(email) || adminRow) return { ok: false, error: '관리자 계정은 차단할 수 없어요.' }

  const { data: hash, error: hashError } = await admin.rpc('email_hash', { p_email: email })
  if (hashError || !hash) return FAILED
  const until = banUntil(duration, new Date())
  const trimmed = reason.trim().slice(0, 200) || null
  const { error } = await admin.from('user_bans').insert({
    user_id: target.userId,
    email_hash: hash,
    until: until?.toISOString() ?? null,
    reason: trimmed,
    from_anonymous: target.anonymous,
    created_by: actorId,
  })
  if (error) {
    console.error('[admin] 차단 실패', error.message)
    return FAILED
  }
  const detail: Json = { duration, ...(source ? { from: `${source.kind}:${source.id}` } : {}) }
  await record(admin, { action: 'ban', target_kind: 'user', target_id: target.userId, target_user_id: target.userId, detail })
  return done()
}

export async function adminBanByContent(kind: ContentKind, id: string, duration: BanDuration, reason: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!valid(kind, id)) return FAILED
  const admin = createAdminClient()
  const target = await authorOf(admin, kind, id)
  if (!target) return { ok: false, error: '글을 찾지 못했어요. 이미 지워졌을 수 있어요.' }
  return ban(admin, actor.id, target, duration, reason, { kind, id })
}

/** 끝난 차단을 다시 걸 때 — banId 로 사람을 찾는다(익명 표시는 그대로 이어받음) */
export async function adminRebanByBan(banId: string, duration: BanDuration, reason: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(banId)) return FAILED
  const admin = createAdminClient()
  const { data } = await admin.from('user_bans').select('user_id, from_anonymous').eq('id', banId).maybeSingle()
  if (!data?.user_id) return { ok: false, error: '탈퇴한 사람이라 다시 차단할 수 없어요.' }
  return ban(admin, actor.id, { userId: data.user_id, anonymous: data.from_anonymous }, duration, reason, { kind: 'ban', id: banId })
}

export async function adminBanUser(userId: string, duration: BanDuration, reason: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(userId)) return FAILED
  return ban(createAdminClient(), actor.id, { userId, anonymous: false }, duration, reason, null)
}

/** 지금 끝낸다 — 기록은 남김 */
export async function adminUnban(banId: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(banId)) return FAILED
  const admin = createAdminClient()
  const { data, error } = await admin.from('user_bans').update({ until: new Date().toISOString() }).eq('id', banId).select('user_id').maybeSingle()
  if (error || !data) return FAILED
  await record(admin, { action: 'unban', target_kind: 'ban', target_id: banId, target_user_id: data.user_id })
  return done()
}

export async function adminDismiss(key: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  const at = key.indexOf(':')
  if (at < 1 || at > 40 || key.length > 120) return FAILED
  const admin = createAdminClient()
  const { error } = await admin.from('admin_dismissals').upsert({ kind: key.slice(0, at), item_id: key.slice(at + 1) })
  if (error) return FAILED
  return done()
}

/** 비공개로 바꾸고 잠근다 — 주인·팀원은 보고 고칠 수 있지만 다시 공개할 수 없다(DB 가드 projects_guard_locked). 이유는 주인에게 보인다 */
export async function adminLockProject(projectId: string, reason: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(projectId)) return FAILED
  const admin = createAdminClient()
  const { error } = await admin.from('projects').update({ visibility: 'private' }).eq('id', projectId)
  if (error) return FAILED
  const { error: lockError } = await admin
    .from('project_locks')
    .upsert({ project_id: projectId, reason: reason.trim().slice(0, 300) || null, created_by: actor.id })
  if (lockError) {
    console.error('[admin] 잠금 실패', lockError.message)
    return { ok: false, error: '비공개로 바꿨지만 잠그지는 못했어요. 다시 시도해 주세요.' }
  }
  // 비공개가 되면 주소도 닫는다(소유자 흐름과 같음)
  const closed = await closeDomainOfPrivateProject(projectId)
  await record(admin, { action: 'lock', target_kind: 'project', target_id: projectId })
  revalidatePath('/explore')
  revalidatePath(`/projects/${projectId}`)
  if (!closed.ok) return { ok: false, error: `잠갔지만 주소는 닫지 못했어요. ${closed.error}` }
  return done()
}

/** 잠금만 푼다 — 비공개는 그대로, 공개로 바꾸는 건 주인이 직접 */
export async function adminUnlockProject(projectId: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(projectId)) return FAILED
  const admin = createAdminClient()
  const { error } = await admin.from('project_locks').delete().eq('project_id', projectId)
  if (error) return FAILED
  await record(admin, { action: 'unlock', target_kind: 'project', target_id: projectId })
  revalidatePath(`/projects/${projectId}`)
  return done()
}

/** 학생이 건 포스터를 상세 페이지에서 내린다(포스터 자체는 남김 — 주인이 포스터 화면에서 지울 수 있음). 올린 그림은 바로 걸리고 관리자는 나중에 검토(사용자 결정 2026-11-07) */
export async function adminUnhangPoster(projectId: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(projectId)) return FAILED
  if (!(await setHungPoster(projectId, null))) return FAILED
  await record(createAdminClient(), { action: 'unhang', target_kind: 'project', target_id: projectId })
  return done()
}

/** 받은 의견의 처리 상태를 바꾼다(새 의견 → 확인함 → 완료). 의견 내용은 기록에 남기지 않는다. */
export async function adminSetFeedbackStatus(id: string, status: 'new' | 'seen' | 'done'): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(id) || !['new', 'seen', 'done'].includes(status)) return FAILED
  const { error } = await createAdminClient().from('feedback').update({ status }).eq('id', id)
  if (error) return FAILED
  return done()
}

/** 크게 지운 위키 수정을 바로 앞 버전으로 되돌린다. 그 뒤에 다른 수정이 있으면 기록 화면에서 직접 */
export async function adminRevertGuide(docKey: string, revNo: number): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  const latest = await getLatestDoc(docKey)
  if (!latest || latest.revNo !== revNo) return { ok: false, error: '그 뒤에 다른 수정이 있어요. 기록 화면에서 직접 되돌려 주세요.' }
  const res = await revertGuide({ key: docKey, targetRev: revNo - 1, baseRev: revNo, reason: '관리자 되돌림' })
  if ('error' in res) return { ok: false, error: res.error }
  if ('conflict' in res) return { ok: false, error: '그 사이에 다른 수정이 저장됐어요. 새로 고쳐 주세요.' }
  await record(createAdminClient(), { action: 'revert', target_kind: 'guide', target_id: `${docKey}@${revNo}` })
  return done()
}

export async function adminFindUsers(query: string): Promise<{ id: string; name: string }[]> {
  const actor = await requireAdmin()
  if (!actor) return []
  const q = query.trim().replace(/[%_,()]/g, '')
  if (q.length < 1) return []
  const { data } = await createAdminClient()
    .from('users')
    .select('id, nickname, full_name')
    .or(`nickname.ilike.%${q}%,full_name.ilike.%${q}%`)
    .limit(10)
  return (data ?? []).map((u) => ({ id: u.id, name: u.nickname || u.full_name || '이름 없음' }))
}

// ───── 이벤트·수상(2026-11-17) — 이벤트를 만들고 프로젝트에 등위를 매기면 목록·상세에 배지가 붙는다 ─────

function refreshAwardPages(projectId?: string) {
  revalidatePath('/explore')
  if (projectId) revalidatePath(`/projects/${projectId}`)
}

export async function adminCreateEvent(name: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  const clean = cleanLabel(name)
  if (!clean) return { ok: false, error: '이벤트 이름을 적어 주세요.' }
  if (clean.length > 60) return { ok: false, error: '이벤트 이름은 60자까지예요.' }
  const admin = createAdminClient()
  const { data, error } = await admin.from('events').insert({ name: clean, created_by: actor.id }).select('id').single()
  if (error) return error.code === '23505' ? { ok: false, error: '같은 이름의 이벤트가 이미 있어요.' } : FAILED
  await record(admin, { action: 'event', target_kind: 'event', target_id: data.id, detail: { op: 'create', name: clean } })
  return done()
}

/** 이벤트를 지우면 그 이벤트의 수상(배지)도 함께 사라진다 */
export async function adminDeleteEvent(eventId: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(eventId)) return FAILED
  const admin = createAdminClient()
  const { error } = await admin.from('events').delete().eq('id', eventId)
  if (error) return FAILED
  await record(admin, { action: 'event', target_kind: 'event', target_id: eventId, detail: { op: 'delete' } })
  refreshAwardPages()
  return done()
}

/** 프로젝트에 등위를 준다 — 같은 이벤트에 이미 있으면 등위만 바꾼다 */
export async function adminSetAward(projectId: string, eventId: string, rankLabel: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(projectId) || !UUID.test(eventId)) return FAILED
  const label = cleanLabel(rankLabel)
  if (!label) return { ok: false, error: '등위를 적어 주세요. (예: 1위)' }
  if (label.length > 20) return { ok: false, error: '등위는 20자까지예요.' }
  const admin = createAdminClient()
  const { error } = await admin
    .from('project_awards')
    .upsert({ project_id: projectId, event_id: eventId, rank_label: label, created_by: actor.id })
  if (error) return FAILED
  await record(admin, { action: 'award', target_kind: 'project', target_id: projectId, detail: { op: 'set', eventId, rank: label } })
  refreshAwardPages(projectId)
  return done()
}

export async function adminRemoveAward(projectId: string, eventId: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(projectId) || !UUID.test(eventId)) return FAILED
  const admin = createAdminClient()
  const { error } = await admin.from('project_awards').delete().eq('project_id', projectId).eq('event_id', eventId)
  if (error) return FAILED
  await record(admin, { action: 'award', target_kind: 'project', target_id: projectId, detail: { op: 'remove', eventId } })
  refreshAwardPages(projectId)
  return done()
}

/** 수상 줄 만들 때 프로젝트 고르기 — 제목으로 찾는다(비공개 포함, 관리자 전용) */
export async function adminFindProjects(query: string): Promise<{ id: string; title: string; isPrivate: boolean }[]> {
  const actor = await requireAdmin()
  if (!actor) return []
  const q = query.trim().replace(/[%_,()]/g, '')
  if (q.length < 1) return []
  const { data } = await createAdminClient().from('projects').select('id, title, visibility').ilike('title', `%${q}%`).order('created_at', { ascending: false }).limit(10)
  return (data ?? []).map((p) => ({ id: p.id, title: p.title, isPrivate: p.visibility === 'private' }))
}

export async function loadMoreFeed(kinds: ContentKind[] | null, before: string): Promise<FeedItem[]> {
  const actor = await requireAdmin()
  if (!actor) return []
  if (kinds && !kinds.every((k) => CONTENT_KINDS.includes(k))) return []
  if (Number.isNaN(Date.parse(before))) return []
  return loadFeed(kinds, before)
}

export type Liker = { userId: string; name: string; at: string; anonymousOwner: boolean }

/**
 * 하트(프로젝트)를 누른 사람 — 관리자만(2026-11-05 사용자 요청). 관리자가 아니면 null.
 * 만든 사람이 자기 익명 프로젝트에 누른 하트(남에게 숨김)도 anonymousOwner 로 표시해 보여 준다.
 */
export async function adminListLikers(id: string): Promise<Liker[] | null> {
  const actor = await requireAdmin()
  if (!actor || !UUID.test(id)) return null
  const admin = createAdminClient()
  const { data } = await admin
    .from('project_hearts')
    .select('user_id, created_at, by_anonymous_owner, user:users(nickname, full_name)')
    .eq('project_id', id)
    .order('created_at', { ascending: false })
  const rows = data?.map((r) => ({ ...r, anonymousOwner: r.by_anonymous_owner }))
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    name: personLabel(Array.isArray(r.user) ? r.user[0] : r.user),
    at: r.created_at,
    anonymousOwner: r.anonymousOwner,
  }))
}

/**
 * 관리자 추가 — 이메일로 찾는다(한 번이라도 로그인해 users 에 있는 사람만). 관리자끼리 서로 추가·삭제할 수 있다(2026-11-17 사용자 결정).
 * 최초 관리자(DEVELOPER_EMAIL)는 표에 없고 DB 함수에 박혀 있어 지울 수 없다.
 */
export async function adminAddAdmin(email: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  const clean = email.trim().toLowerCase()
  if (!clean) return { ok: false, error: '이메일을 입력해 주세요.' }
  if (!isAllowedEmail(clean)) return { ok: false, error: '학교 이메일(@ts.hs.kr)만 추가할 수 있어요.' }
  if (isDeveloper(clean)) return { ok: false, error: '이미 최초 관리자예요.' }
  const admin = createAdminClient()
  const { data: target } = await admin.from('users').select('id').eq('email', clean).maybeSingle()
  if (!target) return { ok: false, error: '아직 로그인한 적 없는 계정이에요. 그 사람이 한 번 로그인한 뒤에 추가해 주세요.' }
  const { error } = await admin.from('admins').insert({ user_id: target.id, added_by: actor.id })
  if (error) {
    if (error.code === '23505') return { ok: false, error: '이미 관리자예요.' }
    console.error('[admin] 관리자 추가 실패', error.message)
    return FAILED
  }
  await record(admin, { action: 'admin_add', target_kind: 'user', target_user_id: target.id })
  return done()
}

/** 관리자 삭제 — 최초 관리자(표에 없음)와 나 자신은 못 뺀다 */
export async function adminRemoveAdmin(userId: string): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  if (!actor) return NOT_ADMIN
  if (!UUID.test(userId)) return FAILED
  if (userId === actor.id) return { ok: false, error: '나 자신은 뺄 수 없어요. 다른 관리자에게 부탁해 주세요.' }
  const admin = createAdminClient()
  const { data, error } = await admin.from('admins').delete().eq('user_id', userId).select('user_id')
  if (error) {
    console.error('[admin] 관리자 삭제 실패', error.message)
    return FAILED
  }
  if (!data?.length) return { ok: false, error: '이 계정은 뺄 수 없어요.' }
  await record(admin, { action: 'admin_remove', target_kind: 'user', target_user_id: userId })
  return done()
}
