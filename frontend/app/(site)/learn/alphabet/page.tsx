import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import { getLetters } from "@/lib/learn";
import { safeHref } from "@/lib/safeUrl";

export const metadata: Metadata = {
  title: "Hebrew aleph-bet",
  description:
    "The twenty-two Hebrew letters, their paleo forms, sounds, and a first word from the Scriptures.",
};

export default async function AlphabetPage() {
  const letters = await getLetters();

  return (
    <>
      <PageHero
        kicker="Learning · Aleph-bet"
        title="Twenty-two letters, one language"
        subtitle="Read each letter in its modern and ancient form, hear how it sounds, and learn a first word from the Scriptures."
      />

      <section className="container-page py-12 sm:py-16">
        {!letters.length ? (
          <p className="border border-ink/10 bg-white px-6 py-12 text-center text-sm text-ink/55">
            The letters are being prepared. Look again shortly.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {letters.map((letter) => (
              <article key={letter.name} className="border border-ink/10 bg-white p-6 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-baseline gap-4">
                    <span className="font-scripture text-5xl leading-none text-midnight">
                      {letter.modern}
                    </span>
                    <span className="font-scripture text-3xl leading-none text-gold/70">
                      {letter.paleo}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/35">
                    {letter.position}
                  </span>
                </div>

                <h2 className="mt-4 font-display text-xl font-semibold text-midnight">
                  {letter.name}
                </h2>
                <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gold">
                  {letter.translit}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-ink/65">{letter.sound}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink/45">{letter.cue}</p>

                {letter.word ? (
                  <div className="mt-4 border-t border-ink/10 pt-4">
                    <p className="font-scripture text-2xl text-midnight">{letter.word}</p>
                    <p className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink/45">
                      {letter.word_translit}
                    </p>
                    <p className="mt-1 text-sm text-ink/60">{letter.meaning}</p>
                  </div>
                ) : null}

                {letter.wiki_url ? (
                  <a
                    href={safeHref(letter.wiki_url)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-block text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/40 underline decoration-gold/40 underline-offset-4 transition hover:text-midnight"
                  >
                    Source
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink/10 pt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em]">
          <Link href="/learn" className="text-midnight hover:text-gold">
            Learning hub
          </Link>
          <Link href="/learn/creatures" className="text-ink/45 hover:text-midnight">
            Creation and creatures
          </Link>
          <Link href="/bible" className="text-ink/45 hover:text-midnight">
            Open the Scriptures
          </Link>
        </div>
      </section>
    </>
  );
}
