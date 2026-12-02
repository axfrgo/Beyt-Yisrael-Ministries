import { API_BASE } from "./config";

export type BookSummary = {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  summary: string;
  source_url: string;
  position: number;
  chapter_count: number;
};

export type BookChapterMeta = { number: number; title: string; size: number };

export type BookDetail = BookSummary & { chapters: BookChapterMeta[] };

export type BookChapterPayload = {
  book: BookSummary;
  chapter: { number: number; title: string; text: string };
  total: number;
  prev: number | null;
  next: number | null;
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`API ${path} responded ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function getBooks(): Promise<BookSummary[]> {
  try {
    const data = await getJson<{ books: BookSummary[] }>("/api/library/books");
    return data.books;
  } catch {
    return [];
  }
}

export async function getBook(slug: string): Promise<BookDetail | null> {
  try {
    const data = await getJson<{ book: BookDetail }>(`/api/library/books/${encodeURIComponent(slug)}`);
    return data.book;
  } catch {
    return null;
  }
}

export async function getBookChapter(slug: string, number: number): Promise<BookChapterPayload | null> {
  try {
    return await getJson<BookChapterPayload>(
      `/api/library/books/${encodeURIComponent(slug)}/${number}`,
    );
  } catch {
    return null;
  }
}
