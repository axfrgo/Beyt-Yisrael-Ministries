export type CommunityMember = {
  id: number;
  name: string;
  username: string;
  bio: string;
  avatar: string;
  email_verified: boolean;
  joined: string;
};

export type CommunityAuthor = {
  name: string;
  username: string;
  avatar: string;
};

export type CommunityComment = {
  id: number;
  body: string;
  created_at: string;
  created_label: string;
  author: CommunityAuthor;
};

export type CommunityPost = {
  id: number;
  body: string;
  image: string;
  created_at: string;
  created_label: string;
  author: CommunityAuthor;
  likes: number;
  comments_count: number;
  reposts: number;
  liked_by_me: boolean;
  reposted_by_me: boolean;
  last_reposter: { name: string; username: string } | null;
  mine: boolean;
  comments: CommunityComment[];
};

export type CommunityProfile = {
  member: CommunityMember;
  followers: number;
  following: number;
  followed_by_me: boolean;
  is_me: boolean;
  posts: CommunityPost[];
};

export type DirectoryMember = CommunityMember & {
  followers: number;
  posts: number;
  followed_by_me: boolean;
  is_me: boolean;
};

export type LibraryVideo = {
  id: number;
  title: string;
  slug: string;
  description: string;
  summary: string;
  url: string;
  speaker: string;
  category: string;
  created_at: string;
};

export type Teaching = LibraryVideo & { body: string };

export type CourseLesson = {
  id: number;
  title: string;
  description: string;
  url: string;
  position: number;
};

export type CommunityCourse = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  body: string;
  level: string;
  position: number;
  lesson_count: number;
  video_count: number;
};

export class CommunityError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/community${path}`, {
    ...options,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      /* keep the default message */
    }
    throw new CommunityError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function whenLabel(value: string): string {
  if (!value) return "";
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) return value;
  const date = moment.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
  const time = moment.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  return `${date} at ${time}`;
}

export const communityApi = {
  me() {
    return request<{ member: CommunityMember; followers: number; following: number }>("/me");
  },
  register(payload: { name: string; email: string; username: string; password: string }) {
    return request<{
      member: CommunityMember;
      verification_required: boolean;
      verification_sent: boolean;
    }>("/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  verifyEmail(token: string) {
    return request<{ member: CommunityMember; verified: boolean }>("/email/verify", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
  resendVerification() {
    return request<{ sent: boolean; already_verified: boolean }>("/email/resend", {
      method: "POST",
    });
  },
  paymentStatus() {
    return request<{ stripe: boolean; paypal: boolean }>("/payments/status");
  },
  login(payload: { identifier: string; password: string }) {
    return request<{ member: CommunityMember }>("/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return request<{ ok: boolean }>("/logout", { method: "POST" });
  },
  updateMe(payload: { name?: string; bio?: string; avatar?: string }) {
    return request<{ member: CommunityMember }>("/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  members() {
    return request<{ members: DirectoryMember[] }>("/members");
  },
  profile(username: string) {
    return request<CommunityProfile>(`/members/${encodeURIComponent(username)}`);
  },
  follow(username: string) {
    return request<{ following: boolean; followers: number }>(
      `/members/${encodeURIComponent(username)}/follow`,
      { method: "POST" },
    );
  },
  posts(feed: "all" | "following" = "all") {
    return request<{ feed: string; posts: CommunityPost[] }>(`/posts?feed=${feed}`);
  },
  createPost(payload: { body: string; image: string }) {
    return request<CommunityPost>("/posts", { method: "POST", body: JSON.stringify(payload) });
  },
  removePost(postId: number) {
    return request<{ ok: boolean }>(`/posts/${postId}`, { method: "DELETE" });
  },
  like(postId: number) {
    return request<{ liked: boolean; likes: number }>(`/posts/${postId}/like`, {
      method: "POST",
    });
  },
  repost(postId: number) {
    return request<{ reposted: boolean; reposts: number }>(`/posts/${postId}/repost`, {
      method: "POST",
    });
  },
  comment(postId: number, body: string) {
    return request<{ comment: CommunityComment; comments_count: number }>(
      `/posts/${postId}/comments`,
      { method: "POST", body: JSON.stringify({ body }) },
    );
  },
  videos() {
    return request<{ videos: LibraryVideo[]; categories: string[] }>("/videos");
  },
  teaching(slug: string) {
    return request<{ video: Teaching; more: LibraryVideo[] }>(
      `/videos/${encodeURIComponent(slug)}`,
    );
  },
  courses() {
    return request<{ courses: CommunityCourse[] }>("/courses");
  },
  course(slug: string) {
    return request<{ course: CommunityCourse & { lessons: CourseLesson[] } }>(
      `/courses/${encodeURIComponent(slug)}`,
    );
  },
};
