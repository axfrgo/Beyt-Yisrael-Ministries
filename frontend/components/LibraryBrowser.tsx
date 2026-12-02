"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";
import { communityApi } from "@/lib/community";
import type { LibraryVideo } from "@/lib/community";

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

export default function LibraryBrowser() {
  const [videos, setVideos] = useState<LibraryVideo[] | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [active, setActive] = useState("All");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    communityApi
      .videos()
      .then((data) => {
        if (!alive) return;
        setVideos(data.videos);
        setCategories(data.categories);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load the library.");
      });
    return () => {
      alive = false;
    };
  }, []);

  const visible = (videos || []).filter((video) => active === "All" || video.category === active);

  return (
    <section className="container-page py-10 sm:py-14">
      <div className="flex flex-wrap items-center gap-2 border-b border-ink/10 pb-6">
        {["All", ...categories].map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setActive(category)}
            className={cn(
              "min-h-10 border px-3.5 py-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] transition",
              active === category
                ? "border-midnight bg-midnight text-parchment"
                : "border-ink/15 text-ink/55 hover:border-gold hover:text-midnight",
            )}
          >
            {category}
          </button>
        ))}
      </div>

      {error ? (
        <p className="mt-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : null}

      {!videos && !error ? <p className="mt-8 text-sm text-ink/45">Opening the shelves…</p> : null}

      {videos && !videos.length ? (
        <div className="mt-8 border border-ink/10 bg-white px-6 py-16 text-center">
          <h2 className="font-display text-2xl font-semibold text-midnight">The shelves are being filled</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink/55">
            Teachings, sermons and studies are added from the ministry admin, each with a short preview
            and its own page.
          </p>
          <Link href="/courses" className="btn-quiet mt-6 px-5 py-3 text-[10.5px]">
            Community courses
          </Link>
        </div>
      ) : null}

      {visible.length ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((video) => (
            <article key={video.id} className="flex flex-col border border-ink/10 bg-white shadow-card">
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex border border-gold/40 bg-gold/10 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-midnight">
                    {video.category}
                  </span>
                  <span className="text-[9.5px] uppercase tracking-[0.14em] text-ink/35">
                    {dateLabel(video.created_at)}
                  </span>
                </div>
                <Link href={`/library/teachings/${video.slug}`}>
                  <h2 className="mt-3 font-display text-xl leading-snug text-midnight transition hover:text-gold">
                    {video.title}
                  </h2>
                </Link>
                {video.speaker ? (
                  <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                    {video.speaker}
                  </p>
                ) : null}
                <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-ink/65">
                  {video.summary || video.description || "Open the teaching to read the notes."}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-ink/10 px-5 py-3">
                <Link
                  href={`/library/teachings/${video.slug}`}
                  className="inline-flex min-h-10 items-center text-[10px] font-semibold uppercase tracking-[0.16em] text-midnight transition hover:text-gold"
                >
                  Read the teaching
                </Link>
                {video.url ? (
                  <a
                    href={safeHref(video.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 items-center text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/40 transition hover:text-midnight"
                  >
                    Watch
                  </a>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
