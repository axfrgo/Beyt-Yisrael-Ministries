import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import GivingPanel from "@/components/GivingPanel";
import { getCampaigns } from "@/lib/api";

export const metadata: Metadata = {
  title: "Giving and projects",
  description:
    "Community projects, fundraisers and the Shabbat and Regalim offerings for Beyt Yisrael Ministries.",
};

export default async function GivePage({
  searchParams,
}: {
  searchParams: Promise<{ fund?: string; paid?: string; cancelled?: string }>;
}) {
  const [campaigns, params] = await Promise.all([getCampaigns(), searchParams]);

  return (
    <>
      <PageHero
        kicker="Giving"
        title="Build the house together"
        subtitle="The Sabbath offering, the three times of the year, the care of households in need, and the projects the community chooses together. Give with a willing heart."
      />
      <GivingPanel
        initialCampaigns={campaigns}
        initialFund={params.fund}
        initialPaid={params.paid === "1"}
        initialCancelled={params.cancelled === "1"}
      />

      <section className="border-t border-ink/10 bg-white">
        <div className="container-page grid gap-8 py-12 sm:grid-cols-3 sm:py-14">
          <div>
            <p className="eyebrow">Shabbat</p>
            <h2 className="mt-2 font-display text-xl font-semibold text-midnight">Every Sabbath</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/60">
              The Sabbath offering is brought each week as the house gathers, a freewill gift for the
              work of the assembly.
            </p>
          </div>
          <div>
            <p className="eyebrow">Regalim</p>
            <h2 className="mt-2 font-display text-xl font-semibold text-midnight">Three times a year</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/60">
              At Matsot, at Shavuot and at Sukkot the males of the house appear before YHWH, and no one
              appears empty handed (Shemot 23:14-17).
            </p>
          </div>
          <div>
            <p className="eyebrow">The house</p>
            <h2 className="mt-2 font-display text-xl font-semibold text-midnight">Upkeep and care</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/60">
              The building fund and the care fund keep the doors open and no household in the assembly
              forgotten.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
