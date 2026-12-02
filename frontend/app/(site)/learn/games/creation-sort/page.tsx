import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import CreationSort from "@/components/CreationSort";

export const metadata: Metadata = {
  title: "Clean or Unclean",
  description: "Sort the creatures by the Torah test and read the reason for each answer.",
};

export default function CreationSortPage() {
  return (
    <>
      <PageHero
        kicker="Game library"
        title="Clean or Unclean"
        subtitle="Ten creatures at a time. Look at the feet, the fins and the wings, decide, and read the reason after every answer."
      />
      <CreationSort />
    </>
  );
}
