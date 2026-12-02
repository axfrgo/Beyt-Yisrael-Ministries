import { API_BASE } from "./config";
import type { CommunityCourse, CourseLesson, LibraryVideo, Teaching } from "./community";

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function getTeaching(
  slug: string,
): Promise<{ video: Teaching; more: LibraryVideo[] } | null> {
  return getJson(`/api/community/videos/${encodeURIComponent(slug)}`);
}

export async function getCourses(): Promise<CommunityCourse[]> {
  const data = await getJson<{ courses: CommunityCourse[] }>("/api/courses");
  return data?.courses ?? [];
}

export async function getCourse(
  slug: string,
): Promise<{ course: CommunityCourse & { lessons: CourseLesson[] } } | null> {
  return getJson(`/api/courses/${encodeURIComponent(slug)}`);
}
