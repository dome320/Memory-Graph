import type { PoolClient, QueryResultRow } from "pg";
import { pool } from "./pool.js";
import type { Memory } from "./types.js";

type Db = PoolClient | typeof pool;

function mapMemory(row: QueryResultRow): Memory {
  return {
    id: row.id as string,
    text: (row.text as string | null) ?? null,
    image_path: (row.image_path as string | null) ?? null,
    created_at: row.created_at as Date,
  };
}

export async function insertMemory(
  input: { text?: string | null; image_path?: string | null },
  db: Db = pool,
): Promise<Memory> {
  const result = await db.query(
    `INSERT INTO memories (text, image_path)
     VALUES ($1, $2)
     RETURNING id, text, image_path, created_at`,
    [input.text ?? null, input.image_path ?? null],
  );
  return mapMemory(result.rows[0]);
}

export async function getMemoryById(
  id: string,
  db: Db = pool,
): Promise<Memory | null> {
  const result = await db.query(
    `SELECT id, text, image_path, created_at
     FROM memories
     WHERE id = $1`,
    [id],
  );
  if (result.rows.length === 0) return null;
  return mapMemory(result.rows[0]);
}

export async function listMemories(db: Db = pool): Promise<Memory[]> {
  const result = await db.query(
    `SELECT id, text, image_path, created_at
     FROM memories
     ORDER BY created_at ASC`,
  );
  return result.rows.map(mapMemory);
}
