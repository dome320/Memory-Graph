-- Memory Graph initial schema

CREATE TABLE IF NOT EXISTS memories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text        text,
  image_path  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memories_has_content CHECK (text IS NOT NULL OR image_path IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS entities (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind             text NOT NULL CHECK (kind IN ('person', 'place', 'object', 'topic')),
  canonical_name   text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS entities_kind_canonical_name_lower_idx
  ON entities (kind, lower(canonical_name));

CREATE INDEX IF NOT EXISTS entities_kind_idx ON entities (kind);

CREATE TABLE IF NOT EXISTS entity_aliases (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id   uuid NOT NULL REFERENCES entities (id) ON DELETE CASCADE,
  alias       text NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS entity_aliases_entity_alias_lower_idx
  ON entity_aliases (entity_id, lower(alias));

CREATE INDEX IF NOT EXISTS entity_aliases_alias_lower_idx
  ON entity_aliases (lower(alias));

CREATE TABLE IF NOT EXISTS relationships (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_entity_id    uuid NOT NULL REFERENCES entities (id) ON DELETE CASCADE,
  predicate            text NOT NULL,
  object_entity_id     uuid NOT NULL REFERENCES entities (id) ON DELETE CASCADE,
  source_memory_id     uuid NOT NULL REFERENCES memories (id) ON DELETE CASCADE,
  confidence           real,
  CONSTRAINT relationships_distinct_ends CHECK (subject_entity_id <> object_entity_id)
);

CREATE INDEX IF NOT EXISTS relationships_subject_idx ON relationships (subject_entity_id);
CREATE INDEX IF NOT EXISTS relationships_object_idx ON relationships (object_entity_id);
CREATE INDEX IF NOT EXISTS relationships_source_memory_idx ON relationships (source_memory_id);
