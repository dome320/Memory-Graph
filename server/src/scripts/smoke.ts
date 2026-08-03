import "dotenv/config";
import {
  findEntityByAlias,
  insertAlias,
  insertEntity,
  insertMemory,
  insertRelationship,
  listEntitiesWithAliases,
  listMemories,
  listRelationships,
  pool,
} from "../db/index.js";

async function smoke(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const memory = await insertMemory(
      {
        text: "Spent Saturday at Cranbrook with my mom and her old film camera.",
      },
      client,
    );

    const mom = await insertEntity(
      { kind: "person", canonical_name: "Mom" },
      client,
    );
    await insertAlias({ entity_id: mom.id, alias: "my mom" }, client);
    await insertAlias({ entity_id: mom.id, alias: "She" }, client);

    const cranbrook = await insertEntity(
      { kind: "place", canonical_name: "Cranbrook" },
      client,
    );
    const camera = await insertEntity(
      { kind: "object", canonical_name: "film camera" },
      client,
    );

    await insertRelationship(
      {
        subject_entity_id: mom.id,
        predicate: "visited",
        object_entity_id: cranbrook.id,
        source_memory_id: memory.id,
        confidence: 0.95,
      },
      client,
    );
    await insertRelationship(
      {
        subject_entity_id: mom.id,
        predicate: "brought",
        object_entity_id: camera.id,
        source_memory_id: memory.id,
      },
      client,
    );

    const byAlias = await findEntityByAlias("my mom", "person", client);
    const entities = await listEntitiesWithAliases(client);
    const relationships = await listRelationships(client);
    const memories = await listMemories(client);

    console.log(
      JSON.stringify(
        {
          memoryId: memory.id,
          momMatchedByAlias: byAlias?.canonical_name === "Mom",
          entityCount: entities.length,
          relationshipCount: relationships.length,
          memoryCount: memories.length,
          entities: entities.map((e) => ({
            kind: e.kind,
            name: e.canonical_name,
            aliases: e.aliases,
          })),
          relationships: relationships.map((r) => ({
            predicate: r.predicate,
            source_memory_id: r.source_memory_id,
          })),
        },
        null,
        2,
      ),
    );

    // Roll back so smoke does not leave sample data behind
    await client.query("ROLLBACK");
    console.log("Smoke OK (rolled back).");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

smoke()
  .then(async () => {
    await pool.end();
  })
  .catch(async (error: unknown) => {
    console.error("Smoke failed:", error);
    await pool.end();
    process.exit(1);
  });
