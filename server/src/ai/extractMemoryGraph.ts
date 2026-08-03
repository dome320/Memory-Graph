import {
  GoogleGenerativeAI,
  SchemaType,
  type Part,
  type ResponseSchema,
} from "@google/generative-ai";
import { readFile } from "node:fs/promises";
import type {
  ExtractedEntity,
  ExtractedRelationship,
  ExtractionResult,
  ExtractMemoryInput,
} from "./types.js";
import type { EntityKind } from "../db/types.js";
import { mimeFromFilename, resolveUploadPath } from "../uploads.js";

const ENTITY_KINDS: EntityKind[] = ["person", "place", "object", "topic"];

const extractionSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    entities: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          temp_id: { type: SchemaType.STRING },
          existing_entity_id: {
            type: SchemaType.STRING,
            nullable: true,
            description:
              "UUID of an existing catalog entity to reuse, or null if new",
          },
          kind: {
            type: SchemaType.STRING,
            format: "enum",
            enum: ENTITY_KINDS,
          },
          name: { type: SchemaType.STRING },
          aliases_mentioned: {
            type: SchemaType.ARRAY,
            items: { type: SchemaType.STRING },
          },
        },
        required: [
          "temp_id",
          "existing_entity_id",
          "kind",
          "name",
          "aliases_mentioned",
        ],
      },
    },
    relationships: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          subject_temp_id: { type: SchemaType.STRING },
          predicate: { type: SchemaType.STRING },
          object_temp_id: { type: SchemaType.STRING },
          confidence: { type: SchemaType.NUMBER, nullable: true },
        },
        required: ["subject_temp_id", "predicate", "object_temp_id"],
      },
    },
  },
  required: ["entities", "relationships"],
};

export class ExtractionError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "ExtractionError";
  }
}

/**
 * Extract entities and relationships from a memory using Gemini Flash.
 * Supports text and/or an uploaded image (multimodal).
 */
export async function extractMemoryGraph(
  input: ExtractMemoryInput,
): Promise<ExtractionResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ExtractionError(
      "GEMINI_API_KEY is not set. Add it to server/.env.",
    );
  }

  const text = input.text?.trim() ?? "";
  if (!text && !input.imagePath) {
    throw new ExtractionError("Nothing to extract: provide text and/or an image.");
  }

  const modelName = process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: extractionSchema,
      temperature: 0.2,
    },
  });

  const catalogJson = JSON.stringify(
    input.catalog.map((e) => ({
      id: e.id,
      kind: e.kind,
      canonical_name: e.canonical_name,
      aliases: e.aliases,
    })),
    null,
    2,
  );

  const prompt = `You extract a knowledge graph from a personal memory.

Return ONLY JSON matching the schema.

Rules:
- Entities have kind: person | place | object | topic.
- Use short canonical names (e.g. "Mom", "Cranbrook", "Pentax").
- aliases_mentioned: other surface forms in THIS memory (e.g. "my mom", "She", "that Pentax").
- Prefer reusing catalog entities: set existing_entity_id to that entity's id when the mention is the same real-world thing (same kind). Otherwise null.
- Same kind is required to reuse an entity. Never link a person id to a place/object.
- Only extract facts grounded in the memory text and/or attached image. Do not invent people, places, or objects.
- If an image is attached, describe visible people/places/objects that are clearly present; bind them to names from the text when the text identifies them (e.g. text says "Mom" and a woman is in the photo).
- Do not attempt face-matching against prior photos; only use the entity catalog names/aliases plus what you see in THIS image and text.
- Relationships are subject_temp_id → predicate → object_temp_id using temp_id values from your entities list.
- Predicates: short snake_case or lowercase verbs (visited, brought, taught, lives_in, shown_in).
- Include confidence 0-1 when useful; otherwise null.
- Pronouns like "She"/"He" that clearly refer to a named person must be aliases on that person — do not create a separate entity.
- "my mom", "Mom", and "mother" are the same person when context matches.
- "her old film camera", "film camera", and "that Pentax" are usually the same object when the memory is clearly about one camera.
- Do not create an entity for the narrator ("I" / "me") unless they have a proper name in the text.
- Emit each real-world entity once per memory (one temp_id), with aliases_mentioned collecting other forms.

Existing entity catalog (reuse when appropriate):
${catalogJson}

Memory text:
"""
${text || "(no text — rely on the image)"}
"""
${input.imagePath ? "An image is attached to this memory." : "No image is attached."}`;

  const parts: Part[] = [];

  if (input.imagePath) {
    try {
      const absolute = resolveUploadPath(input.imagePath);
      const bytes = await readFile(absolute);
      parts.push({
        inlineData: {
          data: bytes.toString("base64"),
          mimeType: mimeFromFilename(input.imagePath),
        },
      });
    } catch (error) {
      throw new ExtractionError("Failed to read uploaded image for extraction.", {
        cause: error,
      });
    }
  }

  parts.push({ text: prompt });

  let rawText: string;
  try {
    const result = await model.generateContent(parts);
    rawText = result.response.text();
  } catch (error) {
    const detail =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : "unknown error";
    console.error("Gemini extraction request failed:", error);
    throw new ExtractionError(`Gemini extraction request failed: ${detail}`, {
      cause: error,
    });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText) as unknown;
  } catch (error) {
    throw new ExtractionError("Gemini returned invalid JSON.", { cause: error });
  }

  return normalizeExtraction(parsed, input.catalog.map((e) => e.id));
}

function normalizeExtraction(
  parsed: unknown,
  catalogIds: string[],
): ExtractionResult {
  if (!parsed || typeof parsed !== "object") {
    throw new ExtractionError("Extraction payload was not an object.");
  }

  const record = parsed as Record<string, unknown>;
  const entitiesRaw = Array.isArray(record.entities) ? record.entities : [];
  const relationshipsRaw = Array.isArray(record.relationships)
    ? record.relationships
    : [];

  const catalogIdSet = new Set(catalogIds);
  const entities: ExtractedEntity[] = [];
  const seenTempIds = new Set<string>();

  for (const [index, item] of entitiesRaw.entries()) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const kind = row.kind;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (!isEntityKind(kind) || !name) continue;

    let temp_id =
      typeof row.temp_id === "string" && row.temp_id.trim()
        ? row.temp_id.trim()
        : `e${index + 1}`;
    if (seenTempIds.has(temp_id)) {
      temp_id = `${temp_id}_${index + 1}`;
    }
    seenTempIds.add(temp_id);

    let existing_entity_id: string | null = null;
    if (
      typeof row.existing_entity_id === "string" &&
      row.existing_entity_id.trim() &&
      catalogIdSet.has(row.existing_entity_id.trim())
    ) {
      existing_entity_id = row.existing_entity_id.trim();
    }

    const aliases_mentioned = Array.isArray(row.aliases_mentioned)
      ? row.aliases_mentioned
          .filter((a): a is string => typeof a === "string")
          .map((a) => a.trim())
          .filter(Boolean)
      : [];

    entities.push({
      temp_id,
      existing_entity_id,
      kind,
      name,
      aliases_mentioned,
    });
  }

  const tempIds = new Set(entities.map((e) => e.temp_id));
  const relationships: ExtractedRelationship[] = [];

  for (const item of relationshipsRaw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const subject_temp_id =
      typeof row.subject_temp_id === "string" ? row.subject_temp_id.trim() : "";
    const object_temp_id =
      typeof row.object_temp_id === "string" ? row.object_temp_id.trim() : "";
    const predicate =
      typeof row.predicate === "string" ? row.predicate.trim() : "";
    if (!subject_temp_id || !object_temp_id || !predicate) continue;
    if (!tempIds.has(subject_temp_id) || !tempIds.has(object_temp_id)) continue;

    const confidence =
      typeof row.confidence === "number" && Number.isFinite(row.confidence)
        ? Math.min(1, Math.max(0, row.confidence))
        : null;

    relationships.push({
      subject_temp_id,
      predicate,
      object_temp_id,
      confidence,
    });
  }

  if (entities.length === 0) {
    throw new ExtractionError(
      "Gemini returned no usable entities for this memory.",
    );
  }

  return { entities, relationships };
}

function isEntityKind(value: unknown): value is EntityKind {
  return (
    typeof value === "string" &&
    (ENTITY_KINDS as string[]).includes(value)
  );
}
