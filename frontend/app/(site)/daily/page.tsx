import type { Metadata } from "next";
import Link from "next/link";
import { Ornament } from "@/components/Ornament";
import { getDaily, getSettings } from "@/lib/api";

export const metadata: Metadata = {
  title: "Verse of the Day",
  description: "A daily scripture reading from Beyt Yisrael Ministries.",
};

export default async function DailyPage() {
  const [daily, settings] = await Promise.all([getDaily(), getSettings()]);
  const dateLabel = daily
    ? new Date(`${daily.date}T12:00:00`).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";
  const contextHref = daily?.context
    ? `/bible/${daily.context.book_slug}/${daily.context.chapter}${daily.context.verse ? `#v${daily.context.verse}` : ""}`
    : "/bible";

  return (
    <>
      <section className="relative overflow-hidden bg-midnight pb-20 pt-24 text-parchment">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 20% 0%, rgba(181,139,70,0.4), transparent 45%), radial-gradient(circle at 80% 90%, rgba(181,139,70,0.2), transparent 50%)",
          }}
        />
        <div className="container-page relative text-center">
          <p className="eyebrow">Verse of the day</p>
          <h1 className="display mt-4 text-4xl sm:text-5xl">Daily reading</h1>
          <p className="mt-3 text-[11px] uppercase tracking-[0.22em] text-parchment/45">{dateLabel}</p>
        </div>
      </section>

      {daily ? (
        <section className="container-page -mt-12 pb-16">
          <div className="mx-auto max-w-3xl border border-gold/25 bg-parchment px-6 py-12 text-center shadow-soft sm:px-14 sm:py-16">
            <Ornament />
            <p className="scripture-text mt-8 text-[1.5rem] leading-[1.7] text-midnight sm:text-[1.9rem]">
              “{daily.text}”
            </p>
            <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
              {daily.reference} · {settings.bible.translation_short}
            </p>
            {daily.note ? (
              <p className="mx-auto mt-6 max-w-lg text-sm italic leading-relaxed text-ink/55">{daily.note}</p>
            ) : null}
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link href={contextHref} className="btn-dark">
                Read in context
              </Link>
              <Link href="/bible" className="btn-quiet">
                Open the Scriptures
              </Link>
            </div>
          </div>

          <div className="mx-auto mt-14 grid max-w-3xl gap-8 sm:grid-cols-2">
            <div className="border-t border-gold/40 pt-6">
              <h2 className="display text-2xl text-midnight">A quiet beginning</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/65">
                Read slowly. Let one line stay with you through the day, and carry it into prayer.
              </p>
            </div>
            <div className="border-t border-gold/40 pt-6">
              <h2 className="display text-2xl text-midnight">Go deeper</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/65">
                Search a word or theme to trace it through the whole of Scripture.
              </p>
              <Link
                href="/search"
                className="mt-4 inline-flex text-[11px] font-semibold uppercase tracking-[0.18em] text-gold hover:text-midnight"
              >
                Search the Scriptures →
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <section className="container-page py-20 text-center">
          <p className="text-sm text-ink/60">
            The daily reading is unavailable right now.{" "}
            <Link href="/bible" className="text-gold underline underline-offset-4">
              Open the Scriptures instead
            </Link>
            .
          </p>
        </section>
      )}
    </>
  );
}
