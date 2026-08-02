"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (user) router.replace(user.is_admin ? "/admin/problems" : "/problems");
    else router.replace("/login");
  }, [user, loading, router]);

  return (
    <div className="flex h-screen items-center justify-center text-muted">
      <span className="font-mono text-[13px]">loading…</span>
    </div>
  );
}
