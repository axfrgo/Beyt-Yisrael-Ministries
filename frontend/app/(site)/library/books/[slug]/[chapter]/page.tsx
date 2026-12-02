import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBookChapter } from "@/lib/books";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>;
}): Promise<Metadata> {
  const { slug, chapter } = await params;
  const payload = await getBookChapter(slug, Number(chapter));
  return payload
    ? { title: `${payload.book.title} ${payload.chapter.number}` }
    : { title: "Chapter" };
}

export default async function BookChapterPage({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>;
}) {
  const { slug, chapter } = await params;
  const number = Number(chapter);
  if (!Number.isInteger(number) || number < 1) notFound();

  const payload = await getBookChapter(slug, number);
  if (!payload) notFound();

  const { book, chapter: text, prev, next, total } = payload;
  const paragraphs = text.text.split(/\n{2,}/).filter((block) => block.trim());

  return (
    <article className="container-narrow py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
        <Link
          href={`/library/books/${book.slug}`}
          className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink/45 transition hover:text-midnight"
        >
          {book.title}
        </Link>
        <span className="text-[10.5px] uppercase tracking-[0.16em] text-ink/40">
          Chapter {text.number} of {total}
        </span>
      </div>

      <h1 className="display mt-8 text-3xl leading-tight text-midnight">{book.title}</h1>
      <p className="mt-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-gold">
        Chapter {text.number}
        {text.title ? ` · ${text.title}` : ""}
      </p>

      <div className="scripture-text mt-8 space-y-4 text-[17.5px] leading-[1.95] text-ink/80">
        {paragraphs.map((block, index) => (
          <p key={index} className="whitespace-pre-line">
            {block.trim()}
          </p>
        ))}
      </div>

      <nav className="mt-12 flex items-center justify-between gap-3 border-t border-ink/10 pt-6">
        {prev ? (
          <Link
            href={`/library/books/${book.slug}/${prev}`}
            className="btn-quiet px-5 py-3 text-[10.5px]"
          >
            Chapter {prev}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={`/library/books/${book.slug}/${next}`}
            className="btn-dark px-5 py-3 text-[10.5px]"
          >
            Chapter {next}
          </Link>
        ) : (
          <Link href={`/library/books/${book.slug}`} className="btn-quiet px-5 py-3 text-[10.5px]">
            Back to the chapters
          </Link>
        )}
      </nav>

      {book.source_url ? (
        <p className="mt-8 text-xs text-ink/40">
          Public-domain translation.{" "}
          <a
            href={book.source_url}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-gold/40 underline-offset-4 transition hover:text-midnight"
          >
            Source
          </a>
        </p>
      ) : null}
    </article>
  );
}
