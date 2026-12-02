"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Emblem, Ornament } from "@/components/Ornament";
import { AdminApiError, login } from "@/lib/adminApi";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Unable to sign in. Is the API running?");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-midnight px-5 py-16">
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(circle at 15% 10%, rgba(181,139,70,0.32), transparent 42%), radial-gradient(circle at 85% 85%, rgba(181,139,70,0.18), transparent 46%)",
        }}
      />
      <div className="relative w-full max-w-md">
        <div className="mb-8 text-center">
          <Emblem className="mx-auto h-16 w-16" />
          <h1 className="display mt-5 text-3xl text-parchment">Beyt Yisrael Ministries</h1>
          <p className="mt-2 text-[10.5px] uppercase tracking-[0.24em] text-gold">Ministry administration</p>
        </div>

        <form
          onSubmit={submit}
          className="border border-white/10 bg-parchment/[0.97] px-7 py-8 shadow-soft sm:px-9"
        >
          <h2 className="font-display text-2xl font-semibold text-midnight">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Manage the site’s pages, copy and images.</p>

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="field-label">Email</span>
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="field-input"
                placeholder="you@example.org"
              />
            </label>
            <label className="block">
              <span className="field-label">Password</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="field-input"
                placeholder="••••••••"
              />
            </label>
          </div>

          {error ? (
            <p className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          ) : null}

          <button type="submit" disabled={busy} className="btn-dark mt-6 w-full disabled:opacity-60">
            {busy ? "Signing in…" : "Enter the admin"}
          </button>

          <div className="mt-6 border-t border-ink/10 pt-5 text-center">
            <Link
              href="/"
              className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-slate-400 transition hover:text-midnight"
            >
              ← Return to the website
            </Link>
          </div>
        </form>

        <Ornament className="mt-8 opacity-70" />
      </div>
    </main>
  );
}
