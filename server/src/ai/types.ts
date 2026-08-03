import type { EntityKind } from "../db/types.js";

/** Extracted entity before DB ids are assigned. */
export type ExtractedEntity = {
  temp_id: string;
  existing_entity_id: string | null;
  kind: EntityKind;
  name: string;
  aliases_mentioned: string[];
};

export type ExtractedRelationship = {
  subject_temp_id: string;
  predicate: string;
  object_temp_id: string;
  confidence?: number | null;
};

export type ExtractionResult = {
  entities: ExtractedEntity[];
  relationships: ExtractedRelationship[];
};

export type EntityCatalogEntry = {
  id: string;
  kind: EntityKind;
  canonical_name: string;
  aliases: string[];
};

export type ExtractMemoryInput = {
  text?: string | null;
  imagePath?: string | null;
  catalog: EntityCatalogEntry[];
};
