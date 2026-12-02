import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import CommunityFeed from "@/components/community/CommunityFeed";
import WelcomeBanner from "@/components/WelcomeBanner";
import { getSettings } from "@/lib/api";

export const metadata: Metadata = {
  title: "Community",
  description:
    "Public profiles, posts, likes, comments, reposts and follows for the Beyt Yisrael community.",
};

export default async function CommunityPage() {
  const settings = await getSettings();

  return (
    <>
      <PageHero
        kicker="Community"
        title="Walk together, wherever you are"
        subtitle="Every member has a public profile. Post a word or a verse, like and comment, repost what blessed you, and follow the brothers and sisters you want to hear from."
      />
      {settings.welcome.enabled ? (
        <WelcomeBanner
          firstText={settings.welcome.new_text}
          returningText={settings.welcome.returning_text}
          popupEnabled
        />
      ) : null}
      <CommunityFeed />
    </>
  );
}
