import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { safeHref } from "@/lib/safeUrl";
import { getTeaching } from "@/lib/teachings";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const payload = await getTeaching(slug);
  if (!payload) return { title: "Teaching" };
  return {
    title: payload.video.title,
    description: payload.video.summary || payload.video.description,
  };
}

function ArticleBody({ body }: { body: string }) {
  const blocks = body.split(/\n{2,}/).filter((block) => block.trim());
  return (
    <div className="space-y-5">
      {blocks.map((block, index) => {
        const text = block.trim();
        if (text.startsWith("## ")) {
          return (
            <h2 key={index} className="pt-2 font-display text-2xl font-semibold text-midnight">
              {text.slice(3)}
            </h2>
          );
        }
        if (text.startsWith("# ")) {
          return (
            <h2 key={index} className="pt-2 font-display text-2xl font-semibold text-midnight">
              {text.slice(2)}
            </h2>
          );
        }
        if (text.startsWith("- ")) {
          return (
            <ul key={index} className="list-disc space-y-1.5 pl-5 text-[17px] leading-[1.85] text-ink/75">
              {text
                .split("\n")
                .filter((line) => line.trim().startsWith("- "))
                .map((line, item) => (
                  <li key={item}>{line.replace(/^-\s*/, "")}</li>
                ))}
            </ul>
          );
        }
        return (
          <p key={index} className="whitespace-pre-line text-[17px] leading-[1.85] text-ink/75">
            {text}
          </p>
        );
      })}
    </div>
  );
}

export default async function TeachingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const payload = await getTeaching(slug);
  if (!payload) notFound();

  const { video, more } = payload;

  return (
    <article className="container-narrow py-10 sm:py-16">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/library"
          className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-ink/45 transition hover:text-midnight"
        >
          Video library
        </Link>
        <span className="inline-flex border border-gold/40 bg-gold/10 px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-midnight">
          {video.category}
        </span>
      </div>

      <div className="mt-6 flex items-center gap-3 border-y border-ink/10 py-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/40 bg-midnight font-display text-sm font-semibold text-gold-soft">
          BY
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-midnight">
            {video.speaker || "Beyt Yisrael Ministries"}
          </p>
          <p className="text-[10.5px] uppercase tracking-[0.14em] text-ink/40">
            Teaching ·{" "}
            {new Date(video.created_at).toLocaleDateString("en", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
      </div>

      <h1 className="display mt-6 text-3xl leading-tight text-midnight sm:text-[2.75rem]">
        {video.title}
      </h1>

      {video.summary ? (
        <p className="mt-5 border-l-2 border-gold pl-5 font-scripture text-xl leading-relaxed text-ink/70">
          {video.summary}
        </p>
      ) : null}

      {video.url ? (
        <a
          href={safeHref(video.url)}
          target="_blank"
          rel="noreferrer"
          className="btn-gold mt-7 px-6 py-3.5 text-[10.5px]"
        >
          Watch the teaching
        </a>
      ) : (
        <p className="mt-6 border border-ink/10 bg-white px-5 py-4 text-sm text-ink/55">
          The video link is being added. The written notes are below.
        </p>
      )}

      {video.description && !video.body ? (
        <div className="mt-8">
          <ArticleBody body={video.description} />
        </div>
      ) : null}

      {video.body ? (
        <div className="mt-8">
          <ArticleBody body={video.body} />
        </div>
      ) : null}

      {!video.body && !video.description ? (
        <p className="mt-8 text-sm text-ink/45">The notes for this teaching are being prepared.</p>
      ) : null}

      {more.length ? (
        <section className="mt-12 border-t border-ink/10 pt-8">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
            More teachings
          </h2>
          <div className="mt-4 grid gap-3">
            {more.map((item) => (
              <Link
                key={item.id}
                href={`/library/teachings/${item.slug}`}
                className="border border-ink/10 bg-white px-5 py-4 transition hover:border-gold"
              >
                <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-ink/35">
                  {item.category}
                </p>
                <p className="mt-1 font-display text-lg text-midnight">{item.title}</p>
                {item.summary ? (
                  <p className="mt-1 line-clamp-2 text-sm text-ink/55">{item.summary}</p>
                ) : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}
