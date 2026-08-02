"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Logo } from "./brand";
import {
  CalendarIcon,
  ChartIcon,
  CheckSquareIcon,
  ListIcon,
  LogOutIcon,
  UsersIcon,
} from "./icons";

type NavItem = { href: string; label: string; icon: React.ReactNode };

const participantNav: NavItem[] = [
  { href: "/problems", label: "Problems", icon: <ListIcon /> },
  { href: "/leaderboard", label: "Leaderboard", icon: <ChartIcon /> },
];

const adminNav: NavItem[] = [
  { href: "/admin/problems", label: "Problems", icon: <ListIcon /> },
  { href: "/admin/submissions", label: "Submissions", icon: <CheckSquareIcon /> },
  { href: "/admin/participants", label: "Participants", icon: <UsersIcon /> },
  { href: "/admin/event", label: "Event", icon: <CalendarIcon /> },
];

export function Sidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = !!user?.is_admin;
  const nav = isAdmin ? adminNav : participantNav;
  const initials = (user?.name || "?")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <aside className="flex w-[236px] flex-shrink-0 flex-col border-r border-border bg-bg px-3 py-4">
      <div className="flex items-center gap-2.5 px-2 pb-[18px] pt-1.5">
        <Logo />
        <span className="text-[15px] font-bold tracking-[-0.01em]">smallo</span>
        {isAdmin ? (
          <span className="ml-auto rounded-[4px] bg-orange-tint px-1.5 py-0.5 font-mono text-[10px] font-semibold text-orange-strong">
            ADMIN
          </span>
        ) : (
          <span className="ml-auto rounded-[4px] bg-accepted-tint px-1.5 py-0.5 font-mono text-[10px] font-medium text-accepted">
            LIVE
          </span>
        )}
      </div>

      <div className="px-2 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
        {isAdmin ? "Manage" : "Compete"}
      </div>

      <nav className="flex flex-col gap-0.5">
        {nav.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded-md px-2 py-2 text-[14px] ${
                active
                  ? "bg-surface-2 font-semibold text-ink"
                  : "font-medium text-muted hover:bg-surface"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex items-center gap-2.5 border-t border-border pt-3">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue text-[12px] font-semibold text-white">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold leading-tight">
            {user?.name}
          </div>
          <div className="text-[11px] text-muted">
            {isAdmin ? "Admin" : "Participant"}
          </div>
        </div>
        <button
          onClick={() => {
            logout();
            router.push("/login");
          }}
          title="Sign out"
          className="text-muted hover:text-ink"
        >
          <LogOutIcon />
        </button>
      </div>
    </aside>
  );
}
