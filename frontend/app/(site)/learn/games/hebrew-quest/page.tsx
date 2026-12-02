import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import HebrewGame from "@/components/HebrewGame";

export const metadata: Metadata = {
  title: "Hebrew Quest",
  description:
    "Learn the Hebrew aleph-bet and first words with a short, free game. No account needed.",
};

export default function HebrewGamePage() {
  return (
    <>
      <PageHero
        kicker="House of study"
        title="Learn the letters by playing"
        subtitle="Ten short questions at a time: the letter, its name, and a first word from the Scriptures. Energy refills on its own, and every gift goes to the community rather than a paywall."
      />
      <HebrewGame />
    </>
  );
}
