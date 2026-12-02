"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/config";
import type { Book, ChapterPayload } from "@/lib/types";

type Prefs = {
  size: number;
  lineHeight: number;
  serif: boolean;
  verseNumbers: boolean;
  paragraphs: boolean;
};

const DEFAULT_PREFS: Prefs = {
  size: 19,
  lineHeight: 1.85,
  serif: true,
  verseNumbers: true,
  paragraphs: false,
};

const STORAGE_KEY = "bym-reader-prefs";

export default function BibleReader({ chapter, books }: { chapter: ChapterPayload; books: Book[] }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) setPrefs({ ...DEFAULT_PREFS, ...(JSON.parse(stored) as Partial<Prefs>) });
    } catch {
      /* ignore malformed preferences */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* storage may be unavailable */
    }
  }, [prefs]);

  const update = <K extends keyof Prefs>(key: K, value: Prefs[K]) =>
    setPrefs((current) => ({ ...current, [key]: value }));

  const oldTestament = books.filter((book) => book.testament === "OT");
  const newTestament = books.filter((book) => book.testament === "NT");
  const book = chapter.book;

  const changeBook = (slug: string) => {
    if (slug === book.slug) return;
    router.push(`/bible/${slug}/1`);
  };

  const changeChapter = (value: string) => {
    router.push(`/bible/${book.slug}/${value}`);
  };

  return (
    <>
      <div className="border-b border-ink/10 bg-parchment/95 backdrop-blur">
        <div className="container-page flex min-h-16 flex-wrap items-center gap-2 py-2 sm:h-16 sm:flex-nowrap sm:gap-3 sm:py-0">
          <Link
            href="/bible"
            className="flex min-h-10 shrink-0 items-center text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink/45 transition hover:text-midnight"
          >
            ← Books
          </Link>
          <div className="order-3 flex w-full min-w-0 items-center gap-2 sm:order-none sm:w-auto sm:flex-none">
            <label className="sr-only" htmlFor="reader-book">
              Book
            </label>
            <select
              id="reader-book"
              value={book.slug}
              onChange={(event) => changeBook(event.target.value)}
              className="min-w-0 flex-1 border border-ink/15 bg-transparent px-2 py-1.5 font-display text-[15px] font-semibold text-midnight focus:border-gold focus:outline-none sm:max-w-[10.5rem] sm:flex-none"
            >
              <optgroup label="Tanakh">
                {oldTestament.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Apostolic Writings">
                {newTestament.map((item) => (
                  <option key={item.slug} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <label className="sr-only" htmlFor="reader-chapter">
              Chapter
            </label>
            <select
              id="reader-chapter"
              value={chapter.chapter}
              onChange={(event) => changeChapter(event.target.value)}
              className="shrink-0 border border-ink/15 bg-transparent px-2 py-1.5 text-sm text-midnight focus:border-gold focus:outline-none"
            >
              {Array.from({ length: book.chapter_count }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  Chapter {value}
                </option>
              ))}
            </select>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <span className="mr-2 hidden text-[10px] font-semibold uppercase tracking-[0.2em] text-ink/35 sm:block">
              {chapter.translation.translation_short}
            </span>
            <button
              type="button"
              onClick={() => setShowSettings((value) => !value)}
              className={cn(
                "flex h-9 items-center gap-1.5 border px-3 text-[11px] font-semibold uppercase tracking-[0.14em] transition",
                showSettings
                  ? "border-midnight bg-midnight text-parchment"
                  : "border-ink/15 text-ink/60 hover:border-gold hover:text-midnight",
              )}
              aria-expanded={showSettings}
              aria-label="Reading settings"
            >
              Aa <span className="hidden sm:inline">Reading</span>
            </button>
            <Link
              href="/search"
              className="flex h-9 w-9 items-center justify-center border border-ink/15 text-ink/60 transition hover:border-gold hover:text-midnight"
              aria-label="Search the Scriptures"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.7" />
                <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </Link>
          </div>
        </div>

        {showSettings ? (
          <div className="border-t border-ink/10 bg-white/70">
            <div className="container-page grid gap-6 py-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="field-label mb-0">Text size</span>
                  <span className="text-xs text-ink/45">{prefs.size}px</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={28}
                  step={1}
                  value={prefs.size}
                  onChange={(event) => update("size", Number(event.target.value))}
                  className="mt-3 w-full accent-gold"
                  aria-label="Text size"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <span className="field-label mb-0">Line spacing</span>
                  <span className="text-xs text-ink/45">{prefs.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={2.3}
                  step={0.05}
                  value={prefs.lineHeight}
                  onChange={(event) => update("lineHeight", Number(event.target.value))}
                  className="mt-3 w-full accent-gold"
                  aria-label="Line spacing"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Toggle label="Serif typeface" checked={prefs.serif} onChange={(v) => update("serif", v)} />
                <Toggle
                  label="Verse numbers"
                  checked={prefs.verseNumbers}
                  onChange={(v) => update("verseNumbers", v)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <Toggle
                  label="Paragraph mode"
                  checked={prefs.paragraphs}
                  onChange={(v) => update("paragraphs", v)}
                />
                <button
                  type="button"
                  onClick={() => setPrefs(DEFAULT_PREFS)}
                  className="mt-1 self-start text-[11px] font-semibold uppercase tracking-[0.16em] text-ink/45 underline decoration-ink/20 underline-offset-4 hover:text-midnight"
                >
                  Reset defaults
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <div className="container-page py-12 sm:py-16">
        <div className="mx-auto max-w-[680px]">
          <header className="border-b border-ink/10 pb-8 text-center">
            <p className="eyebrow">{chapter.translation.translation_name}</p>
            <h1 className="display mt-3 text-4xl text-midnight sm:text-5xl">{book.name}</h1>
            <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-ink/40">
              Chapter {chapter.chapter}
            </p>
          </header>

          <article
            className={cn("mt-10 text-ink/85", prefs.serif ? "scripture-text" : "reader-sans font-sans")}
            style={{ fontSize: `${prefs.size}px`, lineHeight: prefs.lineHeight }}
          >
            {prefs.paragraphs ? (
              <p>
                {chapter.verses.map((verse) => (
                  <span key={verse.verse} id={`v${verse.verse}`} className="scroll-mt-32">
                    {prefs.verseNumbers ? <sup className="verse-number">{verse.verse}</sup> : null}
                    {verse.text}{" "}
                  </span>
                ))}
              </p>
            ) : (
              chapter.verses.map((verse) => (
                <p key={verse.verse} id={`v${verse.verse}`} className="mb-4 scroll-mt-32">
                  {prefs.verseNumbers ? <sup className="verse-number">{verse.verse}</sup> : null}
                  {verse.text}
                </p>
              ))
            )}
          </article>

          <div className="mt-14 grid gap-4 border-t border-ink/10 pt-8 sm:grid-cols-2">
            {chapter.prev ? (
              <Link
                href={`/bible/${chapter.prev.book}/${chapter.prev.chapter}`}
                className="group border border-ink/10 bg-white/50 px-5 py-4 transition hover:border-gold"
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                  ← Previous
                </span>
                <span className="mt-1 block font-display text-lg text-midnight group-hover:text-gold">
                  {chapter.prev.label}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {chapter.next ? (
              <Link
                href={`/bible/${chapter.next.book}/${chapter.next.chapter}`}
                className="group border border-ink/10 bg-white/50 px-5 py-4 text-right transition hover:border-gold sm:text-right"
              >
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/40">
                  Next →
                </span>
                <span className="mt-1 block font-display text-lg text-midnight group-hover:text-gold">
                  {chapter.next.label}
                </span>
              </Link>
            ) : null}
          </div>

          <p className="mt-10 text-center text-[10.5px] uppercase tracking-[0.2em] text-ink/35">
            {chapter.translation.translation_name}
          </p>
        </div>
      </div>
    </>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-xs text-ink/65">
      {label}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full border transition",
          checked ? "border-gold bg-gold" : "border-ink/20 bg-transparent",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all",
            checked ? "left-[1.15rem]" : "left-0.5",
          )}
        />
      </button>
    </label>
  );
}
