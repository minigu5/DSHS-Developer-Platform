"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";

import { ToggleChip } from "@/components/forms/toggle-chip";
import { BannedNotice } from "@/components/shared/banned-notice";
import Link from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMyBan } from "@/lib/admin/use-my-ban";
import { sendFeedback } from "@/lib/feedback/actions";
import { FEEDBACK_KINDS, FEEDBACK_KIND_LABEL, FEEDBACK_MAX_LENGTH, type FeedbackKind } from "@/lib/feedback/schema";
import { createClient } from "@/lib/supabase/client";

/** 의견 보내기 창 — 푸터·프로필 메뉴가 연다. 로그인한 사람만 보낼 수 있고, 지금 보는 페이지 경로가 같이 간다. */
export function FeedbackDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const pathname = usePathname();
  const ban = useMyBan();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // 창이 열릴 때마다 로그인 여부를 다시 본다(열어 둔 채 로그인·로그아웃한 경우 대비)
  useEffect(() => {
    if (!open) return;
    let alive = true;
    createClient()
      .auth.getUser()
      .then(({ data: { user } }) => {
        if (alive) setSignedIn(Boolean(user));
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const result = await sendFeedback({ kind, content, pagePath: pathname });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("의견을 보냈어요. 고마워요!");
      setContent("");
      onOpenChange(false);
    });
  };

  const blocked = ban.banned;
  const canSend = signedIn === true && !blocked && content.trim().length > 0 && !pending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading">의견 보내기</DialogTitle>
          <DialogDescription>버그나 아이디어를 개발자에게 바로 보내요.</DialogDescription>
        </DialogHeader>

        {signedIn === false ? (
          <div className="grid gap-3 text-sm text-zinc-600 dark:text-zinc-400">
            <p>로그인하면 의견을 보낼 수 있어요.</p>
            <Link
              href={`/login?next=${encodeURIComponent(pathname)}`}
              className="inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              로그인하러 가기
            </Link>
          </div>
        ) : (
          <div className="grid min-w-0 gap-4">
            <div role="group" aria-label="의견 종류" className="flex flex-wrap gap-2">
              {FEEDBACK_KINDS.map((k) => (
                <ToggleChip key={k} pressed={kind === k} onToggle={() => setKind(k)} label={FEEDBACK_KIND_LABEL[k]} />
              ))}
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="feedback-content" className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                내용
              </label>
              <textarea
                id="feedback-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={FEEDBACK_MAX_LENGTH}
                rows={6}
                placeholder="어떤 점이 불편했는지, 어떤 기능이 있으면 좋겠는지 적어 주세요."
                className="min-w-0 resize-y rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              />
              <p className="flex justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="min-w-0 truncate">지금 보는 페이지({pathname})도 함께 보내요.</span>
                <span className="shrink-0 tabular-nums">
                  {content.length} / {FEEDBACK_MAX_LENGTH}
                </span>
              </p>
            </div>

            {blocked && <BannedNotice until={ban.until} />}
            {error && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            <Button type="button" onClick={submit} disabled={!canSend} className="h-11 rounded-full">
              {pending ? "보내는 중…" : "보내기"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** 푸터처럼 서버 컴포넌트 안에 끼워 넣는 열기 버튼 — 눌러 창을 연다. */
export function FeedbackButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      <FeedbackDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
