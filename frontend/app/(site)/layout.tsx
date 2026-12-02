import type { Metadata } from "next";
import SiteActivity from "@/components/SiteActivity";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import WelcomePopup from "@/components/WelcomePopup";
import { getNavPages, getSettings, metadataFromSettings } from "@/lib/api";
import { hexToRgbTriplet } from "@/lib/config";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSettings();
  return metadataFromSettings(settings);
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [settings, pages] = await Promise.all([getSettings(), getNavPages()]);
  const { theme } = settings;

  const themeCss = `:root{--c-primary:${hexToRgbTriplet(theme.primary)};--c-primary-dark:${hexToRgbTriplet(
    theme.primary_dark,
    "15 20 36",
  )};--c-accent:${hexToRgbTriplet(theme.accent, "181 139 70")};--c-accent-soft:${hexToRgbTriplet(
    theme.accent_soft,
    "236 223 194",
  )};--c-paper:${hexToRgbTriplet(theme.paper, "250 246 238")};--c-ink:${hexToRgbTriplet(theme.ink, "32 36 47")};}`;

  return (
    <div className="flex min-h-screen flex-col bg-parchment">
      <SiteActivity />
      <WelcomePopup
        enabled={settings.welcome.enabled}
        brandName={settings.brand.short_name || settings.brand.name}
        logoUrl={settings.brand.logo_url}
        text={settings.welcome.new_text}
      />
      <style dangerouslySetInnerHTML={{ __html: themeCss }} />
      <SiteHeader settings={settings} pages={pages} />
      <main className="flex-1">{children}</main>
      <SiteFooter settings={settings} pages={pages} />
    </div>
  );
}
