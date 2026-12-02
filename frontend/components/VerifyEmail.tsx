"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { communityApi } from "@/lib/community";

export default function VerifyEmail({ token }: { token: string }) {
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [message, setMessage] = useState("Checking your verification link…");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState("error");
      setMessage("This link has no verification token. Open the link from your email again.");
      return;
    }
    communityApi
      .verifyEmail(token)
      .then(() => {
        setState("done");
        setMessage("Your email is verified. Market contact details are now available to your account.");
      })
      .catch((error) => {
        setState("error");
        setMessage(error instanceof Error ? error.message : "That verification link did not work.");
      });
  }, [token]);

  return (
    <section className="container-page py-14 sm:py-20">
      <div className="mx-auto max-w-xl border border-ink/10 bg-white p-8 text-center shadow-card">
        <p className="eyebrow">Community account</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-midnight">
          {state === "working" ? "Verifying your email" : state === "done" ? "Email verified" : "Link not accepted"}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-ink/60">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/community" className="btn-dark px-5 py-3">
            Open the community
          </Link>
          <Link href="/market" className="btn-quiet px-5 py-3">
            Visit the market
          </Link>
        </div>
      </div>
    </section>
  );
}
