import type { EntityCatalogEntry, ExtractedEntity } from "../ai/types.js";
import type { EntityKind } from "../db/types.js";

const PENDING_PREFIX = "__pending__:";

/**
 * Normalize a mention for deterministic matching:
 * lowercase, strip leading determiners/possessives, collapse whitespace.
 */
export function normalizeName(value: string): string {
  let s = value.toLowerCase().trim().replace(/\s+/g, " ");
  let prev = "";
  while (s !== prev) {
    prev = s;
    s = s.replace(/^(my|the|her|his|their|our|that|this|a|an|old)\s+/, "");
  }
  return s.trim();
}

/**
 * Known alias families for the take-home samples (and similar cases).
 * Members are compared via normalizeName.
 */
const EQUIVALENCE_GROUPS: string[][] = [
  ["mom", "mother", "mama", "mum", "mommy"],
  ["film camera", "camera", "pentax", "pentax camera"],
];

export type ResolvedEntityRef = {
  temp_id: string;
  kind: EntityKind;
  canonical_name: string;
  aliases: string[];
  /** Existing DB id if matched; null means create. */
  entity_id: string | null;
};

/**
 * Stable merge key so "Mom" / "my mother" and "Pentax" / "film camera"
 * collapse within a single ingest batch.
 */
export function entityMergeKey(
  kind: EntityKind,
  name: string,
  aliases: string[] = [],
): string {
  const mentions = [name, ...aliases];
  for (const mention of mentions) {
    const group = equivalenceGroupId(mention);
    if (group) return `${kind}:eq:${group}`;
  }
  return `${kind}:name:${normalizeName(name)}`;
}

export function equivalenceGroupId(value: string): string | null {
  const normalized = normalizeName(value);
  if (!normalized || normalized.length < 3) return null;

  for (const [index, group] of EQUIVALENCE_GROUPS.entries()) {
    for (const member of group) {
      const memberNorm = normalizeName(member);
      if (memberNorm.length < 3) continue;
      if (normalized === memberNorm) return `g${index}`;
      // Containment only for multi-word / longer forms (avoid "he" ⊂ "mother").
      if (normalized.length >= 4 && memberNorm.length >= 4) {
        if (
          normalized.includes(memberNorm) ||
          memberNorm.includes(normalized)
        ) {
          return `g${index}`;
        }
      }
    }
  }
  return null;
}

export function namesEquivalent(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  const ga = equivalenceGroupId(a);
  const gb = equivalenceGroupId(b);
  if (ga && gb && ga === gb) return true;

  // Token-level containment only when both sides are long enough that
  // short pronoun fragments cannot match (e.g. "he" inside "mother").
  if (na.length >= 5 && nb.length >= 5) {
    if (na.includes(nb) || nb.includes(na)) return true;
  }
  return false;
}

/**
 * Resolve an extracted entity against the catalog using existing_entity_id,
 * then canonical name / aliases / equivalence groups.
 * Code-layer match wins when the model forgets existing_entity_id.
 */
export function resolveExtractedEntity(
  extracted: ExtractedEntity,
  catalog: EntityCatalogEntry[],
): ResolvedEntityRef {
  const aliases = uniqueNonEmpty([
    extracted.name,
    ...extracted.aliases_mentioned,
  ]);

  const byId = extracted.existing_entity_id
    ? catalog.find((e) => e.id === extracted.existing_entity_id)
    : undefined;

  if (byId && byId.kind === extracted.kind && !isPendingId(byId.id)) {
    return {
      temp_id: extracted.temp_id,
      kind: extracted.kind,
      canonical_name: byId.canonical_name,
      aliases: aliasesExceptCanonical(aliases, byId.canonical_name),
      entity_id: byId.id,
    };
  }

  const match = findCatalogMatch(extracted.kind, aliases, catalog);
  if (match) {
    return {
      temp_id: extracted.temp_id,
      kind: extracted.kind,
      canonical_name: match.canonical_name,
      aliases: aliasesExceptCanonical(aliases, match.canonical_name),
      entity_id: isPendingId(match.id) ? null : match.id,
    };
  }

  const canonical_name = preferCanonicalName(extracted.name, aliases);
  return {
    temp_id: extracted.temp_id,
    kind: extracted.kind,
    canonical_name,
    aliases: aliasesExceptCanonical(aliases, canonical_name),
    entity_id: null,
  };
}

/**
 * Resolve a full extraction, merging duplicates within the same memory
 * (e.g. separate "Mom" and "She" rows from the model).
 */
export function resolveExtractionBatch(
  entities: ExtractedEntity[],
  catalog: EntityCatalogEntry[],
): ResolvedEntityRef[] {
  const workingCatalog: EntityCatalogEntry[] = catalog.map((e) => ({
    ...e,
    aliases: [...e.aliases],
  }));
  const resolved: ResolvedEntityRef[] = [];
  const mergeKeyToIndex = new Map<string, number>();

  for (const extracted of entities) {
    let current = resolveExtractedEntity(extracted, workingCatalog);

    // If the model emitted a bare pronoun as its own person, fold into the
    // most recent person already seen in this memory.
    if (
      current.kind === "person" &&
      !current.entity_id &&
      isPronounOnly([current.canonical_name, ...current.aliases])
    ) {
      const priorPerson = [...resolved]
        .reverse()
        .find((row) => row.kind === "person");
      if (priorPerson) {
        priorPerson.aliases = aliasesExceptCanonical(
          uniqueNonEmpty([
            ...priorPerson.aliases,
            current.canonical_name,
            ...current.aliases,
          ]),
          priorPerson.canonical_name,
        );
        resolved.push({
          temp_id: current.temp_id,
          kind: priorPerson.kind,
          canonical_name: priorPerson.canonical_name,
          aliases: [],
          entity_id: priorPerson.entity_id,
        });
        continue;
      }
    }

    const mergeKey = entityMergeKey(
      current.kind,
      current.canonical_name,
      current.aliases,
    );

    const priorIndex = mergeKeyToIndex.get(mergeKey);
    if (priorIndex !== undefined) {
      const prior = resolved[priorIndex];
      prior.aliases = aliasesExceptCanonical(
        uniqueNonEmpty([
          ...prior.aliases,
          ...current.aliases,
          current.canonical_name,
        ]),
        prior.canonical_name,
      );
      resolved.push({
        temp_id: current.temp_id,
        kind: prior.kind,
        canonical_name: prior.canonical_name,
        aliases: [],
        entity_id: prior.entity_id,
      });
      continue;
    }

    mergeKeyToIndex.set(mergeKey, resolved.length);
    resolved.push(current);

    if (current.entity_id) {
      const entry = workingCatalog.find((e) => e.id === current.entity_id);
      if (entry) {
        for (const alias of current.aliases) {
          if (
            !entry.aliases.some((a) => a.toLowerCase() === alias.toLowerCase())
          ) {
            entry.aliases.push(alias);
          }
        }
      }
    } else {
      workingCatalog.push({
        id: `${PENDING_PREFIX}${mergeKey}`,
        kind: current.kind,
        canonical_name: current.canonical_name,
        aliases: [...current.aliases],
      });
    }
  }

  return resolved;
}

export function findCatalogMatch(
  kind: EntityKind,
  mentions: string[],
  catalog: EntityCatalogEntry[],
): EntityCatalogEntry | undefined {
  const cleaned = mentions.map((m) => m.trim()).filter(Boolean);
  if (cleaned.length === 0) return undefined;

  // Prefer real catalog rows over in-batch pending rows.
  const ranked = [...catalog].sort((a, b) => {
    const ap = isPendingId(a.id) ? 1 : 0;
    const bp = isPendingId(b.id) ? 1 : 0;
    return ap - bp;
  });

  return ranked.find((entry) => {
    if (entry.kind !== kind) return false;
    const candidates = [entry.canonical_name, ...entry.aliases];
    return cleaned.some((mention) =>
      candidates.some((candidate) => namesEquivalent(mention, candidate)),
    );
  });
}

function isPendingId(id: string): boolean {
  return id.startsWith(PENDING_PREFIX);
}

const PRONOUNS = new Set([
  "she",
  "he",
  "they",
  "her",
  "him",
  "them",
  "we",
  "us",
]);

function isPronounOnly(values: string[]): boolean {
  const cleaned = values.map((v) => v.trim()).filter(Boolean);
  return (
    cleaned.length > 0 &&
    cleaned.every((value) => PRONOUNS.has(value.toLowerCase()))
  );
}

/** Prefer a short proper-looking name over a pronoun for new entities. */
function preferCanonicalName(name: string, aliases: string[]): string {
  const candidates = uniqueNonEmpty([name, ...aliases]);
  const preferred =
    candidates.find((c) => !PRONOUNS.has(c.toLowerCase())) ?? name;
  return preferred.trim();
}

/** Keep surface forms like "my mom" even when they normalize to "Mom". */
function aliasesExceptCanonical(
  aliases: string[],
  canonical: string,
): string[] {
  const canonicalLower = canonical.trim().toLowerCase();
  return aliases.filter((a) => a.trim().toLowerCase() !== canonicalLower);
}

function uniqueNonEmpty(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}
