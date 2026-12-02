import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero";
import { getBook } from "@/lib/books";
import { safeHref } from "@/lib/safeUrl";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const book = await getBook(slug);
  return book ? { title: book.title, description: book.summary } : { title: "Book" };
}

export const dynamic = "force-dynamic";

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const book = await getBook(slug);
  if (!book) notFound();

  return (
    <>
      <PageHero kicker="Library · Book shelf" title={book.title} subtitle={book.subtitle} />

      <section className="container-page py-12 sm:py-16">
        <div className="flex flex-col gap-6 border-b border-ink/10 pb-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl">
            {book.summary ? <p className="text-[15px] leading-relaxed text-ink/70">{book.summary}</p> : null}
            <p className="mt-3 text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
              {book.chapter_count} chapters
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={`/library/books/${book.slug}/1`} className="btn-dark px-5 py-3 text-[10.5px]">
              Start reading
            </Link>
            {book.source_url ? (
              <a
                href={safeHref(book.source_url)}
                target="_blank"
                rel="noreferrer"
                className="btn-quiet px-5 py-3 text-[10.5px]"
              >
                Source
              </a>
            ) : null}
          </div>
        </div>

        <h2 className="mt-8 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
          Chapters
        </h2>
        <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
          {book.chapters.map((chapter) => (
            <Link
              key={chapter.number}
              href={`/library/books/${book.slug}/${chapter.number}`}
              title={chapter.title || `Chapter ${chapter.number}`}
              className="border border-ink/10 bg-white py-2.5 text-center font-display text-base text-midnight transition hover:border-gold hover:text-gold"
            >
              {chapter.number}
            </Link>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink/10 pt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em]">
          <Link href="/library/books" className="text-midnight hover:text-gold">
            The book shelf
          </Link>
          <Link href="/library" className="text-ink/45 hover:text-midnight">
            Video library
          </Link>
        </div>
      </section>
    </>
  );
}
