import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import { getBooks } from "@/lib/books";

export const metadata: Metadata = {
  title: "Book shelf",
  description: "Chanoch (1 Enoch) and Yashar (Sefer HaYashar), read chapter by chapter.",
};

export const dynamic = "force-dynamic";

export default async function BookShelfPage() {
  const books = await getBooks();

  return (
    <>
      <PageHero
        kicker="Library · Book shelf"
        title="Ancient books, read in full"
        subtitle="The public-domain translations of Chanoch and Yashar, kept chapter by chapter so they can be read slowly and checked against the Scriptures."
      />

      <section className="container-page py-12 sm:py-16">
        {!books.length ? (
          <p className="border border-ink/10 bg-white px-6 py-12 text-center text-sm text-ink/55">
            The shelf is being prepared. Look again shortly.
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {books.map((book) => (
              <article key={book.id} className="border border-ink/10 bg-white p-7 shadow-card">
                <p className="eyebrow">Book</p>
                <h2 className="mt-3 font-display text-3xl font-semibold text-midnight">{book.title}</h2>
                <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold">
                  {book.subtitle}
                </p>
                {book.summary ? (
                  <p className="mt-4 text-sm leading-relaxed text-ink/65">{book.summary}</p>
                ) : null}
                <p className="mt-4 text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
                  {book.chapter_count} chapters
                </p>
                <Link
                  href={`/library/books/${book.slug}/1`}
                  className="btn-dark mt-6 px-5 py-3 text-[10.5px]"
                >
                  Start reading
                </Link>
              </article>
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink/10 pt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em]">
          <Link href="/library" className="text-midnight hover:text-gold">
            Video library
          </Link>
          <Link href="/courses" className="text-ink/45 hover:text-midnight">
            Community courses
          </Link>
          <Link href="/learn" className="text-ink/45 hover:text-midnight">
            Learning hub
          </Link>
        </div>
      </section>
    </>
  );
}
