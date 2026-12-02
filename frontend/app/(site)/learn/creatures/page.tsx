import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import CreatureBrowser from "@/components/CreatureBrowser";

export const metadata: Metadata = {
  title: "Creation and creatures",
  description:
    "Every creature weighed against the Torah test and the observable evidence, with a source for each record.",
};

export default function CreaturesPage() {
  return (
    <>
      <PageHero
        kicker="Learning · Creation"
        title="Clean, unclean, and still unresolved"
        subtitle="Each record sets out the Torah test, what can be observed in the creature itself, and the source that evidence rests on."
      />
      <CreatureBrowser />
    </>
  );
}
