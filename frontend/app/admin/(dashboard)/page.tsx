"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/adminApi";
import type { AdminStats } from "@/lib/types";
import { Badge, Notice, PageHeader, Spinner } from "@/components/admin/ui";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch<AdminStats>("/stats")
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the dashboard."));
  }, []);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Everything on the public website, from pages and paragraphs to images, service times and daily readings, is edited from here."
        actions={
          <>
            <Link href="/admin/pages" className="admin-btn-quiet">
              Edit pages &amp; blocks
            </Link>
            <Link href="/admin/media" className="admin-btn-primary">
              Upload images
            </Link>
          </>
        }
      />

      {error ? <Notice tone="error">{error}</Notice> : null}

      {!stats ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Pages" value={stats.pages} note={`${stats.published_pages} published`} />
            <StatCard label="Content blocks" value={stats.blocks} note="editable sections" />
            <StatCard label="Media" value={stats.media} note="images in the library" />
            <StatCard label="Daily verses" value={stats.daily_verses} note="active in rotation" />
            <StatCard label="Gatherings" value={stats.events} note="in person and digital" />
            <StatCard label="Video library" value={stats.videos} note="teachings on the shelf" />
            <StatCard label="Community" value={stats.members} note={`${stats.community_posts} public posts`} />
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <div className="admin-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <h2 className="font-display text-xl font-semibold text-slate-900">Recently updated pages</h2>
                <Link href="/admin/pages" className="text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-700">
                  View all →
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {stats.recent_pages.map((page) => (
                  <div key={page.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/pages/${page.id}`}
                        className="truncate text-sm font-medium text-slate-800 hover:text-gold"
                      >
                        {page.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-400">/{page.slug === "home" ? "" : page.slug}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <Badge tone={page.status === "published" ? "green" : "neutral"}>{page.status}</Badge>
                      <Link href={`/admin/pages/${page.id}`} className="text-xs text-slate-400 hover:text-slate-700">
                        Edit
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="admin-card p-5">
                <h2 className="font-display text-lg font-semibold text-slate-900">Quick actions</h2>
                <div className="mt-3 flex flex-col gap-2">
                  <Link href="/admin/pages" className="admin-btn-quiet justify-start">
                    Edit page copy &amp; paragraphs
                  </Link>
                  <Link href="/admin/settings" className="admin-btn-quiet justify-start">
                    Change branding &amp; colours
                  </Link>
                  <Link href="/admin/daily" className="admin-btn-quiet justify-start">
                    Manage the verse of the day
                  </Link>
                  <Link href="/admin/events" className="admin-btn-quiet justify-start">
                    Manage gatherings &amp; the calendar
                  </Link>
                  <Link href="/admin/library" className="admin-btn-quiet justify-start">
                    Add videos to the library
                  </Link>
                  <Link href="/admin/courses" className="admin-btn-quiet justify-start">
                    Manage community courses
                  </Link>
                  <Link href="/admin/giving" className="admin-btn-quiet justify-start">
                    Open funds, pledges &amp; ideas
                  </Link>
                  <Link href="/admin/account" className="admin-btn-quiet justify-start">
                    Update your sign-in details
                  </Link>
                </div>
              </div>

              <div className="rounded-xl border border-gold/30 bg-gold/5 p-5">
                <p className="text-sm font-semibold text-slate-800">Scripture library</p>
                <p className="mt-1 text-sm text-slate-600">
                  {stats.verses.toLocaleString()} verses across 66 books are available to the reader and the site
                  search.
                </p>
                <Link href="/bible" target="_blank" className="mt-3 inline-block text-xs font-semibold uppercase tracking-wider text-gold hover:underline">
                  Open the reader ↗
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function StatCard({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="admin-card p-4 sm:p-5">
      <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-slate-400 sm:text-[11px]">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold text-slate-900 sm:text-4xl">{value}</p>
      <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">{note}</p>
    </div>
  );
}
