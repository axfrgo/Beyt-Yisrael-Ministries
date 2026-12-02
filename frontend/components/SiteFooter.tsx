import Link from "next/link";
import { assetUrl } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";
import type { PageSummary, Settings } from "@/lib/types";
import { Emblem } from "./Ornament";

export default function SiteFooter({
  settings,
  pages,
}: {
  settings: Settings;
  pages: PageSummary[];
}) {
  const { brand, contact, social, footer } = settings;
  const year = new Date().getFullYear();
  const socials = [
    { href: social.youtube, label: "YouTube" },
    { href: social.facebook, label: "Facebook" },
    { href: social.instagram, label: "Instagram" },
  ].filter((item) => item.href);

  return (
    <footer className="safe-bottom bg-midnight-deep text-parchment/70">
      <div className="container-page py-16 sm:py-20">
        <div className="grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
          <div>
            <div className="flex items-center gap-3">
              <Emblem
                src={brand.logo_url ? assetUrl(brand.logo_url) : undefined}
                className="h-11 w-11 shrink-0 sm:h-12 sm:w-12"
              />
              <span className="min-w-0 font-display text-xl font-semibold text-parchment sm:text-2xl">
                {brand.name}
              </span>
            </div>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-parchment/60">{footer.blurb}</p>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">Explore</h3>
            <ul className="mt-5 space-y-1 text-sm sm:space-y-3">
              <li>
                <Link href="/bible" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Open the Scriptures
                </Link>
              </li>
              <li>
                <Link href="/daily" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Verse of the Day
                </Link>
              </li>
              <li>
                <Link href="/community" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Community
                </Link>
              </li>
              <li>
                <Link href="/learn" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Learning
                </Link>
              </li>
              <li>
                <Link href="/learn/creatures" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Creation and creatures
                </Link>
              </li>
              <li>
                <Link href="/library" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Video library
                </Link>
              </li>
              <li>
                <Link href="/search" className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                  Search the Scriptures
                </Link>
              </li>
              {pages.map((page) => (
                <li key={page.slug}>
                  <Link href={`/${page.slug}`} className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                    {page.nav_label || page.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">Gather</h3>
            <ul className="mt-5 space-y-3 text-sm">
              {(contact.service_times.length
                ? contact.service_times
                : ["Shabbat Service, Saturdays, 10:30 AM"]
              ).map((time) => (
                <li key={time} className="leading-relaxed">
                  {time}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">Connect</h3>
            <ul className="mt-5 space-y-3 text-sm">
              {contact.email ? (
                <li>
                  <a href={`mailto:${contact.email}`} className="inline-flex min-h-10 items-center transition hover:text-parchment sm:inline sm:min-h-0">
                    {contact.email}
                  </a>
                </li>
              ) : null}
              {contact.phone ? <li>{contact.phone}</li> : null}
              {contact.address ? <li className="leading-relaxed text-parchment/55">{contact.address}</li> : null}
            </ul>
            {socials.length ? (
              <div className="mt-5 flex gap-4 text-[11px] uppercase tracking-[0.18em]">
                {socials.map((item) => (
                  <a
                    key={item.label}
                    href={safeHref(item.href)}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex min-h-10 items-center text-parchment/60 transition hover:text-gold-soft sm:inline sm:min-h-0"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {brand.footer_scripture.text ? (
          <div className="mt-14 border-t border-white/10 pt-12 text-center">
            <p className="scripture-text mx-auto max-w-3xl text-lg italic leading-relaxed text-parchment/75">
              “{brand.footer_scripture.text}”
            </p>
            <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
              {brand.footer_scripture.reference}
            </p>
          </div>
        ) : null}

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-8 text-[10.5px] uppercase tracking-[0.18em] text-parchment/40 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {footer.copyright}
          </p>
          <p>{settings.bible.translation_name}</p>
        </div>
      </div>
    </footer>
  );
}
