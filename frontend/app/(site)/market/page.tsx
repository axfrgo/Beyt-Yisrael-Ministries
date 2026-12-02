import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import MarketBrowser from "@/components/MarketBrowser";

export const metadata: Metadata = {
  title: "Community market",
  description:
    "Approved members of Beyt Yisrael sell products and services to the house, with seller and buyer profiles.",
};

export default function MarketPage() {
  return (
    <>
      <PageHero
        kicker="Community market"
        title="Trade within the house"
        subtitle="Approved members sell what they make and offer what they do, and say what they are looking for. Every seller is known to the community, and every trade is between brothers and sisters."
      />
      <MarketBrowser />
    </>
  );
}
