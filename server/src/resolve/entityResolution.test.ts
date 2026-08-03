import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EntityCatalogEntry } from "../ai/types.js";
import {
  entityMergeKey,
  namesEquivalent,
  normalizeName,
  resolveExtractedEntity,
  resolveExtractionBatch,
} from "./entityResolution.js";

describe("normalizeName", () => {
  it("strips possessives and determiners", () => {
    assert.equal(normalizeName("my mom"), "mom");
    assert.equal(normalizeName("her old film camera"), "film camera");
    assert.equal(normalizeName("that Pentax"), "pentax");
  });
});

describe("namesEquivalent", () => {
  it("merges mom aliases", () => {
    assert.equal(namesEquivalent("Mom", "my mother"), true);
    assert.equal(namesEquivalent("Mom", "She"), false);
  });

  it("merges camera / Pentax", () => {
    assert.equal(namesEquivalent("film camera", "Pentax"), true);
    assert.equal(namesEquivalent("her old film camera", "that Pentax"), true);
  });

  it("does not treat He as Mom via substring", () => {
    assert.equal(namesEquivalent("He", "Mom"), false);
    assert.equal(namesEquivalent("He", "mother"), false);
    assert.equal(
      entityMergeKey("person", "Daniel", ["He"]).includes("eq:g0"),
      false,
    );
  });
});

describe("resolveExtractedEntity", () => {
  const catalog: EntityCatalogEntry[] = [
    {
      id: "mom-1",
      kind: "person",
      canonical_name: "Mom",
      aliases: ["my mom", "She"],
    },
    {
      id: "cam-1",
      kind: "object",
      canonical_name: "film camera",
      aliases: ["old film camera"],
    },
  ];

  it("fills existing id when model forgets it (Mom)", () => {
    const resolved = resolveExtractedEntity(
      {
        temp_id: "e1",
        existing_entity_id: null,
        kind: "person",
        name: "Mom",
        aliases_mentioned: ["Mom"],
      },
      catalog,
    );
    assert.equal(resolved.entity_id, "mom-1");
  });

  it("merges Pentax onto film camera without model id", () => {
    const resolved = resolveExtractedEntity(
      {
        temp_id: "e2",
        existing_entity_id: null,
        kind: "object",
        name: "Pentax",
        aliases_mentioned: ["that Pentax"],
      },
      catalog,
    );
    assert.equal(resolved.entity_id, "cam-1");
    assert.equal(resolved.canonical_name, "film camera");
  });

  it("keeps surface aliases like my mom", () => {
    const resolved = resolveExtractedEntity(
      {
        temp_id: "e1",
        existing_entity_id: null,
        kind: "person",
        name: "Mom",
        aliases_mentioned: ["my mom", "She"],
      },
      catalog,
    );
    assert.deepEqual(resolved.aliases.sort(), ["She", "my mom"].sort());
  });
});

describe("resolveExtractionBatch", () => {
  it("collapses Mom and She in one extraction", () => {
    const resolved = resolveExtractionBatch(
      [
        {
          temp_id: "e1",
          existing_entity_id: null,
          kind: "person",
          name: "Mom",
          aliases_mentioned: ["my mom"],
        },
        {
          temp_id: "e2",
          existing_entity_id: null,
          kind: "person",
          name: "She",
          aliases_mentioned: [],
        },
      ],
      [],
    );

    assert.equal(resolved.length, 2);
    assert.equal(resolved[0].canonical_name, "Mom");
    assert.equal(resolved[1].canonical_name, "Mom");
    assert.equal(
      entityMergeKey("person", resolved[0].canonical_name, resolved[0].aliases),
      entityMergeKey("person", resolved[1].canonical_name, resolved[1].aliases),
    );
  });
});
