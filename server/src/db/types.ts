export type EntityKind = "person" | "place" | "object" | "topic";

export type Memory = {
  id: string;
  text: string | null;
  image_path: string | null;
  created_at: Date;
};

export type Entity = {
  id: string;
  kind: EntityKind;
  canonical_name: string;
  created_at: Date;
};

export type EntityAlias = {
  id: string;
  entity_id: string;
  alias: string;
};

export type Relationship = {
  id: string;
  subject_entity_id: string;
  predicate: string;
  object_entity_id: string;
  source_memory_id: string;
  confidence: number | null;
};

export type EntityWithAliases = Entity & {
  aliases: string[];
};
