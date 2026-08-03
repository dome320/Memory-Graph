import { useState, type FormEvent } from "react";

type Props = {
  disabled?: boolean;
  onSubmit: (input: { text?: string; image?: File | null }) => Promise<void>;
};

const SAMPLE_MEMORIES = [
  {
    label: "Sample 1",
    text: "Spent Saturday morning at Cranbrook with my mom. She brought her old film camera and we walked the gardens for hours. She kept talking about how she used to come here as a kid in Detroit.",
  },
  {
    label: "Sample 2",
    text: "Mom finally taught me how to load film into that Pentax. We are planning to drive up to Lake Michigan next month to actually use it.",
  },
  {
    label: "Sample 3",
    text: "My friend Daniel came over and we played chess. He is the one who got me into photography in the first place, back in freshman year.",
  },
] as const;

export function AddMemoryForm({ disabled, onSubmit }: Props) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && !image) {
      setError("Add text, a photo, or both.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({ text: trimmed || undefined, image });
      setText("");
      setImage(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add memory.");
    } finally {
      setSubmitting(false);
    }
  }

  const busy = disabled || submitting;

  return (
    <form className="memory-form" onSubmit={handleSubmit}>
      <label htmlFor="memory-text">Add a memory</label>
      <textarea
        id="memory-text"
        rows={5}
        value={text}
        disabled={busy}
        placeholder="Paste a memory (optional if you attach a photo)…"
        onChange={(e) => setText(e.target.value)}
      />

      <label htmlFor="memory-image" className="file-label">
        Photo (optional)
      </label>
      <input
        id="memory-image"
        key={image ? image.name + image.size : "no-image"}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        disabled={busy}
        onChange={(e) => setImage(e.target.files?.[0] ?? null)}
      />
      {image && (
        <p className="file-chosen">
          {image.name}{" "}
          <button
            type="button"
            className="linkish"
            disabled={busy}
            onClick={() => setImage(null)}
          >
            Remove
          </button>
        </p>
      )}

      <div className="memory-form-actions">
        <button type="submit" disabled={busy}>
          {submitting ? "Adding…" : "Add to graph"}
        </button>
      </div>
      <div className="sample-row">
        {SAMPLE_MEMORIES.map((sample) => (
          <button
            key={sample.label}
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => setText(sample.text)}
          >
            {sample.label}
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
