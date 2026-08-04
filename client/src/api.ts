import type { GraphPayload, IngestResponse } from "./types";

export async function fetchGraph(): Promise<GraphPayload> {
  const res = await fetch("/api/graph");
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Failed to load graph (${res.status})`);
  }
  return res.json() as Promise<GraphPayload>;
}

export async function resetGraph(): Promise<GraphPayload> {
  const res = await fetch("/api/graph", { method: "DELETE" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Failed to reset graph (${res.status})`);
  }
  return res.json() as Promise<GraphPayload>;
}

export async function createMemory(input: {
  text?: string;
  image?: File | null;
}): Promise<IngestResponse> {
  const form = new FormData();
  if (input.text?.trim()) {
    form.append("text", input.text.trim());
  }
  if (input.image) {
    form.append("image", input.image);
  }

  const res = await fetch("/api/memories", {
    method: "POST",
    body: form,
  });
  const body = (await res.json().catch(() => null)) as
    | (IngestResponse & { error?: string })
    | { error?: string }
    | null;
  if (!res.ok) {
    throw new Error(
      body && "error" in body && body.error
        ? body.error
        : `Failed to add memory (${res.status})`,
    );
  }
  return body as IngestResponse;
}

/** Public URL for a stored upload filename. */
export function memoryImageUrl(imagePath: string | null | undefined): string | null {
  if (!imagePath) return null;
  const filename = imagePath.replace(/^.*[/\\]/, "");
  return `/uploads/${filename}`;
}
