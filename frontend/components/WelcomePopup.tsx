"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { assetUrl } from "@/lib/config";

const SEEN_KEY = "bym-welcome-seen";
const VISITED_KEY = "bym-visited";

export default function WelcomePopup({
  enabled,
  brandName,
  logoUrl,
  text,
}: {
  enabled: boolean;
  brandName: string;
  logoUrl: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let seen = false;
    try {
      seen = Boolean(window.localStorage.getItem(SEEN_KEY));
    } catch {
      /* private browsing: still greet the visitor */
    }
    if (seen) return;
    const timer = window.setTimeout(() => setOpen(true), 500);
    return () => window.clearTimeout(timer);
  }, [enabled]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  });

  const dismiss = () => {
    try {
      window.localStorage.setItem(SEEN_KEY, new Date().toISOString());
      window.localStorage.setItem(VISITED_KEY, new Date().toISOString());
    } catch {
      /* private browsing */
    }
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-midnight/75 px-4 py-8 backdrop-blur-sm"
      role="presentation"
      onClick={dismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto border border-gold/40 bg-parchment shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="h-1 w-full bg-gold" />
        <button
          ref={closeRef}
          type="button"
          onClick={dismiss}
          aria-label="Close the welcome message"
          className="absolute right-4 top-5 flex h-8 w-8 items-center justify-center text-xl leading-none text-ink/40 transition hover:text-ink"
        >
          ×
        </button>

        <div className="px-7 pb-7 pt-8 sm:px-10 sm:pb-9 sm:pt-10">
          <div className="flex items-center gap-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={assetUrl(logoUrl)}
                alt=""
                className="h-14 w-14 shrink-0 rounded-full border border-gold/40 object-cover"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-gold/40 bg-midnight font-display text-xl text-gold">
                {brandName.slice(0, 1)}
              </span>
            )}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold">
                Welcome to the house
              </p>
              <h2 id="welcome-title" className="mt-1 font-display text-3xl leading-tight text-midnight">
                {brandName}
              </h2>
            </div>
          </div>

          <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-ink/75">
            {text || "Set apart, called out, and gathered in the name of YHWH. Come and see."}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={dismiss}
              className="bg-midnight px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-midnight/90"
            >
              Enter the house
            </button>
            <Link
              href="/community"
              onClick={dismiss}
              className="px-2 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-midnight/60 transition hover:text-midnight"
            >
              Visit the community
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
