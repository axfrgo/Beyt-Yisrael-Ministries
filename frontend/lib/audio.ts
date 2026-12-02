import { communityRequest } from "./communityRequest";

export type AudioKind = "music" | "podcast" | "audiobook" | "teaching";

export const AUDIO_KIND_LABELS: Record<AudioKind, string> = {
  music: "Music",
  podcast: "Podcast",
  audiobook: "Audio book",
  teaching: "Teaching",
};

export type AudioItem = {
  id: number;
  title: string;
  description: string;
  kind: AudioKind;
  category: string;
  audio_url: string;
  cover_url: string;
  status: string;
  plays: number;
  transcript: string;
  created_at: string;
  created_label: string;
  creator: { display_name: string; username: string };
};

export type AudioCreator = {
  display_name: string;
  username: string;
  bio: string;
};

export type AudioCreatorProfile = {
  id: number;
  display_name: string;
  bio: string;
  approved: boolean;
  username: string;
  items: AudioItem[];
};

export type AudioDraft = {
  title: string;
  description: string;
  kind: AudioKind;
  category: string;
  audio_url: string;
  cover_url: string;
  transcript: string;
};

export const audioApi = {
  library(kind: string = "all") {
    return communityRequest<{ items: AudioItem[]; creators: AudioCreator[]; kinds: AudioKind[] }>(
      `/audio?kind=${encodeURIComponent(kind)}`,
    );
  },
  creator(username: string) {
    return communityRequest<{ creator: AudioCreator | null; items: AudioItem[] }>(
      `/audio/creators/${encodeURIComponent(username)}`,
    );
  },
  me() {
    return communityRequest<{ creator: AudioCreatorProfile | null }>("/audio/me");
  },
  saveCreator(payload: { display_name: string; bio: string }) {
    return communityRequest<{ creator: AudioCreatorProfile }>("/audio/creator", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  create(payload: AudioDraft) {
    return communityRequest<{ item: AudioItem; creator: AudioCreatorProfile }>("/audio", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  update(id: number, payload: AudioDraft) {
    return communityRequest<{ item: AudioItem; creator: AudioCreatorProfile }>(`/audio/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  remove(id: number) {
    return communityRequest<{ ok: boolean }>(`/audio/${id}`, { method: "DELETE" });
  },
  upload(file: File, kind: "audio" | "cover", onProgress?: (percent: number) => void) {
    return new Promise<{ url: string; name: string }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/community/audio/upload");
      xhr.withCredentials = true;
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error("The upload finished but the reply could not be read."));
          }
          return;
        }
        let message = `Upload failed (${xhr.status})`;
        try {
          const data = JSON.parse(xhr.responseText);
          if (typeof data?.detail === "string") message = data.detail;
        } catch {
          /* keep the default message */
        }
        reject(new Error(message));
      };
      xhr.onerror = () => reject(new Error("Could not reach the server to upload that file."));
      const form = new FormData();
      form.append("kind", kind);
      form.append("file", file);
      xhr.send(form);
    });
  },
  transcribe(file: File) {
    return new Promise<{ text: string; language: string; duration: number; source: string }>(
      (resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/community/audio/transcribe");
        xhr.withCredentials = true;
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              reject(new Error("The transcription finished but the reply could not be read."));
            }
            return;
          }
          let message = `Transcription failed (${xhr.status})`;
          try {
            const data = JSON.parse(xhr.responseText);
            if (typeof data?.detail === "string") message = data.detail;
          } catch {
            /* keep the default message */
          }
          reject(new Error(message));
        };
        xhr.onerror = () => reject(new Error("Could not reach the server to transcribe that clip."));
        const form = new FormData();
        form.append("file", file);
        xhr.send(form);
      },
    );
  },
  play(id: number) {
    return communityRequest<{ plays: number }>(`/audio/${id}/play`, { method: "POST" });
  },
};
