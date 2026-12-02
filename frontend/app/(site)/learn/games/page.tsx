import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Game library",
  description: "Free games for learning the Hebrew letters and the clean and unclean creatures.",
};

const GAMES = [
  {
    href: "/learn/games/hebrew-quest",
    kicker: "Hebrew Quest",
    title: "Learn the letters by playing",
    body: "Ten questions at a time on the letters, their names and first words. Energy refills on its own, and gifts go to the community care fund.",
    meta: "Letters · 10 questions",
    featured: true,
  },
  {
    href: "/learn/games/letter-match",
    kicker: "Aleph-Bet Match",
    title: "Match the letter to its name",
    body: "Six pairs a deck. Turn the cards, remember the shapes, and clear the deck in as few moves as you can.",
    meta: "Letters · memory",
    featured: false,
  },
  {
    href: "/learn/games/creation-sort",
    kicker: "Clean or Unclean",
    title: "Sort the creatures",
    body: "Ten creatures at a time, each weighed against the Torah test. Read the reason after every answer.",
    meta: "Creatures · 10 questions",
    featured: false,
  },
];

export default function GamesPage() {
  return (
    <>
      <PageHero
        kicker="Game library"
        title="Learn the house tongue by playing"
        subtitle="Short games for the letters and the creatures, free and with no account. More are added as the house builds them."
      />

      <section className="container-page py-10 sm:py-14">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((game) => (
            <Link
              key={game.href}
              href={game.href}
              className={
                game.featured
                  ? "group flex flex-col border border-gold/40 bg-gold/[0.06] p-7 shadow-card transition hover:border-gold"
                  : "group flex flex-col border border-ink/10 bg-white p-7 shadow-card transition hover:border-gold"
              }
            >
              <p className="eyebrow">{game.kicker}</p>
              <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">{game.title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-ink/65">{game.body}</p>
              <p className="mt-auto pt-5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-gold">
                {game.meta}
              </p>
            </Link>
          ))}
        </div>

        <p className="mt-8 max-w-2xl text-xs leading-relaxed text-ink/45">
          Every game is free. The letter games use the ministry&apos;s aleph-bet, and the creature game
          uses the same clean and unclean records as the study library.
        </p>
      </section>
    </>
  );
}
