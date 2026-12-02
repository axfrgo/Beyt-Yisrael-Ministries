import type { Metadata } from "next";
import PageHero from "@/components/PageHero";
import VerifyEmail from "@/components/VerifyEmail";

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Confirm the email address on your Beyt Yisrael community account.",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return (
    <>
      <PageHero
        kicker="Community account"
        title="Verify your email"
        subtitle="A verified address keeps the market contacts in the hands of real members."
      />
      <VerifyEmail token={params.token || ""} />
    </>
  );
}
