"use client";

import type { AdminUser } from "./types";

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function adminFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(`/api/admin${path}`, {
    ...options,
    credentials: "include",
    headers: isFormData
      ? options.headers
      : { "Content-Type": "application/json", ...(options.headers || {}) },
  });

  if (response.status === 401) {
    if (typeof window !== "undefined" && window.location.pathname !== "/admin/login") {
      window.location.href = "/admin/login";
    }
    throw new AdminApiError("Your session has ended. Please sign in again.", 401);
  }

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
    throw new AdminApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function login(email: string, password: string) {
  return adminFetch<{ user: AdminUser }>("/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout() {
  return adminFetch<{ ok: boolean }>("/logout", { method: "POST" });
}

export function getMe() {
  return adminFetch<{ user: AdminUser }>("/me");
}

export async function uploadMedia(file: File, alt: string) {
  const form = new FormData();
  form.append("file", file);
  form.append("alt", alt);
  return adminFetch<import("./types").Media>("/media", { method: "POST", body: form });
}
