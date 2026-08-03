export type EntityKind = "person" | "place" | "object" | "topic";

export type Memory = {
  id: string;
  text: string | null;
  image_path: string | null;
  created_at: string;
};

export type Entity = {
  id: string;
  kind: EntityKind;
  canonical_name: string;
  created_at: string;
  aliases: string[];
};

export type Relationship = {
  id: string;
  subject_entity_id: string;
  predicate: string;
  object_entity_id: string;
  source_memory_id: string;
  confidence: number | null;
};

export type GraphPayload = {
  memories: Memory[];
  entities: Entity[];
  relationships: Relationship[];
};

export type IngestResponse = {
  memory: Memory;
  graph: GraphPayload;
};
