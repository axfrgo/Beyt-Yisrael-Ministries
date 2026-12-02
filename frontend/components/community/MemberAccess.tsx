"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { communityApi } from "@/lib/community";

export default function MemberAccess() {
  const router = useRouter();
  const [join, setJoin] = useState({ name: "", email: "", username: "", password: "" });
  const [signIn, setSignIn] = useState({ identifier: "", password: "" });
  const [busy, setBusy] = useState<"" | "join" | "signin">("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy("join");
    setError(null);
    try {
      const result = await communityApi.register(join);
      setNotice(
        result.verification_sent
          ? "Check your email for a verification link. You can browse now, but market contacts stay hidden until the address is verified."
          : "Your account is open. We could not send the verification email just now; use the resend option in the market or community area later.",
      );
      setError(null);
      setBusy("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create your account.");
      setBusy("");
    }
  };

  const enter = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy("signin");
    setError(null);
    try {
      const result = await communityApi.login(signIn);
      if (!result.member.email_verified) {
        setNotice(
          "You are signed in, but your email is not verified yet. Open the market account page to resend the verification link; market contacts stay hidden until it is confirmed.",
        );
        setBusy("");
        return;
      }
      router.push("/community");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign you in.");
      setBusy("");
    }
  };

  return (
    <section className="container-page py-12 sm:py-16">
      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={createAccount} className="border border-ink/10 bg-white p-7 shadow-card">
          <p className="eyebrow">New member</p>
          <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">Create your account</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink/60">
            Every profile is public, so brothers and sisters can find one another. Your email is never shown
            on your profile.
          </p>

          <div className="mt-6 grid gap-4">
            <label className="block">
              <span className="field-label">Your name</span>
              <input
                required
                minLength={2}
                maxLength={80}
                value={join.name}
                onChange={(event) => setJoin({ ...join, name: event.target.value })}
                className="field-input"
                placeholder="How your name appears publicly"
              />
            </label>
            <label className="block">
              <span className="field-label">Email</span>
              <input
                required
                type="email"
                autoComplete="email"
                value={join.email}
                onChange={(event) => setJoin({ ...join, email: event.target.value })}
                className="field-input"
                placeholder="you@example.org"
              />
            </label>
            <label className="block">
              <span className="field-label">Username</span>
              <input
                required
                minLength={3}
                maxLength={30}
                autoComplete="username"
                value={join.username}
                onChange={(event) => setJoin({ ...join, username: event.target.value })}
                className="field-input"
                placeholder="e.g. shalom_ben"
              />
              <span className="mt-1 block text-[11px] text-ink/40">
                3 to 30 letters, numbers or underscores. Your profile lives at /community/username.
              </span>
            </label>
            <label className="block">
              <span className="field-label">Password</span>
              <input
                required
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={join.password}
                onChange={(event) => setJoin({ ...join, password: event.target.value })}
                className="field-input"
                placeholder="At least 8 characters"
              />
            </label>
          </div>

          <button type="submit" disabled={Boolean(busy)} className="btn-dark mt-6 w-full disabled:opacity-60">
            {busy === "join" ? "Creating your account…" : "Join the community"}
          </button>
        </form>

        <div className="space-y-6">
          <form onSubmit={enter} className="border border-ink/10 bg-midnight p-7 text-parchment shadow-soft">
            <p className="eyebrow">Already with us</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-parchment">Sign in</h2>
            <p className="mt-2 text-sm leading-relaxed text-parchment/60">
              Enter the email or username you chose, then your password.
            </p>

            <div className="mt-6 grid gap-4">
              <label className="block">
                <span className="field-label text-parchment/50">Email or username</span>
                <input
                  required
                  autoComplete="username"
                  value={signIn.identifier}
                  onChange={(event) => setSignIn({ ...signIn, identifier: event.target.value })}
                  className="w-full border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-sm text-parchment outline-none transition placeholder:text-parchment/30 focus:border-gold"
                  placeholder="you@example.org or shalom_ben"
                />
              </label>
              <label className="block">
                <span className="field-label text-parchment/50">Password</span>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={signIn.password}
                  onChange={(event) => setSignIn({ ...signIn, password: event.target.value })}
                  className="w-full border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-sm text-parchment outline-none transition placeholder:text-parchment/30 focus:border-gold"
                  placeholder="Your password"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={Boolean(busy)}
              className="btn-gold mt-6 w-full disabled:opacity-60"
            >
              {busy === "signin" ? "Signing in…" : "Enter the community"}
            </button>
          </form>

          <div className="border border-gold/30 bg-gold/[0.08] p-6">
            <h3 className="font-display text-lg font-semibold text-midnight">A public house</h3>
            <p className="mt-2 text-sm leading-relaxed text-ink/65">
              Profiles are always public. Visitors can read the feed, and members can post, comment, like,
              repost and follow.
            </p>
            <Link
              href="/community"
              className="mt-4 inline-flex min-h-10 items-center text-[10.5px] font-semibold uppercase tracking-[0.18em] text-midnight underline decoration-gold/50 underline-offset-4 hover:text-gold"
            >
              Read the community feed
            </Link>
          </div>
        </div>
      </div>

      {notice ? (
        <p className="mt-6 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mt-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}
    </section>
  );
}
