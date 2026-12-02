import type { Metadata } from "next";
import Link from "next/link";
import { searchBible } from "@/lib/api";

export const metadata: Metadata = {
  title: "Search the Scriptures",
  description: "Search every verse of the Scriptures, with the sacred names restored.",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q = "", page: pageParam = "1" } = await searchParams;
  const query = q.trim();
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const offset = (page - 1) * 40;
  const results = query ? await searchBible(query, offset) : null;
  const totalPages = results ? Math.max(1, Math.ceil(results.total / 40)) : 1;
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9']+/)
    .filter((token) => token.length > 1);

  return (
    <>
      <section className="relative overflow-hidden bg-midnight pb-16 pt-24 text-parchment">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 15% 0%, rgba(181,139,70,0.4), transparent 45%), radial-gradient(circle at 85% 90%, rgba(181,139,70,0.2), transparent 50%)",
          }}
        />
        <div className="container-page relative">
          <p className="eyebrow">Search</p>
          <h1 className="display mt-4 text-4xl leading-tight sm:text-5xl">Search the Scriptures</h1>
          <form action="/search" className="mt-8 flex max-w-2xl">
            <label htmlFor="search-query" className="sr-only">
              Search every verse
            </label>
            <input
              id="search-query"
              name="q"
              defaultValue={query}
              type="search"
              autoFocus
              placeholder="Try “house of prayer” or “be still”"
              className="w-full border border-white/15 bg-white/5 px-4 py-4 text-[15px] text-parchment placeholder:text-parchment/40 focus:border-gold focus:outline-none"
            />
            <button type="submit" className="btn-gold shrink-0 px-6">
              Search
            </button>
          </form>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        {!query ? (
          <div className="mx-auto max-w-xl text-center">
            <p className="scripture-text text-xl italic leading-relaxed text-ink/60">
              “Thy word is a lamp unto my feet, and a light unto my path.”
            </p>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">Psalm 119:105</p>
            <p className="mt-8 text-sm leading-relaxed text-ink/50">
              Search every verse of the Scriptures: a word, a phrase, or a name.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink/10 pb-5">
              <p className="text-sm text-ink/60">
                <span className="font-semibold text-midnight">{results?.total ?? 0}</span>{" "}
                {results?.total === 1 ? "verse" : "verses"} for “{query}”
              </p>
              {results && results.total > 0 ? (
                <p className="text-[11px] uppercase tracking-[0.16em] text-ink/40">
                  Page {page} of {totalPages}
                </p>
              ) : null}
            </div>

            {results && results.results.length > 0 ? (
              <div className="divide-y divide-ink/10">
                {results.results.map((hit) => (
                  <Link
                    key={`${hit.book_slug}-${hit.chapter}-${hit.verse}`}
                    href={`/bible/${hit.book_slug}/${hit.chapter}#v${hit.verse}`}
                    className="group block py-6 transition hover:bg-white/50 sm:px-3"
                  >
                    <div className="flex items-baseline justify-between gap-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
                        {hit.reference}
                      </p>
                      <span className="text-ink/20 transition group-hover:text-gold" aria-hidden="true">
                        →
                      </span>
                    </div>
                    <p className="scripture-text mt-2 text-[17px] leading-relaxed text-ink/80">
                      <Highlight text={hit.text} tokens={tokens} />
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="py-14 text-center">
                <p className="font-display text-2xl text-midnight">No verses found</p>
                <p className="mt-3 text-sm text-ink/55">
                  Try a shorter phrase, a single word, or a reference such as “John 3:16”.
                </p>
              </div>
            )}

            {results && results.total > 40 ? (
              <nav className="mt-10 flex items-center justify-between border-t border-ink/10 pt-6">
                {page > 1 ? (
                  <Link
                    href={`/search?q=${encodeURIComponent(query)}&page=${page - 1}`}
                    className="btn-quiet"
                  >
                    ← Previous
                  </Link>
                ) : (
                  <span />
                )}
                {page < totalPages ? (
                  <Link
                    href={`/search?q=${encodeURIComponent(query)}&page=${page + 1}`}
                    className="btn-quiet"
                  >
                    Next →
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </>
        )}
      </section>
    </>
  );
}

function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  if (!tokens.length) return <>{text}</>;
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((part, index) => {
        const bare = part.toLowerCase().replace(/[^a-z0-9']/g, "");
        return tokens.includes(bare) ? (
          <mark key={index} className="search-mark">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        );
      })}
    </>
  );
}
