import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import IdeaBoard from "@/components/IdeaBoard";
import { getIdeas } from "@/lib/api";

export const metadata: Metadata = {
  title: "Ideas for growth",
  description:
    "Bring an idea for the building up of the community and see what the assembly is planning together.",
};

export default async function IdeasPage() {
  const ideas = await getIdeas();

  return (
    <>
      <PageHero
        kicker="Community"
        title="Ideas for growth"
        subtitle="The house grows when every member brings what they carry. Send an idea for a study, a project, a work of care or a feast, and read what others have brought."
      />
      <IdeaBoard initialIdeas={ideas} />
    </>
  );
}
