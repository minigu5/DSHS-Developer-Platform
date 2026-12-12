// 사이트가 자기 아이콘을 다른 곳에서 못 쓰게 막으면(CORP) 공개 favicon 서비스에 기대야 했는데, 그쪽이 가끔 "아이콘 없음" 자리표시자를
// 줘서 깨졌다(2026-12-12 scilingo, 아이폰). 그래서 서버가 아이콘을 받아 우리 Cloudinary(dshs/)에 다시 올려 쓴다.
// Cloudinary SDK 를 쓰므로 server-only 경로(route handler)에서만 부른다.

import { cloudinary } from './cloudinary'
import { fetchIconBytes, resolveFaviconDetailed } from './favicon.ts'

/** 우리가 다시 올린 아이콘인지(자동 아이콘이 Cloudinary 주소면 이 경로로 올린 것) */
export function isRehostedIcon(iconUrl: string | null): boolean {
  return !!iconUrl && /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/(?:[^/]+\/)*dshs\//.test(iconUrl)
}

/** 막힌 사이트 아이콘을 받아 Cloudinary 에 올리고 주소를 돌려준다. 막힌 아이콘이 없거나 받기·올리기에 실패하면 null */
export async function rehostBlockedIcon(siteUrl: string, blockedUrl?: string | null): Promise<string | null> {
  const source = blockedUrl ?? (await resolveFaviconDetailed(siteUrl)).blocked
  if (!source) return null
  const icon = await fetchIconBytes(source)
  if (!icon) return null
  try {
    const result = await cloudinary.uploader.upload(`data:${icon.type};base64,${Buffer.from(icon.bytes).toString('base64')}`, {
      folder: 'dshs',
      resource_type: 'image',
    })
    return result.secure_url
  } catch {
    return null
  }
}
