import type { Metadata } from "next";
import Link from "next/link";
import BookBrowser from "@/components/BookBrowser";
import { Ornament } from "@/components/Ornament";
import { getBooks, getSettings } from "@/lib/api";

export const metadata: Metadata = {
  title: "Open the Scriptures",
  description: "Open the Scriptures book by book and chapter by chapter, with the sacred names restored.",
};

export default async function BiblePage() {
  const [data, settings] = await Promise.all([getBooks(), getSettings()]);
  const books = data?.books ?? [];

  return (
    <>
      <section className="relative overflow-hidden bg-midnight pb-16 pt-24 text-parchment">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 15% 10%, rgba(181,139,70,0.35), transparent 42%), radial-gradient(circle at 85% 90%, rgba(181,139,70,0.2), transparent 48%)",
          }}
        />
        <div className="container-page relative">
          <p className="eyebrow">The Scriptures</p>
          <h1 className="display mt-4 text-4xl leading-tight sm:text-6xl">Open the Scriptures</h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-parchment/70">
            The complete {settings.bible.translation_name}: 66 books, 1,189 chapters. Choose a book to begin,
            or search for a word or passage.
          </p>
          <form action="/search" className="mt-8 flex max-w-lg">
            <label htmlFor="bible-search" className="sr-only">
              Search the Scriptures
            </label>
            <input
              id="bible-search"
              name="q"
              type="search"
              placeholder="Search the Scriptures…"
              className="w-full border border-white/15 bg-white/5 px-4 py-3.5 text-sm text-parchment placeholder:text-parchment/40 focus:border-gold focus:outline-none"
            />
            <button type="submit" className="btn-gold shrink-0 px-5">
              Search
            </button>
          </form>
        </div>
      </section>

      <section className="container-page py-14 sm:py-16">
        <BookBrowser books={books} />
      </section>

      <section className="border-t border-ink/10 bg-white/40 py-14">
        <div className="container-page flex flex-col items-center gap-4 text-center">
          <Ornament />
          <p className="max-w-xl text-sm leading-relaxed text-ink/60">
            Prefer a slower pace? Begin with the verse of the day and follow the reading into its chapter.
          </p>
          <Link href="/daily" className="btn-quiet">
            Verse of the day
          </Link>
        </div>
      </section>
    </>
  );
}
