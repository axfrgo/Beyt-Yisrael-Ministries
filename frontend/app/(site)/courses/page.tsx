import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/PageHero";
import { getCourses } from "@/lib/teachings";

export const metadata: Metadata = {
  title: "Community courses",
  description:
    "Courses prepared by the ministry, with lesson videos and notes, starting with Crisis Preparation.",
};

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const courses = await getCourses();

  return (
    <>
      <PageHero
        kicker="Community courses"
        title="Prepared lessons, kept in order"
        subtitle="Each course is built by the ministry and opened to the whole community. Lessons are video and notes, and only the ministry adds them."
      />

      <section className="container-page py-12 sm:py-16">
        {!courses.length ? (
          <p className="border border-ink/10 bg-white px-6 py-12 text-center text-sm text-ink/55">
            The first course is being prepared.
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {courses.map((course) => (
              <article key={course.id} className="flex flex-col border border-ink/10 bg-white p-7 shadow-card">
                <p className="eyebrow">{course.level}</p>
                <h2 className="mt-3 font-display text-2xl font-semibold text-midnight">
                  {course.title}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink/65">{course.summary}</p>
                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/40">
                  <span>{course.lesson_count} lessons</span>
                  <span>{course.video_count} videos ready</span>
                </div>
                <Link href={`/courses/${course.slug}`} className="btn-dark mt-auto px-5 py-3 text-[10.5px]">
                  Open the course
                </Link>
              </article>
            ))}
          </div>
        )}

        <p className="mt-8 max-w-2xl text-xs leading-relaxed text-ink/45">
          Courses are curated by the ministry. Members can read every lesson; only administrators can add a
          course, a lesson or a video link.
        </p>
      </section>
    </>
  );
}
