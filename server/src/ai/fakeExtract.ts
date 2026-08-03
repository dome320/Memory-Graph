import type { ExtractionResult, ExtractMemoryInput } from "./types.js";
import { namesEquivalent } from "../resolve/entityResolution.js";

/**
 * Deterministic stand-in for Gemini. Returns structured extraction shaped like
 * the real AI contract. Covers sample memories 1 and 2 for offline testing.
 */
export async function fakeExtractMemory(
  input: ExtractMemoryInput,
): Promise<ExtractionResult> {
  const text = (input.text ?? "").trim();

  if (text.includes("Cranbrook") && text.toLowerCase().includes("mom")) {
    return sampleMemory1(input);
  }

  if (
    text.toLowerCase().includes("pentax") &&
    text.toLowerCase().includes("lake michigan")
  ) {
    return sampleMemory2(input);
  }

  if (
    text.toLowerCase().includes("daniel") &&
    text.toLowerCase().includes("chess")
  ) {
    return sampleMemory3(input);
  }

  if (!text && input.imagePath) {
    return {
      entities: [
        {
          temp_id: "e1",
          existing_entity_id: null,
          kind: "topic",
          name: "Photo memory",
          aliases_mentioned: [],
        },
      ],
      relationships: [],
    };
  }

  return genericFromText(text);
}

function sampleMemory1(input: ExtractMemoryInput): ExtractionResult {
  return {
    entities: [
      {
        temp_id: "e1",
        existing_entity_id:
          findInCatalog(input, "person", ["Mom", "my mom", "She"])?.id ?? null,
        kind: "person",
        name: "Mom",
        aliases_mentioned: ["my mom", "She"],
      },
      {
        temp_id: "e2",
        existing_entity_id:
          findInCatalog(input, "place", ["Cranbrook"])?.id ?? null,
        kind: "place",
        name: "Cranbrook",
        aliases_mentioned: [],
      },
      {
        temp_id: "e3",
        existing_entity_id:
          findInCatalog(input, "object", [
            "film camera",
            "old film camera",
            "her old film camera",
            "Pentax",
          ])?.id ?? null,
        kind: "object",
        name: "film camera",
        aliases_mentioned: ["old film camera", "her old film camera"],
      },
      {
        temp_id: "e4",
        existing_entity_id:
          findInCatalog(input, "place", ["Detroit"])?.id ?? null,
        kind: "place",
        name: "Detroit",
        aliases_mentioned: [],
      },
    ],
    relationships: [
      {
        subject_temp_id: "e1",
        predicate: "visited",
        object_temp_id: "e2",
        confidence: 0.95,
      },
      {
        subject_temp_id: "e1",
        predicate: "brought",
        object_temp_id: "e3",
        confidence: 0.9,
      },
      {
        subject_temp_id: "e1",
        predicate: "grew_up_near",
        object_temp_id: "e4",
        confidence: 0.7,
      },
    ],
  };
}

/** Intentionally omits existing_entity_id so code-layer resolution must merge. */
function sampleMemory2(input: ExtractMemoryInput): ExtractionResult {
  return {
    entities: [
      {
        temp_id: "e1",
        existing_entity_id: null,
        kind: "person",
        name: "Mom",
        aliases_mentioned: ["Mom"],
      },
      {
        temp_id: "e2",
        existing_entity_id: null,
        kind: "object",
        name: "Pentax",
        aliases_mentioned: ["that Pentax"],
      },
      {
        temp_id: "e3",
        existing_entity_id:
          findInCatalog(input, "place", ["Lake Michigan"])?.id ?? null,
        kind: "place",
        name: "Lake Michigan",
        aliases_mentioned: [],
      },
    ],
    relationships: [
      {
        subject_temp_id: "e1",
        predicate: "taught_loading_film",
        object_temp_id: "e2",
        confidence: 0.9,
      },
      {
        subject_temp_id: "e1",
        predicate: "plans_to_visit",
        object_temp_id: "e3",
        confidence: 0.8,
      },
    ],
  };
}

function sampleMemory3(input: ExtractMemoryInput): ExtractionResult {
  return {
    entities: [
      {
        temp_id: "e1",
        existing_entity_id:
          findInCatalog(input, "person", ["Daniel"])?.id ?? null,
        kind: "person",
        name: "Daniel",
        aliases_mentioned: ["my friend Daniel", "He"],
      },
      {
        temp_id: "e2",
        existing_entity_id:
          findInCatalog(input, "topic", ["chess"])?.id ?? null,
        kind: "topic",
        name: "chess",
        aliases_mentioned: [],
      },
      {
        temp_id: "e3",
        existing_entity_id:
          findInCatalog(input, "topic", ["photography"])?.id ?? null,
        kind: "topic",
        name: "photography",
        aliases_mentioned: [],
      },
    ],
    relationships: [
      {
        subject_temp_id: "e1",
        predicate: "played",
        object_temp_id: "e2",
        confidence: 0.95,
      },
      {
        subject_temp_id: "e1",
        predicate: "introduced",
        object_temp_id: "e3",
        confidence: 0.85,
      },
    ],
  };
}

function genericFromText(text: string): ExtractionResult {
  const label = text.slice(0, 40).trim() || "Untitled memory";
  return {
    entities: [
      {
        temp_id: "e1",
        existing_entity_id: null,
        kind: "topic",
        name: label,
        aliases_mentioned: [],
      },
    ],
    relationships: [],
  };
}

function findInCatalog(
  input: ExtractMemoryInput,
  kind: string,
  names: string[],
) {
  return input.catalog.find((entry) => {
    if (entry.kind !== kind) return false;
    const candidates = [entry.canonical_name, ...entry.aliases];
    return names.some((name) =>
      candidates.some((candidate) => namesEquivalent(name, candidate)),
    );
  });
}
