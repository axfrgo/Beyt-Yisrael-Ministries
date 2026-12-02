"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Field, Input, Notice, PageHeader, Select, Spinner, Textarea, Toggle } from "@/components/admin/ui";
import { adminFetch } from "@/lib/adminApi";
import type { AdminCourse, AdminCourseLesson } from "@/lib/types";

type CourseDraft = {
  title: string;
  level: string;
  summary: string;
  body: string;
  published: boolean;
};

const BLANK: CourseDraft = {
  title: "",
  level: "Foundation",
  summary: "",
  body: "",
  published: true,
};

const LEVELS = ["Foundation", "Growing", "Advanced"];

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<AdminCourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<CourseDraft>(BLANK);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    adminFetch<AdminCourse[]>("/courses")
      .then(setCourses)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the courses."));
  }, []);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) return;
    setAdding(true);
    setError(null);
    try {
      const created = await adminFetch<AdminCourse>("/courses", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      setCourses((current) => [...(current || []), created]);
      setDraft(BLANK);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create that course.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Community courses"
        description="Courses are public, but only administrators can create them or add lesson videos. The first course, Crisis Preparation, is ready for its links."
        actions={
          <Link href="/courses" target="_blank" className="admin-btn-quiet">
            View the courses
          </Link>
        }
      />

      {error ? (
        <div className="mb-5">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}

      <form onSubmit={add} className="admin-card mb-6 p-5">
        <h2 className="font-display text-lg font-semibold text-slate-900">New course</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Title">
            <Input
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              placeholder="e.g. Crisis Preparation"
            />
          </Field>
          <Field label="Level">
            <Select
              value={draft.level}
              onChange={(event) => setDraft({ ...draft, level: event.target.value })}
            >
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Summary" className="sm:col-span-2">
            <Textarea
              rows={2}
              maxLength={500}
              value={draft.summary}
              onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
              placeholder="One or two sentences for the course card."
            />
          </Field>
          <Field label="About the course" className="sm:col-span-2">
            <Textarea
              rows={3}
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              placeholder="What the course covers and who it is for."
            />
          </Field>
        </div>
        <div className="mt-4 flex items-center justify-between gap-4">
          <Toggle
            label="Published"
            checked={draft.published}
            onChange={(value) => setDraft({ ...draft, published: value })}
          />
          <button
            type="submit"
            disabled={adding || !draft.title.trim()}
            className="admin-btn-primary h-10"
          >
            {adding ? "Creating…" : "Create course"}
          </button>
        </div>
      </form>

      {!courses ? (
        <div className="py-10">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-5">
          {courses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onSaved={(updated) =>
                setCourses((current) =>
                  (current || []).map((row) => (row.id === updated.id ? updated : row)),
                )
              }
              onDeleted={(id) => setCourses((current) => (current || []).filter((row) => row.id !== id))}
            />
          ))}
          {courses.length === 0 ? (
            <div className="admin-card px-6 py-12 text-center text-sm text-slate-500">
              No courses yet. Create the first one above.
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

function CourseCard({
  course,
  onSaved,
  onDeleted,
}: {
  course: AdminCourse;
  onSaved: (course: AdminCourse) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState<CourseDraft>({
    title: course.title,
    level: course.level,
    summary: course.summary,
    body: course.body,
    published: Boolean(course.published),
  });
  const [lesson, setLesson] = useState({ title: "", description: "", url: "" });
  const [saving, setSaving] = useState(false);
  const [addingLesson, setAddingLesson] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<AdminCourse>(`/courses/${course.id}`, {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete this course and all of its lessons?")) return;
    try {
      await adminFetch(`/courses/${course.id}`, { method: "DELETE" });
      onDeleted(course.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  const addLesson = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!lesson.title.trim()) return;
    setAddingLesson(true);
    setError(null);
    try {
      const created = await adminFetch<AdminCourseLesson>(`/courses/${course.id}/lessons`, {
        method: "POST",
        body: JSON.stringify(lesson),
      });
      onSaved({ ...course, lessons: [...course.lessons, created] });
      setLesson({ title: "", description: "", url: "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the lesson.");
    } finally {
      setAddingLesson(false);
    }
  };

  const updateLesson = (updated: AdminCourseLesson) => {
    onSaved({
      ...course,
      lessons: course.lessons.map((row) => (row.id === updated.id ? updated : row)),
    });
  };

  const removeLesson = (id: number) => {
    onSaved({ ...course, lessons: course.lessons.filter((row) => row.id !== id) });
  };

  return (
    <div className="admin-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium text-slate-700">{course.title}</span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {course.level}
          </span>
          <span
            className={`text-[11px] font-semibold uppercase tracking-wider ${
              draft.published ? "text-emerald-600" : "text-slate-400"
            }`}
          >
            {draft.published ? "Published" : "Hidden"}
          </span>
          <span className="text-[11px] uppercase tracking-wider text-slate-400">
            {course.lessons.length} lessons
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link href={`/courses/${course.slug}`} target="_blank" className="flex min-h-10 items-center text-xs text-slate-500 hover:underline">
            View
          </Link>
          <button type="button" onClick={remove} className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline">
            Delete
          </button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Title">
          <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        </Field>
        <Field label="Level">
          <Select
            value={draft.level}
            onChange={(event) => setDraft({ ...draft, level: event.target.value })}
          >
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Summary" className="sm:col-span-2">
          <Textarea
            rows={2}
            value={draft.summary}
            onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
          />
        </Field>
        <Field label="About the course" className="sm:col-span-2">
          <Textarea
            rows={3}
            value={draft.body}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
          />
        </Field>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <Toggle
          label="Published"
          checked={draft.published}
          onChange={(value) => setDraft({ ...draft, published: value })}
        />
        <button type="button" onClick={save} disabled={saving} className="admin-btn-primary">
          {saving ? "Saving…" : "Save course"}
        </button>
      </div>

      <div className="mt-5 border-t border-slate-200 pt-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Lessons</h3>
        <div className="mt-3 space-y-3">
          {course.lessons.map((row, index) => (
            <LessonRow
              key={row.id}
              lesson={row}
              index={index + 1}
              onSaved={updateLesson}
              onDeleted={removeLesson}
            />
          ))}
          {!course.lessons.length ? (
            <p className="text-xs text-slate-400">No lessons yet. Add the first one below.</p>
          ) : null}
        </div>

        <form onSubmit={addLesson} className="mt-4 border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Add a lesson</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Input
              value={lesson.title}
              onChange={(event) => setLesson({ ...lesson, title: event.target.value })}
              placeholder="Lesson title"
            />
            <Input
              value={lesson.url}
              onChange={(event) => setLesson({ ...lesson, url: event.target.value })}
              placeholder="Video link (optional for now)"
            />
            <Input
              value={lesson.description}
              onChange={(event) => setLesson({ ...lesson, description: event.target.value })}
              placeholder="One line about the lesson"
              className="sm:col-span-2"
            />
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="submit"
              disabled={addingLesson || !lesson.title.trim()}
              className="admin-btn-gold"
            >
              {addingLesson ? "Adding…" : "Add lesson"}
            </button>
          </div>
        </form>
      </div>

      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
    </div>
  );
}

function LessonRow({
  lesson,
  index,
  onSaved,
  onDeleted,
}: {
  lesson: AdminCourseLesson;
  index: number;
  onSaved: (lesson: AdminCourseLesson) => void;
  onDeleted: (id: number) => void;
}) {
  const [draft, setDraft] = useState({
    title: lesson.title,
    description: lesson.description,
    url: lesson.url,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await adminFetch<AdminCourseLesson>(`/lessons/${lesson.id}`, {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Remove this lesson?")) return;
    try {
      await adminFetch(`/lessons/${lesson.id}`, { method: "DELETE" });
      onDeleted(lesson.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  return (
    <div className="rounded-md border border-slate-200 bg-white p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Lesson {index}
        </span>
        <button type="button" onClick={remove} className="flex min-h-10 items-center px-1 text-xs text-red-500 hover:underline">
          Remove
        </button>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
        <Input
          value={draft.url}
          onChange={(event) => setDraft({ ...draft, url: event.target.value })}
          placeholder="Video link"
        />
        <Input
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          placeholder="Description"
          className="sm:col-span-2"
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        {error ? <span className="text-xs text-red-600">{error}</span> : <span />}
        <button type="button" onClick={save} disabled={saving} className="admin-btn-quiet">
          {saving ? "Saving…" : "Save lesson"}
        </button>
      </div>
    </div>
  );
}
