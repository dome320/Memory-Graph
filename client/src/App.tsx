import { useCallback, useEffect, useState } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { createMemory, fetchGraph, resetGraph } from "./api";
import { AddMemoryForm } from "./components/AddMemoryForm";
import {
  EvidencePanel,
  type GraphSelection,
} from "./components/EvidencePanel";
import { MemoryGraph } from "./components/MemoryGraph";
import type { GraphPayload } from "./types";
import "./App.css";

function App() {
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selection, setSelection] = useState<GraphSelection | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadGraph = useCallback(async () => {
    const data = await fetchGraph();
    setGraph(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchGraph()
      .then((data) => {
        if (!cancelled) {
          setGraph(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load graph");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAddMemory(input: {
    text?: string;
    image?: File | null;
  }) {
    const result = await createMemory(input);
    setGraph(result.graph);
    setSelection(null);
    setError(null);
  }

  async function handleResetGraph() {
    const hasData =
      (graph?.memories.length ?? 0) > 0 ||
      (graph?.entities.length ?? 0) > 0;
    if (!hasData) return;
    const confirmed = window.confirm(
      "Clear the entire graph? This deletes all memories, entities, and relationships.",
    );
    if (!confirmed) return;

    setResetting(true);
    setError(null);
    try {
      const empty = await resetGraph();
      setGraph(empty);
      setSelection(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset graph");
    } finally {
      setResetting(false);
    }
  }

  return (
    <main className="app">
      <header className="app-header">
        <h1>Memory Graph</h1>
        <p className="subtitle">
          Memories become people, places, objects, and how they connect. Click a
          node or edge to trace evidence.
        </p>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <AddMemoryForm disabled={loading} onSubmit={handleAddMemory} />
          {graph && (
            <div className="stats-row">
              <p className="stats">
                {graph.memories.length} memor
                {graph.memories.length === 1 ? "y" : "ies"} ·{" "}
                {graph.entities.length} entit
                {graph.entities.length === 1 ? "y" : "ies"} ·{" "}
                {graph.relationships.length} relationship
                {graph.relationships.length === 1 ? "" : "s"}
              </p>
              <button
                type="button"
                className="reset-graph"
                disabled={
                  resetting ||
                  loading ||
                  (graph.memories.length === 0 && graph.entities.length === 0)
                }
                onClick={() => void handleResetGraph()}
              >
                {resetting ? "Clearing…" : "Reset graph"}
              </button>
            </div>
          )}
          {error && (
            <p className="error">
              {error}{" "}
              <button
                type="button"
                className="linkish"
                onClick={() => void loadGraph()}
              >
                Retry
              </button>
            </p>
          )}
          <EvidencePanel
            selection={selection}
            entities={graph?.entities ?? []}
            relationships={graph?.relationships ?? []}
            memories={graph?.memories ?? []}
            onClear={() => setSelection(null)}
          />
        </aside>

        <section className="graph-panel">
          {loading && !graph ? (
            <div className="graph-empty">
              <p>Loading graph…</p>
            </div>
          ) : (
            <ReactFlowProvider>
              <MemoryGraph
                entities={graph?.entities ?? []}
                relationships={graph?.relationships ?? []}
                selection={selection}
                onSelect={setSelection}
              />
            </ReactFlowProvider>
          )}
        </section>
      </div>
    </main>
  );
}

export default App;
