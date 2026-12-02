"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

function sessionId(): string {
  try {
    const existing = sessionStorage.getItem("bym-session");
    if (existing) return existing;
    const created =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    sessionStorage.setItem("bym-session", created);
    return created;
  } catch {
    return "";
  }
}

function send(payload: { kind: string; path: string; label?: string; detail?: string }) {
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/community/events", blob)) return;
    }
  } catch {
    /* fall through to fetch */
  }
  fetch("/api/community/events", {
    method: "POST",
    body,
    credentials: "same-origin",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
  }).catch(() => undefined);
}

export default function SiteActivity() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof navigator === "undefined" || navigator.doNotTrack === "1") return;
    if (!pathname || pathname.startsWith("/admin")) return;

    const detail = {
      session: sessionId(),
      referrer: document.referrer ? document.referrer.slice(0, 200) : "",
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      device:
        window.innerWidth < 640 ? "phone" : window.innerWidth < 1024 ? "tablet" : "desktop",
    };
    send({
      kind: "page_view",
      path: pathname,
      label: document.title.slice(0, 120),
      detail: JSON.stringify(detail),
    });

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const element = target?.closest("a,button") as HTMLElement | null;
      if (!element) return;
      const label = (
        element.getAttribute("data-track-label") ||
        element.getAttribute("aria-label") ||
        element.innerText ||
        element.textContent ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      if (!label) return;
      send({
        kind: "click",
        path: pathname,
        label,
        detail: JSON.stringify({
          href: (element.getAttribute("href") || "").slice(0, 200),
          tag: element.tagName.toLowerCase(),
          session: sessionId(),
        }),
      });
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [pathname]);

  return null;
}
