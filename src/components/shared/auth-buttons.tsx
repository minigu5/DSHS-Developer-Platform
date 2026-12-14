"use client";

import { useEffect, useState } from "react";
import Link from "@/components/shared/link";
import { useRouter } from "next/navigation";
import { LogOut, MessageSquare, Moon, ShieldCheck, Sun, User as UserIcon } from "lucide-react";
import { useTheme } from "next-themes";
import type { User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FeedbackDialog } from "@/components/feedback/feedback-dialog";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { fetchIsAdmin } from "@/lib/admin/is-admin-client";

export function AuthButtons() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<{ nickname: string | null; full_name: string | null; avatar_url: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {
    const getUser = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user ?? null);
      if (session?.user) {
        const { data } = await supabase.from('users').select('nickname, full_name, avatar_url').eq('id', session.user.id).single();
        if (data) {
          setProfile(data);
        }
        fetchIsAdmin().then(setIsAdmin);
      }
      setLoading(false);
    };

    getUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setUser(session?.user ?? null);
        if (session?.user) {
          const { data } = await supabase.from('users').select('nickname, full_name, avatar_url').eq('id', session.user.id).single();
          if (data) {
            setProfile(data);
          }
          fetchIsAdmin().then(setIsAdmin);
        } else {
          setProfile(null);
          setIsAdmin(false);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.refresh();
  };

  if (loading) {
    return <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800" aria-hidden />;
  }

  if (user) {
    const avatarUrl = profile?.avatar_url || user.user_metadata?.avatar_url;
    
    // Fallback chain for display name
    const actualFullName = profile?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "User";
    const displayName = profile?.nickname || actualFullName;
    
    const initials = displayName.substring(0, 2).toUpperCase();

    return (
      <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`${displayName} 계정 메뉴`} className="relative h-9 w-9 rounded-full outline-none ring-2 ring-transparent hover:ring-zinc-300 dark:hover:ring-zinc-700 focus-visible:ring-blue-600 transition-[box-shadow] cursor-pointer">
          <Avatar className="h-9 w-9">
            <AvatarImage src={avatarUrl} alt="" />
            <AvatarFallback className="bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200 font-bold text-xs">{initials}</AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56" align="end">
          <div className="flex items-center justify-start gap-2 p-2 text-sm">
            <div className="flex flex-col space-y-1 leading-none">
              <p className="font-medium text-zinc-900 dark:text-white">{displayName}</p>
              <p className="w-[200px] truncate text-xs text-zinc-500 dark:text-zinc-400">
                {user.email}
              </p>
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => router.push('/me')} className="cursor-pointer">
            <UserIcon className="mr-2 h-4 w-4" aria-hidden />
            <span>내 페이지</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setFeedbackOpen(true)} className="cursor-pointer">
            <MessageSquare className="mr-2 h-4 w-4" aria-hidden />
            <span>의견 보내기</span>
          </DropdownMenuItem>
          {isAdmin && (
            <DropdownMenuItem onClick={() => router.push('/admin')} className="cursor-pointer">
              <ShieldCheck className="mr-2 h-4 w-4" aria-hidden />
              <span>관리자</span>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setTheme(isDark ? "light" : "dark")} className="cursor-pointer">
            {isDark ? <Sun className="mr-2 h-4 w-4" aria-hidden /> : <Moon className="mr-2 h-4 w-4" aria-hidden />}
            <span>{isDark ? "라이트 모드로 전환" : "다크 모드로 전환"}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleSignOut} className="cursor-pointer text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400">
            <LogOut className="mr-2 h-4 w-4" aria-hidden />
            <span>로그아웃</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
      </>
    );
  }

  return (
    <>
      <div className="hidden sm:block">
        <ThemeToggle />
      </div>
      <Link href="/login" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full font-medium bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700")}>
      로그인
    </Link>
    </>
  );
}
