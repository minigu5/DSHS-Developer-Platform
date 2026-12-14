"use client";

import Link from "@/components/shared/link";
import { SMALL_BTN, useAdminAction } from "@/components/admin/confirm-action";
import { adminSetFeedbackStatus } from "@/lib/admin/actions";
import type { FeedbackView } from "@/lib/admin/read";
import { FEEDBACK_KIND_LABEL } from "@/lib/feedback/schema";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<FeedbackView["status"], string> = { new: "새 의견", seen: "확인함", done: "완료" };

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** 받은 의견 목록 — 새 의견이 위, 줄마다 "확인함"·"완료"로 상태를 바꾼다. */
export function FeedbackList({ items }: { items: FeedbackView[] }) {
  const { pending, run } = useAdminAction();

  if (items.length === 0) {
    return <p className="rounded-3xl border border-zinc-200 px-6 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">받은 의견이 아직 없어요.</p>;
  }

  return (
    <ul className="grid gap-3">
      {items.map((f) => (
        <li key={f.id} className={cn("min-w-0 rounded-3xl border p-5", f.status === "new" ? "border-rose-200 dark:border-rose-900/60" : "border-zinc-200 dark:border-zinc-800")}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{FEEDBACK_KIND_LABEL[f.kind]}</span>
            <span>{f.nickname ?? "이름 없음"}</span>
            <span aria-hidden>·</span>
            <time dateTime={f.createdAt}>{dateLabel(f.createdAt)}</time>
            <span aria-hidden>·</span>
            <span className={cn(f.status === "new" && "font-semibold text-rose-700 dark:text-rose-300")}>{STATUS_LABEL[f.status]}</span>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-zinc-800 dark:text-zinc-200">{f.content}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {f.pagePath && (
              <Link href={f.pagePath} className="min-w-0 max-w-full truncate text-xs text-blue-700 underline underline-offset-4 dark:text-blue-400">
                {f.pagePath}
              </Link>
            )}
            <span className="ml-auto flex gap-2">
              <button
                type="button"
                disabled={pending || f.status === "seen"}
                onClick={() => run(() => adminSetFeedbackStatus(f.id, "seen"), "확인함으로 바꿨어요.")}
                className={SMALL_BTN}
              >
                확인함
              </button>
              <button
                type="button"
                disabled={pending || f.status === "done"}
                onClick={() => run(() => adminSetFeedbackStatus(f.id, "done"), "완료로 바꿨어요.")}
                className={SMALL_BTN}
              >
                완료
              </button>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
