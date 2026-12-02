import type { Metadata } from "next";
import ProfileView from "@/components/community/ProfileView";

export const metadata: Metadata = {
  title: "Public profile",
  description: "A public community profile, with posts, followers and following.",
};

export default async function CommunityProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return <ProfileView username={decodeURIComponent(username)} />;
}
