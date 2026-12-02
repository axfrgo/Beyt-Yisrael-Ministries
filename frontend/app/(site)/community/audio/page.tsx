import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import AudioLibrary from "@/components/AudioLibrary";

export const metadata: Metadata = {
  title: "Community audio library",
  description:
    "Music, podcasts, audio books and audio teachings released by approved creators in the Beyt Yisrael community.",
};

export default function CommunityAudioPage() {
  return (
    <>
      <PageHero
        kicker="Community audio library"
        title="Listen to what the house has released"
        subtitle="Music, podcasts, audio books and audio teachings from approved creators. Every creator and every piece is reviewed by the elders before it is published here."
      />
      <AudioLibrary />
    </>
  );
}
