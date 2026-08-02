"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user && !user.is_admin) router.replace("/problems");
  }, [loading, user, router]);

  if (!user?.is_admin) {
    return (
      <div className="flex h-full items-center justify-center text-muted">
        <span className="font-mono text-[13px]">checking access…</span>
      </div>
    );
  }
  return <>{children}</>;
}
