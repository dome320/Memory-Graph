import type { PoolClient } from "pg";
import { pool } from "./pool.js";
import type { Entity, EntityAlias, EntityKind, EntityWithAliases } from "./types.js";

type Db = PoolClient | typeof pool;

function mapEntity(row: {
  id: string;
  kind: EntityKind;
  canonical_name: string;
  created_at: Date;
}): Entity {
  return {
    id: row.id,
    kind: row.kind,
    canonical_name: row.canonical_name,
    created_at: row.created_at,
  };
}

export async function insertEntity(
  input: { kind: EntityKind; canonical_name: string },
  db: Db = pool,
): Promise<Entity> {
  const result = await db.query<{
    id: string;
    kind: EntityKind;
    canonical_name: string;
    created_at: Date;
  }>(
    `INSERT INTO entities (kind, canonical_name)
     VALUES ($1, $2)
     RETURNING id, kind, canonical_name, created_at`,
    [input.kind, input.canonical_name],
  );
  return mapEntity(result.rows[0]);
}

export async function getEntityById(
  id: string,
  db: Db = pool,
): Promise<Entity | null> {
  const result = await db.query<{
    id: string;
    kind: EntityKind;
    canonical_name: string;
    created_at: Date;
  }>(
    `SELECT id, kind, canonical_name, created_at
     FROM entities
     WHERE id = $1`,
    [id],
  );
  if (result.rows.length === 0) return null;
  return mapEntity(result.rows[0]);
}

export async function findEntityByKindAndName(
  kind: EntityKind,
  name: string,
  db: Db = pool,
): Promise<Entity | null> {
  const result = await db.query<{
    id: string;
    kind: EntityKind;
    canonical_name: string;
    created_at: Date;
  }>(
    `SELECT id, kind, canonical_name, created_at
     FROM entities
     WHERE kind = $1 AND lower(canonical_name) = lower($2)
     LIMIT 1`,
    [kind, name],
  );
  if (result.rows.length === 0) return null;
  return mapEntity(result.rows[0]);
}

export async function findEntityByAlias(
  alias: string,
  kind?: EntityKind,
  db: Db = pool,
): Promise<Entity | null> {
  const result = await db.query<{
    id: string;
    kind: EntityKind;
    canonical_name: string;
    created_at: Date;
  }>(
    kind
      ? `SELECT e.id, e.kind, e.canonical_name, e.created_at
         FROM entity_aliases a
         JOIN entities e ON e.id = a.entity_id
         WHERE lower(a.alias) = lower($1) AND e.kind = $2
         LIMIT 1`
      : `SELECT e.id, e.kind, e.canonical_name, e.created_at
         FROM entity_aliases a
         JOIN entities e ON e.id = a.entity_id
         WHERE lower(a.alias) = lower($1)
         LIMIT 1`,
    kind ? [alias, kind] : [alias],
  );
  if (result.rows.length === 0) return null;
  return mapEntity(result.rows[0]);
}

export async function insertAlias(
  input: { entity_id: string; alias: string },
  db: Db = pool,
): Promise<EntityAlias> {
  const result = await db.query<{
    id: string;
    entity_id: string;
    alias: string;
  }>(
    `INSERT INTO entity_aliases (entity_id, alias)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING
     RETURNING id, entity_id, alias`,
    [input.entity_id, input.alias],
  );

  if (result.rows[0]) {
    return result.rows[0];
  }

  const existing = await db.query<{
    id: string;
    entity_id: string;
    alias: string;
  }>(
    `SELECT id, entity_id, alias
     FROM entity_aliases
     WHERE entity_id = $1 AND lower(alias) = lower($2)
     LIMIT 1`,
    [input.entity_id, input.alias],
  );
  return existing.rows[0];
}

export async function listEntitiesWithAliases(
  db: Db = pool,
): Promise<EntityWithAliases[]> {
  const result = await db.query<{
    id: string;
    kind: EntityKind;
    canonical_name: string;
    created_at: Date;
    aliases: string[] | null;
  }>(
    `SELECT
       e.id,
       e.kind,
       e.canonical_name,
       e.created_at,
       coalesce(
         array_agg(a.alias ORDER BY a.alias) FILTER (WHERE a.alias IS NOT NULL),
         '{}'
       ) AS aliases
     FROM entities e
     LEFT JOIN entity_aliases a ON a.entity_id = e.id
     GROUP BY e.id
     ORDER BY e.created_at ASC`,
  );

  return result.rows.map((row) => ({
    ...mapEntity(row),
    aliases: row.aliases ?? [],
  }));
}
