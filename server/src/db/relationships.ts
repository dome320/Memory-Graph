import type { PoolClient } from "pg";
import { pool } from "./pool.js";
import type { Relationship } from "./types.js";

type Db = PoolClient | typeof pool;

function mapRelationship(row: {
  id: string;
  subject_entity_id: string;
  predicate: string;
  object_entity_id: string;
  source_memory_id: string;
  confidence: number | null;
}): Relationship {
  return {
    id: row.id,
    subject_entity_id: row.subject_entity_id,
    predicate: row.predicate,
    object_entity_id: row.object_entity_id,
    source_memory_id: row.source_memory_id,
    confidence: row.confidence,
  };
}

export async function insertRelationship(
  input: {
    subject_entity_id: string;
    predicate: string;
    object_entity_id: string;
    source_memory_id: string;
    confidence?: number | null;
  },
  db: Db = pool,
): Promise<Relationship> {
  const result = await db.query<{
    id: string;
    subject_entity_id: string;
    predicate: string;
    object_entity_id: string;
    source_memory_id: string;
    confidence: number | null;
  }>(
    `INSERT INTO relationships (
       subject_entity_id,
       predicate,
       object_entity_id,
       source_memory_id,
       confidence
     )
     VALUES ($1, $2, $3, $4, $5)
     RETURNING
       id,
       subject_entity_id,
       predicate,
       object_entity_id,
       source_memory_id,
       confidence`,
    [
      input.subject_entity_id,
      input.predicate,
      input.object_entity_id,
      input.source_memory_id,
      input.confidence ?? null,
    ],
  );
  return mapRelationship(result.rows[0]);
}

export async function listRelationships(
  db: Db = pool,
): Promise<Relationship[]> {
  const result = await db.query<{
    id: string;
    subject_entity_id: string;
    predicate: string;
    object_entity_id: string;
    source_memory_id: string;
    confidence: number | null;
  }>(
    `SELECT
       id,
       subject_entity_id,
       predicate,
       object_entity_id,
       source_memory_id,
       confidence
     FROM relationships
     ORDER BY id ASC`,
  );
  return result.rows.map(mapRelationship);
}

export async function listMemoriesForEntity(
  entityId: string,
  db: Db = pool,
): Promise<string[]> {
  const result = await db.query<{ source_memory_id: string }>(
    `SELECT DISTINCT source_memory_id
     FROM relationships
     WHERE subject_entity_id = $1 OR object_entity_id = $1`,
    [entityId],
  );
  return result.rows.map((row) => row.source_memory_id);
}
