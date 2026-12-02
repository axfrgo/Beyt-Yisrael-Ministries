import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BlockRenderer from "@/components/BlockRenderer";
import ContactForm from "@/components/ContactForm";
import PageHero from "@/components/PageHero";
import { getPage, getSettings } from "@/lib/api";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPage(slug);
  if (!page) return { title: "Page not found" };
  return {
    title: page.seo_title || page.title,
    description: page.seo_description || page.summary || undefined,
  };
}

export default async function CmsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [page, settings] = await Promise.all([getPage(slug), getSettings()]);
  if (!page) notFound();

  return (
    <>
      <PageHero
        kicker={page.hero_kicker}
        title={page.hero_title || page.title}
        subtitle={page.hero_subtitle}
        image={page.hero_image}
      />

      {page.blocks.map((block) => (
        <BlockRenderer key={block.id} block={block} />
      ))}

      {slug === "contact" ? (
        <section id="contact-form" className="border-t border-ink/10 bg-parchment/60 py-12 sm:py-16">
          <div className="container-page grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
            <div>
              <p className="eyebrow">Send a message</p>
              <h2 className="mt-3 font-display text-3xl leading-tight text-midnight sm:text-4xl">
                Write to the house
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-ink/60">
                Tell us how we can help, ask about your first visit, or share a prayer request. Your
                message goes straight to the ministry inbox, and you can reply to our answer from your
                own email.
              </p>
              <p className="mt-4 text-sm leading-relaxed text-ink/60">
                We usually write back within a few days. Shabbat shalom.
              </p>
            </div>
            <ContactForm email={settings.contact.email} />
          </div>
        </section>
      ) : null}

      {slug === "contact" ? (
        <section className="border-t border-ink/10 bg-white/50 py-16">
          <div className="container-page grid gap-10 md:grid-cols-3">
            <div>
              <p className="eyebrow">Write to us</p>
              {settings.contact.email ? (
                <a
                  href={`mailto:${settings.contact.email}`}
                  className="mt-4 block font-display text-2xl text-midnight underline decoration-gold/40 underline-offset-8 hover:text-gold"
                >
                  {settings.contact.email}
                </a>
              ) : null}
              {settings.contact.phone ? (
                <p className="mt-4 text-sm text-ink/60">{settings.contact.phone}</p>
              ) : null}
            </div>
            <div>
              <p className="eyebrow">Where we meet</p>
              <p className="mt-4 text-sm leading-relaxed text-ink/65">
                {settings.contact.address || "Meeting location shared upon request."}
              </p>
            </div>
            <div>
              <p className="eyebrow">Weekly rhythm</p>
              <ul className="mt-4 space-y-2 text-sm text-ink/65">
                {settings.contact.service_times.map((time) => (
                  <li key={time}>{time}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="container-page mt-12 border-t border-ink/10 pt-8 text-center">
            <Link href="/bible" className="btn-quiet">
              Read the Scriptures while you wait
            </Link>
          </div>
        </section>
      ) : null}
    </>
  );
}
