import { useEffect, useMemo } from "react";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Entity, EntityKind, Relationship } from "../types";
import type { GraphSelection } from "./EvidencePanel";

type Props = {
  entities: Entity[];
  relationships: Relationship[];
  selection: GraphSelection | null;
  onSelect: (selection: GraphSelection | null) => void;
};

const KIND_COLORS: Record<EntityKind, string> = {
  person: "#b45a3c",
  place: "#3d6b5a",
  object: "#3f5f7a",
  topic: "#8a6a2f",
};

function layoutNodes(
  entities: Entity[],
  selectedEntityId: string | null,
): Node[] {
  const count = entities.length;
  if (count === 0) return [];

  const radius = Math.max(160, count * 55);

  return entities.map((entity, index) => {
    const angle = (2 * Math.PI * index) / count - Math.PI / 2;
    const selected = entity.id === selectedEntityId;
    return {
      id: entity.id,
      position: {
        x: radius * Math.cos(angle),
        y: radius * Math.sin(angle),
      },
      data: {
        label: entity.canonical_name,
        kind: entity.kind,
      },
      selected,
      style: {
        background: KIND_COLORS[entity.kind],
        color: "#fff",
        border: selected ? "3px solid #1a1a1a" : "2px solid transparent",
        borderRadius: 8,
        padding: "8px 12px",
        fontSize: 13,
        fontWeight: 600,
        minWidth: 100,
        textAlign: "center" as const,
        boxShadow: selected ? "0 0 0 3px rgba(47, 74, 60, 0.25)" : "none",
      },
    };
  });
}

function toEdges(
  relationships: Relationship[],
  selectedRelationshipId: string | null,
): Edge[] {
  return relationships.map((rel) => {
    const selected = rel.id === selectedRelationshipId;
    return {
      id: rel.id,
      source: rel.subject_entity_id,
      target: rel.object_entity_id,
      label: rel.predicate.replaceAll("_", " "),
      selected,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 16,
        height: 16,
        color: selected ? "#2f4a3c" : "#8a847c",
      },
      style: {
        stroke: selected ? "#2f4a3c" : "#8a847c",
        strokeWidth: selected ? 3 : 1.5,
      },
      labelStyle: {
        fill: selected ? "#1a1a1a" : "#4a4640",
        fontSize: 11,
        fontWeight: selected ? 700 : 400,
      },
      labelBgStyle: { fill: "#f6f4f1", fillOpacity: 0.95 },
      labelBgPadding: [4, 6] as [number, number],
      labelBgBorderRadius: 4,
    };
  });
}

export function MemoryGraph({
  entities,
  relationships,
  selection,
  onSelect,
}: Props) {
  const selectedEntityId =
    selection?.type === "entity" ? selection.entityId : null;
  const selectedRelationshipId =
    selection?.type === "relationship" ? selection.relationshipId : null;

  const initialNodes = useMemo(
    () => layoutNodes(entities, selectedEntityId),
    [entities, selectedEntityId],
  );
  const initialEdges = useMemo(
    () => toEdges(relationships, selectedRelationshipId),
    [relationships, selectedRelationshipId],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(layoutNodes(entities, selectedEntityId));
  }, [entities, selectedEntityId, setNodes]);

  useEffect(() => {
    setEdges(toEdges(relationships, selectedRelationshipId));
  }, [relationships, selectedRelationshipId, setEdges]);

  const handleNodeClick = (_event: React.MouseEvent, node: Node) => {
    onSelect({ type: "entity", entityId: node.id });
  };

  const handleEdgeClick = (_event: React.MouseEvent, edge: Edge) => {
    onSelect({ type: "relationship", relationshipId: edge.id });
  };

  if (entities.length === 0) {
    return (
      <div className="graph-empty">
        <p>Add a memory to start the graph.</p>
      </div>
    );
  }

  return (
    <div className="graph-canvas">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={() => onSelect(null)}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={20} color="#e4e0da" />
        <Controls showInteractive={false} />
        <MiniMap
          nodeColor={(node) => {
            const kind = (node.data as { kind?: EntityKind }).kind;
            return kind ? KIND_COLORS[kind] : "#999";
          }}
          maskColor="rgba(246, 244, 241, 0.7)"
        />
      </ReactFlow>
      <ul className="kind-legend">
        {(Object.keys(KIND_COLORS) as EntityKind[]).map((kind) => (
          <li key={kind}>
            <span style={{ background: KIND_COLORS[kind] }} />
            {kind}
          </li>
        ))}
      </ul>
    </div>
  );
}
