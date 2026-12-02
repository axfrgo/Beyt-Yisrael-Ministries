import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import LibraryBrowser from "@/components/LibraryBrowser";
import { getBooks } from "@/lib/books";
import { getCourses } from "@/lib/teachings";

export const metadata: Metadata = {
  title: "Library",
  description:
    "Teachings, sermons, the book shelf and community courses from Beyt Yisrael Ministries.",
};

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const [books, courses] = await Promise.all([getBooks(), getCourses()]);

  return (
    <>
      <PageHero
        kicker="Library"
        title="Teachings to watch, books to read"
        subtitle="Sermons and studies, each with a short preview and its own page to read, and the ancient books kept chapter by chapter."
      />

      <LibraryBrowser />

      <section id="books" className="border-t border-ink/10 bg-parchment/60">
        <div className="container-page py-12 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Book shelf</p>
              <h2 className="mt-2 font-display text-3xl font-semibold text-midnight">
                Read the ancient books
              </h2>
            </div>
            <Link
              href="/library/books"
              className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/45 transition hover:text-midnight"
            >
              Open the shelf
            </Link>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {books.map((book) => (
              <Link
                key={book.id}
                href={`/library/books/${book.slug}`}
                className="border border-ink/10 bg-white p-6 transition hover:border-gold"
              >
                <h3 className="font-display text-2xl text-midnight">{book.title}</h3>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
                  {book.chapter_count} chapters
                </p>
                <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-ink/60">{book.summary}</p>
              </Link>
            ))}
            {!books.length ? (
              <p className="border border-ink/10 bg-white px-6 py-10 text-center text-sm text-ink/45 sm:col-span-2">
                The book shelf is being prepared.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink/10 pb-4">
          <div>
            <p className="eyebrow">Community courses</p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-midnight">
              Learn together, at your pace
            </h2>
          </div>
          <Link
            href="/courses"
            className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/45 transition hover:text-midnight"
          >
            All courses
          </Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {courses.map((course) => (
            <Link
              key={course.id}
              href={`/courses/${course.slug}`}
              className="border border-ink/10 bg-white p-6 transition hover:border-gold"
            >
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink/35">
                {course.level}
              </p>
              <h3 className="mt-2 font-display text-2xl text-midnight">{course.title}</h3>
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink/60">{course.summary}</p>
              <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-gold">
                {course.lesson_count} lessons
              </p>
            </Link>
          ))}
          {!courses.length ? (
            <p className="border border-ink/10 bg-white px-6 py-10 text-center text-sm text-ink/45 sm:col-span-2">
              Courses are being prepared.
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}
