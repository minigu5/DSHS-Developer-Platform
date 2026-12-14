"use server";

import { banNoticeFor } from "@/lib/admin/guard";
import { createClient } from "@/lib/supabase/server";

import { notifyFeedback } from "./notify";
import { parseFeedback } from "./schema";

export type SendFeedbackResult = { ok: true } | { ok: false; error: string };

/** 의견 저장 + 구글 챗 알림. 알림이 실패해도(미설정·오류·시간 초과) 저장 결과에는 영향이 없다. */
export async function sendFeedback(input: {
  kind: string;
  content: string;
  pagePath?: string;
}): Promise<SendFeedbackResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "로그인이 필요해요." };

  const parsed = parseFeedback(input);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  // 사용자 키로 INSERT 만 한다(읽기 권한이 없어 select 는 붙이지 않는다)
  const { error } = await supabase.from("feedback").insert({
    user_id: user.id,
    kind: parsed.data.kind,
    content: parsed.data.content,
    page_path: parsed.data.pagePath,
  });
  if (error) {
    if (error.message.includes("user_banned")) {
      return { ok: false, error: (await banNoticeFor(user.id)) ?? "지금은 의견을 보낼 수 없어요." };
    }
    if (error.message.includes("feedback_rate_limited")) {
      return { ok: false, error: "의견을 너무 자주 보냈어요. 잠시 뒤에 다시 보내 주세요." };
    }
    return { ok: false, error: "의견을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요." };
  }

  const { data: profile } = await supabase.from("users").select("nickname").eq("id", user.id).maybeSingle();
  await notifyFeedback({
    kind: parsed.data.kind,
    nickname: profile?.nickname ?? "이름 없음",
    content: parsed.data.content,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "https://dshs.dev",
  });

  return { ok: true };
}
