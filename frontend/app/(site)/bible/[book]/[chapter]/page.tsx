import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BibleReader from "@/components/BibleReader";
import { getBooks, getChapter } from "@/lib/api";

type Params = { book: string; chapter: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { book, chapter } = await params;
  const data = await getChapter(book, Number(chapter));
  if (!data) return { title: "Scripture not found" };
  return {
    title: `${data.book.name} ${data.chapter}`,
    description: `Read ${data.book.name} chapter ${data.chapter} in the ${data.translation.translation_name}.`,
  };
}

export default async function ChapterPage({ params }: { params: Promise<Params> }) {
  const { book, chapter } = await params;
  const chapterNumber = Number(chapter);
  if (!Number.isInteger(chapterNumber) || chapterNumber < 1) notFound();

  const [data, booksResponse] = await Promise.all([getChapter(book, chapterNumber), getBooks()]);
  if (!data) notFound();

  return <BibleReader chapter={data} books={booksResponse?.books ?? []} />;
}
