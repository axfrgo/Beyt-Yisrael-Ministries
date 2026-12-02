"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "@/lib/config";
import type { Book } from "@/lib/types";

type Filter = "all" | "OT" | "NT";

export default function BookBrowser({ books }: { books: Book[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [openBook, setOpenBook] = useState<Book | null>(books[0] ?? null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return books.filter((book) => {
      if (filter !== "all" && book.testament !== filter) return false;
      if (!needle) return true;
      return book.name.toLowerCase().includes(needle) || String(book.chapter_count) === needle;
    });
  }, [books, filter, query]);

  const tabs: Array<{ id: Filter; label: string; count: number }> = [
    { id: "all", label: "All books", count: books.length },
    { id: "OT", label: "Tanakh", count: books.filter((b) => b.testament === "OT").length },
    { id: "NT", label: "Apostolic Writings", count: books.filter((b) => b.testament === "NT").length },
  ];

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "border px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition",
                filter === tab.id
                  ? "border-midnight bg-midnight text-parchment"
                  : "border-ink/15 text-ink/60 hover:border-gold hover:text-midnight",
              )}
            >
              {tab.label}
              <span className={cn("ml-2 text-[10px]", filter === tab.id ? "text-gold-soft" : "text-ink/35")}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            type="search"
            placeholder="Find a book…"
            aria-label="Find a book"
            className="w-full border border-ink/15 bg-white/60 px-4 py-2.5 text-sm text-ink placeholder:text-ink/35 focus:border-gold focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-px border border-ink/10 bg-ink/10 sm:grid-cols-3 lg:grid-cols-4">
        {visible.map((book) => (
          <button
            key={book.slug}
            type="button"
            onClick={() => setOpenBook(book)}
            className={cn(
              "group flex flex-col items-start gap-1 bg-parchment px-5 py-4 text-left transition",
              openBook?.slug === book.slug ? "bg-midnight text-parchment" : "hover:bg-white",
            )}
          >
            <span className="font-display text-lg font-semibold leading-tight">{book.name}</span>
            <span
              className={cn(
                "text-[10.5px] uppercase tracking-[0.16em]",
                openBook?.slug === book.slug ? "text-gold-soft/70" : "text-ink/40",
              )}
            >
              {book.chapter_count} {book.chapter_count === 1 ? "chapter" : "chapters"}
            </span>
          </button>
        ))}
        {visible.length === 0 ? (
          <p className="col-span-full bg-parchment px-5 py-10 text-center text-sm text-ink/50">
            No books match “{query}”.
          </p>
        ) : null}
      </div>

      {openBook ? (
        <div className="mt-8 border border-ink/10 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="display text-2xl text-midnight">{openBook.name}</h2>
            <Link
              href={`/bible/${openBook.slug}/1`}
              className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold hover:text-midnight"
            >
              Start reading →
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-12">
            {Array.from({ length: openBook.chapter_count }, (_, index) => index + 1).map((chapter) => (
              <Link
                key={chapter}
                href={`/bible/${openBook.slug}/${chapter}`}
                className="flex h-10 items-center justify-center border border-ink/10 text-sm text-ink/70 transition hover:border-gold hover:bg-parchment hover:text-midnight"
              >
                {chapter}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
