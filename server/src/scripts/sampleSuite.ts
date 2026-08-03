import "dotenv/config";
import { SAMPLE_MEMORIES } from "../samples.js";

const useFake = process.argv.includes("--fake");
if (useFake) {
  process.env.EXTRACTOR = "fake";
} else {
  // Prefer real Gemini for the acceptance suite unless --fake is passed.
  delete process.env.EXTRACTOR;
}

const { ingestMemory } = await import("../services/ingestMemory.js");
const { pool } = await import("../db/pool.js");
const { namesEquivalent } = await import("../resolve/entityResolution.js");

async function resetGraphTables(): Promise<void> {
  await pool.query(`
    TRUNCATE TABLE
      relationships,
      entity_aliases,
      entities,
      memories
    RESTART IDENTITY CASCADE
  `);
}

function findPeople(
  entities: {
    id: string;
    kind: string;
    canonical_name: string;
    aliases: string[];
  }[],
  names: string[],
) {
  return entities.filter(
    (e) =>
      e.kind === "person" &&
      names.some(
        (name) =>
          namesEquivalent(e.canonical_name, name) ||
          e.aliases.some((a) => namesEquivalent(a, name)),
      ),
  );
}

function findCameraObjects(
  entities: {
    id: string;
    kind: string;
    canonical_name: string;
    aliases: string[];
  }[],
) {
  return entities.filter((e) => {
    if (e.kind !== "object") return false;
    const labels = [e.canonical_name, ...e.aliases];
    return labels.some(
      (label) =>
        namesEquivalent(label, "film camera") ||
        namesEquivalent(label, "Pentax") ||
        namesEquivalent(label, "camera"),
    );
  });
}

async function main() {
  console.log(
    `Sample suite starting (extractor=${useFake ? "fake" : "gemini"})…`,
  );
  await resetGraphTables();
  console.log("Cleared memories / entities / relationships.");

  for (const sample of SAMPLE_MEMORIES) {
    console.log(`\nIngesting sample ${sample.id}…`);
    const result = await ingestMemory({ text: sample.text });
    console.log(
      `  memory=${result.memory.id} entities=${result.graph.entities.length} relationships=${result.graph.relationships.length}`,
    );
    for (const entity of result.extraction.entities) {
      console.log(
        `  + ${entity.kind}: ${entity.name}` +
          (entity.existing_entity_id ? ` (reused ${entity.existing_entity_id})` : " (new)"),
      );
    }
  }

  const { getGraph } = await import("../services/ingestMemory.js");
  const graph = await getGraph();

  const moms = findPeople(graph.entities, ["Mom", "mother", "my mom"]);
  const daniels = findPeople(graph.entities, ["Daniel"]);
  const cameras = findCameraObjects(graph.entities);

  const checks = [
    {
      name: "three memories stored",
      pass: graph.memories.length === 3,
      detail: `memories=${graph.memories.length}`,
    },
    {
      name: "single Mom person node",
      pass: moms.length === 1,
      detail: `momCount=${moms.length} aliases=${JSON.stringify(moms[0]?.aliases ?? [])}`,
    },
    {
      name: "single camera/Pentax object (ideal)",
      pass: cameras.length === 1,
      detail: `cameraCount=${cameras.length} name=${cameras[0]?.canonical_name ?? "n/a"} aliases=${JSON.stringify(cameras[0]?.aliases ?? [])}`,
    },
    {
      name: "Daniel is a distinct person",
      pass: daniels.length === 1,
      detail: `danielCount=${daniels.length}`,
    },
    {
      name: "Mom is not Daniel",
      pass:
        moms.length === 1 &&
        daniels.length === 1 &&
        moms[0].id !== daniels[0].id,
      detail: "ids distinct",
    },
  ];

  console.log("\nAcceptance checks:");
  let failed = 0;
  for (const check of checks) {
    const mark = check.pass ? "PASS" : "FAIL";
    if (!check.pass) failed += 1;
    console.log(`  [${mark}] ${check.name} — ${check.detail}`);
  }

  console.log(
    `\nGraph totals: entities=${graph.entities.length} relationships=${graph.relationships.length}`,
  );

  if (failed > 0) {
    console.error(`\nSample suite failed (${failed} check(s)).`);
    process.exitCode = 1;
    return;
  }

  console.log("\nSample suite passed.");
}

main()
  .catch((error) => {
    console.error("Sample suite error:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
