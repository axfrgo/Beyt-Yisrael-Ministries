import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import MemberAccess from "@/components/community/MemberAccess";

export const metadata: Metadata = {
  title: "Community access",
  description: "Create a community account or sign in to your public profile.",
};

export default function CommunityJoinPage() {
  return (
    <>
      <PageHero
        kicker="Community access"
        title="A public house, a public profile"
        subtitle="Create your account to post, comment, like, repost and follow. Every profile is public, and your email address is never shown."
      />
      <MemberAccess />
    </>
  );
}
