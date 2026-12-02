import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHero from "@/components/PageHero";
import { safeHref } from "@/lib/safeUrl";
import { getCourse } from "@/lib/teachings";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const payload = await getCourse(slug);
  return payload
    ? { title: payload.course.title, description: payload.course.summary }
    : { title: "Course" };
}

export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const payload = await getCourse(slug);
  if (!payload) notFound();

  const { course } = payload;

  return (
    <>
      <PageHero kicker={`Community course · ${course.level}`} title={course.title} subtitle={course.summary} />

      <section className="container-page py-12 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">
              Lessons
            </h2>
            <ol className="mt-4 space-y-3">
              {course.lessons.map((lesson, index) => (
                <li key={lesson.id} className="border border-ink/10 bg-white p-5">
                  <div className="flex items-start gap-4">
                    <span className="font-display text-2xl leading-none text-gold/70">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-xl text-midnight">{lesson.title}</h3>
                      {lesson.description ? (
                        <p className="mt-1 text-sm leading-relaxed text-ink/60">{lesson.description}</p>
                      ) : null}
                      {lesson.url ? (
                        <a
                          href={safeHref(lesson.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex border border-gold bg-gold px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#151a2b] transition hover:bg-[#c69c55]"
                        >
                          Watch the lesson
                        </a>
                      ) : (
                        <p className="mt-2 text-[10.5px] uppercase tracking-[0.14em] text-ink/35">
                          Video coming soon
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
              {!course.lessons.length ? (
                <li className="border border-ink/10 bg-white px-5 py-10 text-center text-sm text-ink/45">
                  The first lesson is being prepared.
                </li>
              ) : null}
            </ol>
          </div>

          <aside className="space-y-4">
            {course.body ? (
              <div className="border border-ink/10 bg-white p-6">
                <h2 className="font-display text-xl text-midnight">About the course</h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink/65">
                  {course.body}
                </p>
              </div>
            ) : null}
            <div className="border border-gold/30 bg-gold/[0.08] p-6">
              <h2 className="font-display text-lg text-midnight">Curated by the ministry</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink/65">
                Only site administrators can add courses, lessons or video links. This keeps the course
                material checked before it reaches the community.
              </p>
            </div>
            <Link href="/courses" className="btn-quiet w-full px-5 py-3 text-[10.5px]">
              All courses
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}
