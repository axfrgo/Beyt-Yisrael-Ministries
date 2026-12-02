"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { assetUrl, cn } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";
import type { PageSummary, Settings } from "@/lib/types";
import { Emblem } from "./Ornament";

type NavItem = { href: string; label: string; children?: NavItem[] };
type NavGroup = { label: string; items: NavItem[] };

function active(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

function hasActive(pathname: string, items: NavItem[]): boolean {
  return items.some((item) => active(pathname, item.href) || (item.children ? hasActive(pathname, item.children) : false));
}

function NavLink({ href, label, active: isOn }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "relative py-2 text-[12px] font-medium uppercase tracking-[0.18em] transition-colors",
        isOn ? "text-midnight" : "text-ink/60 hover:text-midnight",
      )}
    >
      {label}
      {isOn ? <span className="absolute inset-x-0 -bottom-0.5 h-px bg-gold" /> : null}
    </Link>
  );
}

function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("transition-transform", className)}
    >
      <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function DesktopItems({ items, pathname, sub, onSub }: {
  items: NavItem[];
  pathname: string;
  sub: string | null;
  onSub: (label: string) => void;
}) {
  return (
    <>
      {items.map((item) => {
        if (item.children) {
          const open = sub === item.label;
          const on = hasActive(pathname, item.children);
          return (
            <div key={item.label}>
              <button
                type="button"
                onClick={() => onSub(item.label)}
                aria-expanded={open}
                className={cn(
                  "flex w-full items-center justify-between px-3 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] transition",
                  on ? "text-midnight" : "text-ink/60 hover:bg-midnight/[0.04] hover:text-midnight",
                )}
              >
                {item.label}
                <Chevron className={open ? "rotate-180" : ""} />
              </button>
              {open ? (
                <div className="mb-1 ml-3 border-l border-ink/10 pl-2">
                  {item.children.map((child) => (
                    <Link
                      key={child.href}
                      href={child.href}
                      className={cn(
                        "block px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] transition",
                        active(pathname, child.href)
                          ? "bg-midnight/[0.06] text-midnight"
                          : "text-ink/55 hover:bg-midnight/[0.04] hover:text-midnight",
                      )}
                    >
                      {child.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          );
        }
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "block px-3 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] transition",
              active(pathname, item.href)
                ? "bg-midnight/[0.06] text-midnight"
                : "text-ink/60 hover:bg-midnight/[0.04] hover:text-midnight",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

function GroupMenu({ group, open, onToggle, onHover }: {
  group: NavGroup;
  open: boolean;
  onToggle: () => void;
  onHover: (value: boolean) => void;
}) {
  const pathname = usePathname();
  const [sub, setSub] = useState<string | null>(null);
  const inGroup = hasActive(pathname, group.items);

  useEffect(() => {
    setSub(null);
  }, [pathname, open]);

  return (
    <div className="relative" onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          "relative flex items-center gap-1.5 py-2 text-[12px] font-medium uppercase tracking-[0.18em] transition-colors",
          inGroup || open ? "text-midnight" : "text-ink/60 hover:text-midnight",
        )}
      >
        {group.label}
        <Chevron className={open ? "rotate-180" : ""} />
        {inGroup ? <span className="absolute inset-x-0 -bottom-0.5 h-px bg-gold" /> : null}
      </button>
      {open ? (
        <div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3">
          <div className="max-h-[70vh] w-64 overflow-y-auto border border-ink/10 bg-parchment p-2 shadow-soft">
            <DesktopItems
              items={group.items}
              pathname={pathname}
              sub={sub}
              onSub={(label) => setSub((current) => (current === label ? null : label))}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MobileItems({ items, pathname, sub, onSub, depth = 0 }: {
  items: NavItem[];
  pathname: string;
  sub: string | null;
  onSub: (label: string) => void;
  depth?: number;
}) {
  return (
    <>
      {items.map((item) => {
        if (item.children) {
          const open = sub === item.label;
          const on = hasActive(pathname, item.children);
          return (
            <div key={item.label}>
              <button
                type="button"
                onClick={() => onSub(item.label)}
                aria-expanded={open}
                className={cn(
                  "flex w-full items-center justify-between py-2.5 text-left text-sm tracking-[0.06em]",
                  depth ? "pl-6" : "pl-3",
                  on ? "text-midnight" : "text-ink/60",
                )}
              >
                {item.label}
                <Chevron className={open ? "rotate-180" : ""} />
              </button>
              {open ? (
                <div className="ml-3 border-l border-ink/10">
                  <MobileItems
                    items={item.children}
                    pathname={pathname}
                    sub={sub}
                    onSub={onSub}
                    depth={depth + 1}
                  />
                </div>
              ) : null}
            </div>
          );
        }
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "block py-2.5 text-sm tracking-[0.06em]",
              depth ? "pl-6" : "pl-3",
              active(pathname, item.href) ? "text-midnight" : "text-ink/60",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export default function SiteHeader({ settings, pages }: { settings: Settings; pages: PageSummary[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<string | null>(null);
  const [mobileGroup, setMobileGroup] = useState<string | null>(null);
  const [mobileSub, setMobileSub] = useState<string | null>(null);

  useEffect(() => {
    setOpen(false);
    setGroup(null);
  }, [pathname]);

  const standalone: NavItem[] = [
    { href: "/bible", label: "Scriptures" },
    { href: "/events", label: "Gatherings" },
    { href: "/daily", label: "Daily" },
  ];

  const groups: NavGroup[] = [
    {
      label: "Community",
      items: [
        { href: "/community", label: "The community feed" },
        {
          href: "/learn",
          label: "Learning",
          children: [
            { href: "/learn", label: "Learning hub" },
            { href: "/learn/alphabet", label: "Hebrew aleph-bet" },
            { href: "/learn/creatures", label: "Creation and creatures" },
            { href: "/learn/games", label: "Game library" },
            { href: "/courses", label: "Community courses" },
          ],
        },
        { href: "/library", label: "Video library" },
        { href: "/community/audio", label: "Audio library" },
        { href: "/library/books", label: "Book shelf" },
        { href: "/give", label: "Giving and projects" },
        { href: "/market", label: "Community market" },
        { href: "/community/ideas", label: "Ideas for growth" },
        { href: "/community/join", label: "Sign in or create an account" },
      ],
    },
  ];

  const ministry: NavGroup | null = pages.some((page) => page.slug !== "home")
    ? {
        label: "Ministry",
        items: pages
          .filter((page) => page.slug !== "home")
          .map((page) => ({ href: `/${page.slug}`, label: page.nav_label || page.title })),
      }
    : null;

  const announcement = settings.announcement;
  const allGroups = [...groups, ...(ministry ? [ministry] : [])];

  const toggleMenu = () => {
    if (!open) {
      setMobileGroup("Community");
      setMobileSub(null);
    }
    setOpen(!open);
  };

  return (
    <>
      <div className="h-[3px] w-full bg-gradient-to-r from-gold/40 via-gold to-gold/40" />
      {announcement.enabled && announcement.text ? (
        <div className="bg-midnight-deep px-4 py-2.5 text-center text-[12px] tracking-wide text-parchment/85">
          {announcement.href ? (
            <Link href={safeHref(announcement.href)} className="hover:text-gold-soft">
              {announcement.text} <span aria-hidden="true">→</span>
            </Link>
          ) : (
            announcement.text
          )}
        </div>
      ) : null}

      <header className="safe-top sticky top-0 z-40 border-b border-ink/10 bg-parchment/95 backdrop-blur">
        <div className="container-page flex h-[76px] items-center justify-between gap-2 sm:gap-4">
          <Link
            href="/"
            className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 lg:flex-none"
            aria-label={settings.brand.name}
          >
            <Emblem
              src={settings.brand.logo_url ? assetUrl(settings.brand.logo_url) : undefined}
              className="h-10 w-10 shrink-0 sm:h-11 sm:w-11"
            />
            <span className="flex min-w-0 flex-col leading-none">
              <span className="truncate font-display text-[17px] font-semibold tracking-tight text-midnight sm:text-[21px]">
                <span className="sm:hidden">{settings.brand.short_name || settings.brand.name}</span>
                <span className="hidden sm:inline">{settings.brand.name}</span>
              </span>
              <span className="mt-1 hidden truncate text-[9.5px] font-medium uppercase tracking-[0.24em] text-ink/45 min-[380px]:block">
                Scripture · Prayer · Covenant
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Main navigation">
            <NavLink href={standalone[0].href} label={standalone[0].label} active={active(pathname, standalone[0].href)} />
            <GroupMenu
              group={groups[0]}
              open={group === groups[0].label}
              onToggle={() => setGroup((current) => (current === groups[0].label ? null : groups[0].label))}
              onHover={(value) => setGroup((current) => (value ? groups[0].label : current === groups[0].label ? null : current))}
            />
            <NavLink href={standalone[1].href} label={standalone[1].label} active={active(pathname, standalone[1].href)} />
            <NavLink href={standalone[2].href} label={standalone[2].label} active={active(pathname, standalone[2].href)} />
            {ministry ? (
              <GroupMenu
                group={ministry}
                open={group === ministry.label}
                onToggle={() => setGroup((current) => (current === ministry.label ? null : ministry.label))}
                onHover={(value) => setGroup((current) => (value ? ministry.label : current === ministry.label ? null : current))}
              />
            ) : null}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/search"
              aria-label="Search the Scriptures"
              className="hidden h-10 w-10 items-center justify-center rounded-full text-ink/60 transition hover:bg-ink/5 hover:text-midnight sm:flex"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.6" />
                <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </Link>
            <Link href="/bible" className="btn-dark hidden px-5 py-3 sm:inline-flex">
              Open
            </Link>
            <button
              type="button"
              onClick={toggleMenu}
              className="flex h-10 w-10 items-center justify-center rounded-full text-midnight transition hover:bg-ink/5 lg:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {open ? (
                  <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {open ? (
          <div className="max-h-[calc(100dvh-80px)] overflow-y-auto overscroll-contain border-t border-ink/10 bg-parchment lg:hidden">
            <nav className="container-page flex flex-col py-4" aria-label="Mobile navigation">
              {standalone.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "border-b border-ink/5 py-3.5 text-sm uppercase tracking-[0.18em]",
                    active(pathname, link.href) ? "text-midnight" : "text-ink/65",
                  )}
                >
                  {link.label}
                </Link>
              ))}
              {allGroups.map((item) => {
                const expanded = mobileGroup === item.label;
                return (
                  <div key={item.label} className="border-b border-ink/5">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileGroup((current) => (current === item.label ? null : item.label));
                        setMobileSub(null);
                      }}
                      aria-expanded={expanded}
                      className="flex w-full items-center justify-between py-3.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold"
                    >
                      {item.label}
                      <Chevron className={expanded ? "rotate-180" : ""} />
                    </button>
                    {expanded ? (
                      <div className="pb-2">
                        <MobileItems
                          items={item.items}
                          pathname={pathname}
                          sub={mobileSub}
                          onSub={(label) => setMobileSub((current) => (current === label ? null : label))}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
              <Link href="/search" className="py-3.5 text-sm uppercase tracking-[0.18em] text-ink/65">
                Search
              </Link>
            </nav>
          </div>
        ) : null}
      </header>
    </>
  );
}
