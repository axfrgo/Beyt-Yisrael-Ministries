import Link from "next/link";
import BlockRenderer from "@/components/BlockRenderer";
import { Ornament } from "@/components/Ornament";
import { getDaily, getPage, getSettings } from "@/lib/api";
import { assetUrl } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";

export default async function HomePage() {
  const [settings, page, daily] = await Promise.all([getSettings(), getPage("home"), getDaily()]);
  const hero = settings.hero;
  const contextHref = daily?.context
    ? `/bible/${daily.context.book_slug}/${daily.context.chapter}${daily.context.verse ? `#v${daily.context.verse}` : ""}`
    : "/daily";

  return (
    <>
      <section className="relative flex min-h-[86vh] items-center overflow-hidden bg-midnight">
        {hero.image ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={assetUrl(hero.image)} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : null}
        <div className="absolute inset-0 hero-scrim" />
        <div className="container-page relative py-28">
          <div className="article-fade max-w-3xl">
            <div className="flex items-center gap-4">
              <span className="h-px w-12 bg-gold" />
              <p className="eyebrow">{hero.kicker}</p>
            </div>
            <h1 className="display mt-6 text-[2.35rem] leading-[1.02] text-parchment min-[380px]:text-[2.9rem] sm:text-6xl lg:text-[4.4rem]">
              {hero.title}
            </h1>
            <p className="mt-7 max-w-xl text-[15.5px] leading-[1.8] text-parchment/75 sm:text-base">
              {hero.subtitle}
            </p>
            <div className="mt-10 flex flex-wrap gap-4">
              <Link href={safeHref(hero.primary_href, "/bible")} className="btn-gold">
                {hero.primary_label || "Read the Scriptures"}
              </Link>
              {hero.secondary_label ? (
                <Link href={safeHref(hero.secondary_href, "/contact")} className="btn-outline">
                  {hero.secondary_label}
                </Link>
              ) : null}
            </div>
            <div className="mt-14 flex flex-wrap items-center gap-x-6 gap-y-3 text-[10.5px] uppercase tracking-[0.22em] text-parchment/45">
              <span>{settings.bible.translation_name}</span>
              <span className="h-3 w-px bg-parchment/20" aria-hidden="true" />
              <span>66 Books</span>
              <span className="h-3 w-px bg-parchment/20" aria-hidden="true" />
              <span>1,189 Chapters</span>
            </div>
          </div>
        </div>
      </section>

      {daily ? (
        <section className="relative z-10 -mt-14 sm:-mt-16">
          <div className="container-page">
            <div className="border border-gold/25 bg-parchment px-6 py-10 shadow-soft sm:px-12">
              <div className="grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
                <div>
                  <p className="eyebrow">Verse of the day</p>
                  <p className="scripture-text mt-4 max-w-3xl text-[1.35rem] leading-[1.65] text-midnight sm:text-[1.55rem]">
                    “{daily.text}”
                  </p>
                  <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-ink/45">
                    {daily.reference} · {settings.bible.translation_short}
                  </p>
                </div>
                <Link href={contextHref} className="btn-quiet whitespace-nowrap">
                  Read in context <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {page?.blocks.map((block) => <BlockRenderer key={block.id} block={block} />)}

      <section className="bg-midnight py-20 text-parchment">
        <div className="container-page grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="eyebrow">The Scriptures</p>
            <h2 className="display mt-4 text-4xl leading-tight sm:text-5xl">
              Every book. Every chapter.
              <br />
              Free to read.
            </h2>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-parchment/65">
              The complete {settings.bible.translation_name}, from Bereshit to Hitgalut, quiet, uncluttered, and
              made for reading. Search a word or a passage and pick up where you left off.
            </p>
            <form action="/search" className="mt-8 flex max-w-md gap-0">
              <label htmlFor="home-search" className="sr-only">
                Search the Scriptures
              </label>
              <input
                id="home-search"
                name="q"
                type="search"
                placeholder="Search a word or passage…"
                className="w-full border border-white/15 bg-white/5 px-4 py-3.5 text-sm text-parchment placeholder:text-parchment/40 focus:border-gold focus:outline-none"
              />
              <button type="submit" className="btn-gold shrink-0 px-5">
                Search
              </button>
            </form>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="border border-white/10 bg-white/[0.04] p-6">
              <p className="display text-5xl text-gold">39</p>
              <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-parchment/55">Tanakh books</p>
            </div>
            <div className="border border-white/10 bg-white/[0.04] p-6">
              <p className="display text-5xl text-gold">27</p>
              <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-parchment/55">Apostolic Writings</p>
            </div>
            <Link
              href="/bible"
              className="col-span-2 flex items-center justify-between border border-gold/30 px-6 py-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold transition hover:bg-gold hover:text-midnight-deep"
            >
              Browse all books <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <Ornament className="mt-20 opacity-60" />
      </section>
    </>
  );
}
