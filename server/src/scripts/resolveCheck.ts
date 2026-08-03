import "dotenv/config";

process.env.EXTRACTOR = "fake";

const { ingestMemory } = await import("../services/ingestMemory.js");
const { pool } = await import("../db/pool.js");

const memory1 =
  "Spent Saturday morning at Cranbrook with my mom. She brought her old film camera and we walked the gardens for hours. She kept talking about how she used to come here as a kid in Detroit.";
const memory2 =
  "Mom finally taught me how to load film into that Pentax. We are planning to drive up to Lake Michigan next month to actually use it.";

async function main() {
  const first = await ingestMemory({ text: memory1 });
  const second = await ingestMemory({ text: memory2 });

  const people = second.graph.entities.filter((e) => e.kind === "person");
  const objects = second.graph.entities.filter((e) => e.kind === "object");
  const moms = people.filter((e) =>
    ["mom", "mother"].includes(e.canonical_name.toLowerCase()),
  );
  const cameras = objects.filter((e) => {
    const names = [e.canonical_name, ...e.aliases].map((n) => n.toLowerCase());
    return names.some(
      (n) => n.includes("camera") || n.includes("pentax"),
    );
  });

  console.log(
    JSON.stringify(
      {
        afterMemory1Entities: first.graph.entities.length,
        afterMemory2Entities: second.graph.entities.length,
        momCount: moms.length,
        momAliases: moms[0]?.aliases ?? [],
        cameraCount: cameras.length,
        cameraName: cameras[0]?.canonical_name,
        cameraAliases: cameras[0]?.aliases ?? [],
        ok: moms.length === 1 && cameras.length === 1,
      },
      null,
      2,
    ),
  );

  if (moms.length !== 1 || cameras.length !== 1) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
