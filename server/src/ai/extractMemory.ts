import { extractMemoryGraph, ExtractionError } from "./extractMemoryGraph.js";
import { fakeExtractMemory } from "./fakeExtract.js";
import type { ExtractionResult, ExtractMemoryInput } from "./types.js";

export { ExtractionError };

/**
 * Choose extractor: Gemini by default when a key is present.
 * Set EXTRACTOR=fake to force the deterministic Phase 3 extractor.
 */
export async function extractMemory(
  input: ExtractMemoryInput,
): Promise<ExtractionResult> {
  const mode = (process.env.EXTRACTOR ?? "gemini").trim().toLowerCase();

  if (mode === "fake") {
    return fakeExtractMemory(input);
  }

  return extractMemoryGraph(input);
}
