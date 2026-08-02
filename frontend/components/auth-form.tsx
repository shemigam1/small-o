"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { ApiError } from "@/lib/api";
import { Logo } from "./brand";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user = isRegister
        ? await register(name, email, password)
        : await login(email, password);
      router.replace(user.is_admin ? "/admin/problems" : "/problems");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <div
      className="flex h-screen items-center justify-center"
      style={{
        background:
          "radial-gradient(120% 70% at 50% -5%, #FFF6EF 0%, var(--bg) 55%)",
      }}
    >
      <div className="w-full max-w-[392px] px-4">
        <div className="mb-7 flex items-center gap-2.5">
          <Logo size={30} />
          <span className="text-[16px] font-bold tracking-[-0.01em]">smallo</span>
        </div>

        <form
          onSubmit={submit}
          className="rounded-xl border border-border bg-bg p-7"
          style={{ boxShadow: "0 1px 2px rgba(11,18,32,.04),0 12px 32px rgba(11,18,32,.06)" }}
        >
          <h1 className="m-0 text-[22px] font-semibold tracking-[-0.02em]">
            {isRegister ? "Create account" : "Sign in"}
          </h1>
          <p className="mb-5 mt-1 text-[14px] text-muted">
            {isRegister
              ? "Join the event. The first account created becomes the admin."
              : "Welcome back. Pick up where you left off."}
          </p>

          {isRegister && (
            <Field
              label="Name"
              value={name}
              onChange={setName}
              type="text"
              placeholder="Ada Lovelace"
            />
          )}
          <Field
            label="Email"
            value={email}
            onChange={setEmail}
            type="email"
            placeholder="you@example.com"
          />
          <Field
            label="Password"
            value={password}
            onChange={setPassword}
            type="password"
            placeholder="••••••••••"
            hint={isRegister ? "min 8 characters" : undefined}
          />

          {error && (
            <div className="mb-3 rounded-md border border-[#FBD5D2] bg-failed-tint px-3 py-2 text-[13px] text-failed">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex h-10 w-full items-center justify-center rounded-md bg-blue text-[14px] font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {busy ? "…" : isRegister ? "Create account" : "Sign in"}
          </button>

          <div className="my-[18px] flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[12px] text-muted">or</span>
            <div className="h-px flex-1 bg-border" />
          </div>

          <Link
            href={isRegister ? "/login" : "/register"}
            className="flex h-10 w-full items-center justify-center rounded-md border border-border bg-bg text-[14px] font-medium hover:bg-surface"
          >
            {isRegister ? "I already have an account" : "Create an account"}
          </Link>
        </form>

        <p className="mt-[18px] text-center text-[12px] text-muted">
          smallo · self-hosted for the event · <span className="font-mono">v1.0</span>
        </p>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className="mb-3.5">
      <label className="mb-1.5 flex items-center justify-between text-[13px] font-medium">
        {label}
        {hint && <span className="font-normal text-muted">{hint}</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required
        className="h-[38px] w-full rounded-[4px] border border-border bg-surface px-[11px] text-[14px] outline-none focus:border-blue focus:bg-bg focus:ring-[3px] focus:ring-blue-tint"
      />
    </div>
  );
}
