import { memoryImageUrl } from "../api";
import type { Entity, Memory, Relationship } from "../types";

export type GraphSelection =
  | { type: "entity"; entityId: string }
  | { type: "relationship"; relationshipId: string };

type Props = {
  selection: GraphSelection | null;
  entities: Entity[];
  relationships: Relationship[];
  memories: Memory[];
  onClear: () => void;
};

function memoryLookup(memories: Memory[]): Map<string, Memory> {
  return new Map(memories.map((m) => [m.id, m]));
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function MemoryCard({ memory }: { memory: Memory }) {
  const imageUrl = memoryImageUrl(memory.image_path);
  return (
    <article className="evidence-memory">
      <time dateTime={memory.created_at}>{formatDate(memory.created_at)}</time>
      {memory.text?.trim() ? <p>{memory.text.trim()}</p> : null}
      {!memory.text?.trim() && !imageUrl && <p>(empty memory)</p>}
      {imageUrl && (
        <img
          className="evidence-thumb"
          src={imageUrl}
          alt="Memory attachment"
        />
      )}
    </article>
  );
}

export function EvidencePanel({
  selection,
  entities,
  relationships,
  memories,
  onClear,
}: Props) {
  if (!selection) {
    return (
      <section className="evidence-panel evidence-empty">
        <h2>Evidence</h2>
        <p>Click a node or edge to see the memory it came from.</p>
      </section>
    );
  }

  const byId = memoryLookup(memories);

  if (selection.type === "entity") {
    const entity = entities.find((e) => e.id === selection.entityId);
    if (!entity) {
      return (
        <section className="evidence-panel">
          <header className="evidence-header">
            <h2>Evidence</h2>
            <button type="button" className="linkish" onClick={onClear}>
              Clear
            </button>
          </header>
          <p className="error">Entity not found.</p>
        </section>
      );
    }

    const memoryIds = [
      ...new Set(
        relationships
          .filter(
            (r) =>
              r.subject_entity_id === entity.id ||
              r.object_entity_id === entity.id,
          )
          .map((r) => r.source_memory_id),
      ),
    ];
    const sourceMemories = memoryIds
      .map((id) => byId.get(id))
      .filter((m): m is Memory => Boolean(m))
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      );

    return (
      <section className="evidence-panel">
        <header className="evidence-header">
          <div>
            <p className="evidence-kind">{entity.kind}</p>
            <h2>{entity.canonical_name}</h2>
          </div>
          <button type="button" className="linkish" onClick={onClear}>
            Clear
          </button>
        </header>
        {entity.aliases.length > 0 && (
          <p className="evidence-meta">
            Also known as: {entity.aliases.join(", ")}
          </p>
        )}
        <h3>
          Source memor{sourceMemories.length === 1 ? "y" : "ies"} (
          {sourceMemories.length})
        </h3>
        {sourceMemories.length === 0 ? (
          <p className="evidence-meta">No linked memories yet.</p>
        ) : (
          <div className="evidence-list">
            {sourceMemories.map((memory) => (
              <MemoryCard key={memory.id} memory={memory} />
            ))}
          </div>
        )}
      </section>
    );
  }

  const relationship = relationships.find(
    (r) => r.id === selection.relationshipId,
  );
  if (!relationship) {
    return (
      <section className="evidence-panel">
        <header className="evidence-header">
          <h2>Evidence</h2>
          <button type="button" className="linkish" onClick={onClear}>
            Clear
          </button>
        </header>
        <p className="error">Relationship not found.</p>
      </section>
    );
  }

  const subject = entities.find((e) => e.id === relationship.subject_entity_id);
  const object = entities.find((e) => e.id === relationship.object_entity_id);
  const memory = byId.get(relationship.source_memory_id);

  return (
    <section className="evidence-panel">
      <header className="evidence-header">
        <div>
          <p className="evidence-kind">relationship</p>
          <h2>{relationship.predicate.replaceAll("_", " ")}</h2>
        </div>
        <button type="button" className="linkish" onClick={onClear}>
          Clear
        </button>
      </header>
      <p className="evidence-triple">
        <strong>{subject?.canonical_name ?? "?"}</strong>
        <span> → {relationship.predicate.replaceAll("_", " ")} → </span>
        <strong>{object?.canonical_name ?? "?"}</strong>
      </p>
      {relationship.confidence != null && (
        <p className="evidence-meta">
          Confidence: {Math.round(relationship.confidence * 100)}%
        </p>
      )}
      <h3>Source memory</h3>
      {memory ? (
        <MemoryCard memory={memory} />
      ) : (
        <p className="error">Source memory missing.</p>
      )}
    </section>
  );
}
