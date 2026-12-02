"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { assetUrl, cn } from "@/lib/config";
import { AdminApiError, getMe, logout } from "@/lib/adminApi";
import type { AdminUser } from "@/lib/types";
import { Emblem } from "../Ornament";
import { BookIcon, CalendarIcon, GridIcon, ImageIcon, PageIcon, SettingsIcon, UserIcon } from "./icons";

const links = [
  { href: "/admin", label: "Dashboard", icon: GridIcon, exact: true },
  { href: "/admin/pages", label: "Pages & content blocks", icon: PageIcon },
  { href: "/admin/media", label: "Media library", icon: ImageIcon },
  { href: "/admin/daily", label: "Daily verses", icon: BookIcon },
  { href: "/admin/events", label: "Events & calendar", icon: CalendarIcon },
  { href: "/admin/library", label: "Video library", icon: PlayIcon },
  { href: "/admin/courses", label: "Community courses", icon: BookIcon },
  { href: "/admin/giving", label: "Giving & ideas", icon: GridIcon },
  { href: "/admin/market", label: "Community market", icon: GridIcon },
  { href: "/admin/community/audio", label: "Community audio", icon: PlayIcon },
  { href: "/admin/crm", label: "Community CRM", icon: UserIcon },
  { href: "/admin/settings", label: "Site settings", icon: SettingsIcon },
  { href: "/admin/account", label: "Account", icon: UserIcon },
];

function PlayIcon({ className = "" }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M9 6.5 17 12l-8 5.5v-11Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logo, setLogo] = useState("");

  useEffect(() => {
    let alive = true;
    getMe()
      .then((data) => {
        if (!alive) return;
        setUser(data.user);
        setChecking(false);
      })
      .catch((error) => {
        if (!alive) return;
        if (error instanceof AdminApiError && error.status === 401) {
          router.replace("/admin/login");
          return;
        }
        setChecking(false);
      });
    return () => {
      alive = false;
    };
  }, [router]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.brand?.logo_url) setLogo(assetUrl(data.brand.logo_url));
      })
      .catch(() => undefined);
  }, []);

  const signOut = async () => {
    try {
      await logout();
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  };

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
          Checking your session…
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-6">
        <div className="admin-card max-w-md px-8 py-10 text-center">
          <p className="font-display text-2xl text-slate-900">Cannot reach the ministry API</p>
          <p className="mt-3 text-sm text-slate-500">
            The admin panel needs the Python backend at{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">127.0.0.1:8000</code>. Start it, then
            reload this page.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <button type="button" onClick={() => window.location.reload()} className="admin-btn-primary">
              Try again
            </button>
            <Link href="/" className="admin-btn-quiet">
              View site
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const nav = (
    <nav className="flex flex-col gap-1">
      {links.map((item) => {
        const Icon = item.icon;
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition",
              active ? "bg-white/10 text-white" : "text-parchment/60 hover:bg-white/5 hover:text-parchment",
            )}
          >
            <Icon className={active ? "text-gold" : ""} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f4f4f1]">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-midnight px-4 py-6 lg:flex">
        <Link href="/admin" className="flex items-center gap-3 px-2">
          {logo ? <Emblem src={logo} className="h-10 w-10" /> : <Emblem className="h-10 w-10" />}
          <span className="flex flex-col leading-tight">
            <span className="font-display text-lg font-semibold text-parchment">Beyt Yisrael</span>
            <span className="text-[9px] uppercase tracking-[0.2em] text-gold">Admin</span>
          </span>
        </Link>

        <div className="mt-8 flex-1">{nav}</div>

        <div className="mt-6 border-t border-white/10 pt-4">
          <p className="truncate px-3 text-xs text-parchment/45">{user.email}</p>
          <div className="mt-3 flex flex-col gap-1">
            <Link
              href="/"
              target="_blank"
              className="rounded-md px-3 py-2 text-xs uppercase tracking-wider text-parchment/60 transition hover:bg-white/5 hover:text-parchment"
            >
              View website ↗
            </Link>
            <button
              type="button"
              onClick={signOut}
              className="rounded-md px-3 py-2 text-left text-xs uppercase tracking-wider text-parchment/60 transition hover:bg-white/5 hover:text-parchment"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-4 lg:hidden">
          <Link href="/admin" className="flex items-center gap-2">
            {logo ? <Emblem src={logo} className="h-8 w-8" /> : <Emblem className="h-8 w-8" />}
            <span className="font-display text-lg font-semibold text-slate-900">Admin</span>
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="admin-btn-quiet"
            aria-expanded={menuOpen}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </header>

        {menuOpen ? (
          <div className="border-b border-slate-200 bg-midnight px-4 py-4 lg:hidden">
            {nav}
            <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs uppercase tracking-wider text-parchment/60">
              <Link href="/" target="_blank">
                View site ↗
              </Link>
              <button type="button" onClick={signOut}>
                Sign out
              </button>
            </div>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-6xl px-3 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-8 lg:px-10 lg:pb-10 lg:pt-10">
          {children}
        </main>

        {/* The phone dashboard keeps its daily tools within thumb reach. */}
        <nav
          aria-label="Admin shortcuts"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-midnight pb-[env(safe-area-inset-bottom)] lg:hidden"
        >
          <div className="grid grid-cols-4">
            {[
              { href: "/admin", label: "Home", icon: GridIcon, exact: true },
              { href: "/admin/pages", label: "Pages", icon: PageIcon },
              { href: "/admin/events", label: "Events", icon: CalendarIcon },
              { href: "/admin/library", label: "Videos", icon: PlayIcon },
              { href: "/admin/courses", label: "Courses", icon: BookIcon },
              { href: "/admin/giving", label: "Giving", icon: GridIcon },
              { href: "/admin/community/audio", label: "Audio", icon: PlayIcon },
              { href: "/admin/crm", label: "CRM", icon: UserIcon },
            ].map((item) => {
              const Icon = item.icon;
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex min-h-[52px] flex-col items-center justify-center gap-1 px-1 py-2 text-center text-[9px] font-semibold uppercase leading-none tracking-wider transition",
                    active ? "text-gold" : "text-parchment/50",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
