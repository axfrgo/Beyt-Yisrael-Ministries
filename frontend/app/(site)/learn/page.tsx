import type { Metadata } from "next";
import Link from "next/link";
import { getLearningOverview, getLetters } from "@/lib/learn";

export const metadata: Metadata = {
  title: "Learning",
  description:
    "The Hebrew aleph-bet, first words, and the creature records with their Torah test and observable evidence.",
};

export default async function LearnPage() {
  const [overview, letters] = await Promise.all([getLearningOverview(), getLetters()]);

  return (
    <>
      <section className="relative overflow-hidden bg-midnight pb-16 pt-24 text-parchment">
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            background:
              "radial-gradient(circle at 15% 10%, rgba(181,139,70,0.35), transparent 42%), radial-gradient(circle at 85% 90%, rgba(181,139,70,0.2), transparent 48%)",
          }}
        />
        <div className="container-page relative">
          <p className="eyebrow">Learning</p>
          <h1 className="display mt-4 max-w-3xl text-4xl leading-tight sm:text-6xl">
            Read the Scriptures in their own tongue
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-parchment/70">
            The letters, the sounds, the first words, and the creatures named in the Torah, each one
            weighed against what can be observed and traced to its source.
          </p>
        </div>
      </section>

      {letters.length ? (
        <section className="border-b border-ink/10 bg-parchment">
          <div className="container-page flex flex-wrap items-baseline gap-x-5 gap-y-3 py-7">
            {letters.map((letter) => (
              <Link
                key={letter.name}
                href="/learn/alphabet"
                className="font-scripture text-2xl text-midnight transition hover:text-gold sm:text-3xl"
                title={`${letter.name} · ${letter.translit}`}
              >
                {letter.modern}
              </Link>
            ))}
            <span className="text-[10px] uppercase tracking-[0.18em] text-ink/40">
              Twenty-two letters
            </span>
          </div>
        </section>
      ) : null}

      <section className="container-page py-12 sm:py-16">
        <div className="grid gap-5 md:grid-cols-2">
          <Link
            href="/learn/alphabet"
            className="group border border-ink/10 bg-white p-7 shadow-card transition hover:border-gold"
          >
            <p className="eyebrow">Aleph-bet</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
              The twenty-two letters
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/65">
              Each letter in its modern and paleo form, how it sounds, and a first word from the
              Scriptures with its meaning.
            </p>
            <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold">
              {overview ? `${overview.letters} letters` : "Open the letters"}
            </p>
          </Link>

          <Link
            href="/learn/creatures"
            className="group border border-ink/10 bg-white p-7 shadow-card transition hover:border-gold"
          >
            <p className="eyebrow">Creation and creatures</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
              Clean, unclean, unresolved
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/65">
              Every creature weighed against the Torah test and the observable evidence, with a source
              to check for yourself.
            </p>
            <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold">
              {overview
                ? `${overview.creatures} records, ${overview.clean} clean, ${overview.groups} groups`
                : "Open the records"}
            </p>
          </Link>

          <Link
            href="/learn/games"
            className="group border border-gold/40 bg-gold/[0.06] p-7 shadow-card transition hover:border-gold"
          >
            <p className="eyebrow">Game library</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
              Learn the letters by playing
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/65">
              Three free games: the Hebrew quest, an aleph-bet memory match, and sorting the clean
              and unclean creatures. No account and no paywall.
            </p>
            <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold">
              Open the games
            </p>
          </Link>

          <Link
            href="/library"
            className="group border border-ink/10 bg-white p-7 shadow-card transition hover:border-gold"
          >
            <p className="eyebrow">Video library</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
              Teachings to watch
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/65">
              Sermons, Torah studies and testimonies gathered on one shelf and ready to open.
            </p>
            <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold">
              Open the library
            </p>
          </Link>

          <Link
            href="/bible"
            className="group border border-ink/10 bg-white p-7 shadow-card transition hover:border-gold"
          >
            <p className="eyebrow">Scriptures</p>
            <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
              Read the whole house
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/65">
              From Bereshit to Hitgalut in the Restored Names edition, with the sacred names kept in
              place.
            </p>
            <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold">
              Open the reader
            </p>
          </Link>
        </div>

        <p className="mt-8 max-w-2xl text-xs leading-relaxed text-ink/45">
          The aleph-bet and the creature records come from the ministry&apos;s EMET study library. Every
          record links to the source it rests on.
        </p>
      </section>
    </>
  );
}
