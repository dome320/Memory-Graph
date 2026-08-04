import { extractMemory, ExtractionError } from "../ai/extractMemory.js";
import type { ExtractionResult } from "../ai/types.js";
import {
  insertAlias,
  insertEntity,
  insertMemory,
  insertRelationship,
  listEntitiesWithAliases,
  listMemories,
  listRelationships,
  pool,
  type EntityWithAliases,
  type Memory,
  type Relationship,
} from "../db/index.js";
import {
  entityMergeKey,
  resolveExtractionBatch,
} from "../resolve/entityResolution.js";

export type GraphPayload = {
  memories: Memory[];
  entities: EntityWithAliases[];
  relationships: Relationship[];
};

export type IngestMemoryResult = {
  memory: Memory;
  extraction: ExtractionResult;
  graph: GraphPayload;
};

export async function getGraph(): Promise<GraphPayload> {
  const [memories, entities, relationships] = await Promise.all([
    listMemories(),
    listEntitiesWithAliases(),
    listRelationships(),
  ]);
  return { memories, entities, relationships };
}

/** Wipe all graph data (memories, entities, aliases, relationships). */
export async function resetGraph(): Promise<GraphPayload> {
  await pool.query(`
    TRUNCATE TABLE
      relationships,
      entity_aliases,
      entities,
      memories
    RESTART IDENTITY CASCADE
  `);
  return getGraph();
}

export async function ingestMemory(input: {
  text?: string | null;
  image_path?: string | null;
}): Promise<IngestMemoryResult> {
  const text = input.text?.trim() || null;
  const image_path = input.image_path?.trim() || null;

  if (!text && !image_path) {
    throw new IngestError("Provide text and/or an image.", 400);
  }

  const catalog = await listEntitiesWithAliases();
  const catalogEntries = catalog.map((e) => ({
    id: e.id,
    kind: e.kind,
    canonical_name: e.canonical_name,
    aliases: e.aliases,
  }));

  let extraction: ExtractionResult;
  try {
    // Extract before opening a write transaction so failures leave no orphan memory.
    extraction = await extractMemory({
      text,
      imagePath: image_path,
      catalog: catalogEntries,
    });
  } catch (error) {
    if (error instanceof ExtractionError) {
      throw new IngestError(error.message, 502);
    }
    throw error;
  }

  const resolvedEntities = resolveExtractionBatch(
    extraction.entities,
    catalogEntries,
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const memory = await insertMemory({ text, image_path }, client);

    const tempIdToEntityId = new Map<string, string>();
    const mergeKeyToEntityId = new Map<string, string>();
    const workingCatalog = [...catalog];

    for (const resolved of resolvedEntities) {
      const mergeKey = entityMergeKey(
        resolved.kind,
        resolved.canonical_name,
        resolved.aliases,
      );

      let entityId =
        resolved.entity_id ?? mergeKeyToEntityId.get(mergeKey) ?? null;

      if (!entityId) {
        const created = await insertEntity(
          {
            kind: resolved.kind,
            canonical_name: resolved.canonical_name,
          },
          client,
        );
        entityId = created.id;
        workingCatalog.push({
          id: created.id,
          kind: created.kind,
          canonical_name: created.canonical_name,
          aliases: [],
          created_at: created.created_at,
        });
      }

      mergeKeyToEntityId.set(mergeKey, entityId);
      tempIdToEntityId.set(resolved.temp_id, entityId);

      for (const alias of resolved.aliases) {
        if (shouldSkipAlias(alias)) continue;
        await insertAlias({ entity_id: entityId, alias }, client);
        const entry = workingCatalog.find((e) => e.id === entityId);
        if (
          entry &&
          !entry.aliases.some((a) => a.toLowerCase() === alias.toLowerCase())
        ) {
          entry.aliases.push(alias);
        }
      }
    }

    for (const rel of extraction.relationships) {
      const subjectId = tempIdToEntityId.get(rel.subject_temp_id);
      const objectId = tempIdToEntityId.get(rel.object_temp_id);
      if (!subjectId || !objectId) {
        throw new IngestError(
          `Relationship references unknown temp_id (${rel.subject_temp_id} -> ${rel.object_temp_id}).`,
          500,
        );
      }
      if (subjectId === objectId) {
        continue;
      }

      await insertRelationship(
        {
          subject_entity_id: subjectId,
          predicate: rel.predicate,
          object_entity_id: objectId,
          source_memory_id: memory.id,
          confidence: rel.confidence ?? null,
        },
        client,
      );
    }

    await client.query("COMMIT");

    const graph = await getGraph();
    return { memory, extraction, graph };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export class IngestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "IngestError";
    this.status = status;
  }
}

const SKIP_ALIASES = new Set(["we", "us", "it", "this", "that"]);

/** Drop demonstrative / collective noise the model sometimes lists as aliases. */
function shouldSkipAlias(alias: string): boolean {
  const key = alias.trim().toLowerCase();
  return key.length < 2 || SKIP_ALIASES.has(key);
}
