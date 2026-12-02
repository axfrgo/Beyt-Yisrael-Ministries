import Link from "next/link";
import { assetUrl, cn } from "@/lib/config";
import { safeHref } from "@/lib/safeUrl";
import type { Block, BlockData } from "@/lib/types";
import { Ornament } from "./Ornament";

function paragraphs(value: string): string[] {
  return String(value || "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function Action({
  href,
  children,
  variant = "gold",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "gold" | "quiet" | "outline";
}) {
  const target = safeHref(href);
  if (!href || target === "#") return null;
  const className = variant === "gold" ? "btn-gold" : variant === "outline" ? "btn-outline" : "btn-quiet";
  if (target.startsWith("/")) {
    return (
      <Link href={target} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={target}
      className={className}
      target={target.startsWith("http") ? "_blank" : undefined}
      rel={target.startsWith("http") ? "noreferrer noopener" : undefined}
    >
      {children}
    </a>
  );
}

function Heading({ data }: { data: BlockData }) {
  const Tag = data.level === 3 ? "h3" : "h2";
  return (
    <section className="pt-16 sm:pt-20">
      <div className="container-narrow text-center">
        {data.eyebrow ? <p className="eyebrow">{data.eyebrow}</p> : null}
        <Tag
          className={cn(
            "display mx-auto mt-3 max-w-3xl text-midnight",
            data.level === 3 ? "text-3xl sm:text-[2.4rem]" : "text-4xl sm:text-5xl",
          )}
        >
          {data.text}
        </Tag>
      </div>
    </section>
  );
}

function RichText({ data }: { data: BlockData }) {
  const body = paragraphs(data.body);
  return (
    <section className="pt-8">
      <div className={data.width === "wide" ? "container-page" : "container-narrow"}>
        <div className={cn("prose-body", data.drop_cap && "drop-cap")}>
          {body.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      </div>
    </section>
  );
}

function Scripture({ data }: { data: BlockData }) {
  return (
    <section className="relative my-16 overflow-hidden bg-midnight py-16 text-parchment sm:py-20">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          background:
            "radial-gradient(circle at 12% 20%, rgba(181,139,70,0.55), transparent 42%), radial-gradient(circle at 88% 80%, rgba(181,139,70,0.35), transparent 46%)",
        }}
      />
      <div className="container-narrow relative text-center">
        <svg width="34" height="26" viewBox="0 0 34 26" fill="none" className="mx-auto text-gold" aria-hidden="true">
          <path
            d="M14 2C7 5 3 10 3 17c0 4 2.6 7 6.4 7 3.3 0 5.8-2.3 5.8-5.5 0-3-2.1-5.2-5-5.2-.6 0-1.2.1-1.6.2C9.6 9.4 11.8 6 15.6 4L14 2Zm16 0c-7 3-11 8-11 15 0 4 2.6 7 6.4 7 3.3 0 5.8-2.3 5.8-5.5 0-3-2.1-5.2-5-5.2-.6 0-1.2.1-1.6.2C25.6 9.4 27.8 6 31.6 4L30 2Z"
            fill="currentColor"
          />
        </svg>
        <p className="scripture-text mt-7 text-[1.45rem] leading-[1.7] text-parchment/90 sm:text-[1.7rem]">
          {data.text}
        </p>
        <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold">
          {data.reference}
          {data.translation ? <span className="ml-2 text-parchment/35">{data.translation}</span> : null}
        </p>
        {data.note ? (
          <p className="mx-auto mt-5 max-w-xl text-sm italic text-parchment/50">{data.note}</p>
        ) : null}
      </div>
    </section>
  );
}

function ImageBlock({ data }: { data: BlockData }) {
  return (
    <section className={data.size === "inset" ? "container-page py-12" : "w-full py-10"}>
      <figure className={data.size === "inset" ? "mx-auto max-w-4xl" : ""}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetUrl(data.url)}
          alt={data.alt || ""}
          className="h-auto w-full object-cover"
          loading="lazy"
        />
        {data.caption ? (
          <figcaption className="mt-4 text-center text-[13px] italic text-ink/50">{data.caption}</figcaption>
        ) : null}
      </figure>
    </section>
  );
}

function ImageText({ data }: { data: BlockData }) {
  return (
    <section className="py-16 sm:py-20">
      <div className="container-page grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div className={cn("relative", data.image_side === "right" && "md:order-2")}>
          <div className="absolute -left-3 -top-3 hidden h-24 w-24 border-l border-t border-gold/50 md:block" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={assetUrl(data.url)}
            alt={data.alt || ""}
            className="relative h-auto w-full object-cover shadow-soft"
            loading="lazy"
          />
        </div>
        <div>
          {data.eyebrow ? <p className="eyebrow">{data.eyebrow}</p> : null}
          {data.heading ? (
            <h2 className="display mt-3 text-3xl leading-tight text-midnight sm:text-[2.6rem]">{data.heading}</h2>
          ) : null}
          <div className="prose-body mt-6">
            {paragraphs(data.body).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
          {data.button_label ? (
            <div className="mt-8">
              <Action href={data.button_href || "#"} variant="quiet">
                {data.button_label}
              </Action>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Cards({ data }: { data: BlockData }) {
  const items: Array<{ title?: string; body?: string; href?: string }> = Array.isArray(data.items)
    ? data.items
    : [];
  const columns =
    items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : "sm:grid-cols-2";

  return (
    <section className="py-16 sm:py-20">
      <div className="container-page">
        {data.eyebrow || data.heading ? (
          <div className="mb-10 max-w-2xl">
            {data.eyebrow ? <p className="eyebrow">{data.eyebrow}</p> : null}
            {data.heading ? (
              <h2 className="display mt-3 text-3xl text-midnight sm:text-[2.4rem]">{data.heading}</h2>
            ) : null}
          </div>
        ) : null}
        <div className={cn("grid gap-x-10 gap-y-10 sm:grid-cols-2", columns)}>
          {items.map((item, index) => (
            <div key={index} className="border-t border-gold/45 pt-6">
              <h3 className="display text-[1.35rem] leading-snug text-midnight">{item.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/65">{item.body}</p>
              {item.href ? (
                <Link
                  href={safeHref(item.href)}
                  className="mt-4 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold transition hover:text-midnight"
                >
                  Learn more <span aria-hidden="true">→</span>
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Quote({ data }: { data: BlockData }) {
  return (
    <section className="bg-gold-soft/25 py-16 sm:py-20">
      <div className="container-narrow text-center">
        <Ornament />
        <blockquote className="scripture-text mt-7 text-[1.5rem] italic leading-[1.65] text-midnight sm:text-[1.8rem]">
          “{data.text}”
        </blockquote>
        {data.attribution ? (
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
            {data.attribution}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function CallToAction({ data }: { data: BlockData }) {
  return (
    <section className="py-16 sm:py-20">
      <div className="container-page">
        <div className="relative overflow-hidden bg-midnight px-6 py-16 text-center sm:px-12 sm:py-20">
          {data.image ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetUrl(data.image)}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-40"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-midnight via-midnight/85 to-midnight/60" />
            </>
          ) : null}
          <div className="relative mx-auto max-w-2xl">
            <Ornament />
            <h2 className="display mt-6 text-4xl text-parchment sm:text-[3rem]">{data.heading}</h2>
            {data.body ? (
              <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-parchment/70">{data.body}</p>
            ) : null}
            {data.button_label ? (
              <div className="mt-8">
                <Action href={data.button_href || "#"}>{data.button_label}</Action>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function Gallery({ data }: { data: BlockData }) {
  const items: Array<{ url?: string; alt?: string; caption?: string }> = Array.isArray(data.items)
    ? data.items
    : [];
  return (
    <section className="py-16">
      <div className="container-page">
        {data.heading ? (
          <h2 className="display mb-8 text-3xl text-midnight">{data.heading}</h2>
        ) : null}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => (
            <figure key={index}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetUrl(item.url)}
                alt={item.alt || ""}
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
              {item.caption ? (
                <figcaption className="mt-2 text-[13px] italic text-ink/50">{item.caption}</figcaption>
              ) : null}
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq({ data }: { data: BlockData }) {
  const items: Array<{ q?: string; a?: string }> = Array.isArray(data.items) ? data.items : [];
  return (
    <section className="py-16">
      <div className="container-narrow">
        {data.heading ? <h2 className="display mb-8 text-3xl text-midnight">{data.heading}</h2> : null}
        <div className="divide-y divide-ink/10 border-y border-ink/10">
          {items.map((item, index) => (
            <details key={index} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[15px] font-medium text-midnight">
                {item.q}
                <span className="text-gold transition group-open:rotate-45" aria-hidden="true">
                  +
                </span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-ink/65">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function BlockRenderer({ block }: { block: Block }) {
  const data = block.data || {};
  switch (block.type) {
    case "heading":
      return <Heading data={data} />;
    case "rich_text":
      return <RichText data={data} />;
    case "scripture":
      return <Scripture data={data} />;
    case "image":
      return <ImageBlock data={data} />;
    case "image_text":
      return <ImageText data={data} />;
    case "cards":
      return <Cards data={data} />;
    case "quote":
      return <Quote data={data} />;
    case "cta":
      return <CallToAction data={data} />;
    case "gallery":
      return <Gallery data={data} />;
    case "faq":
      return <Faq data={data} />;
    case "divider":
      return (
        <div className="container-page py-10">
          <Ornament />
        </div>
      );
    default:
      return null;
  }
}
