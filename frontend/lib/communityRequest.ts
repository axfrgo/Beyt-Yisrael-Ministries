export async function communityRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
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
    throw new Error(message);
  }

  return (await response.json()) as T;
}
