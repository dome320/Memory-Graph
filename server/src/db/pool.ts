import "dotenv/config";
import pg from "pg";

const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://memory:memory@localhost:5434/memory_graph";

export const pool = new pg.Pool({ connectionString: DATABASE_URL });

export async function checkConnection(): Promise<boolean> {
  const result = await pool.query<{ ok: number }>("SELECT 1 AS ok");
  return result.rows[0]?.ok === 1;
}
