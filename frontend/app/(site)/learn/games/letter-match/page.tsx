import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import LetterMatch from "@/components/LetterMatch";

export const metadata: Metadata = {
  title: "Aleph-Bet Match",
  description: "Match each Hebrew letter to its name in a short memory game.",
};

export default function LetterMatchPage() {
  return (
    <>
      <PageHero
        kicker="Game library"
        title="Aleph-Bet Match"
        subtitle="Six letters a deck. Turn two cards, match the letter to its name, and clear the deck in as few moves as you can."
      />
      <LetterMatch />
    </>
  );
}
