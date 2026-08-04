import { Router } from "express";
import type { Request, Response } from "express";
import {
  getGraph,
  IngestError,
  ingestMemory,
  resetGraph,
} from "../services/ingestMemory.js";
import { clearUploads, uploadMemoryImage } from "../uploads.js";

export const memoriesRouter = Router();
export const graphRouter = Router();

function runUpload(req: Request, res: Response): Promise<void> {
  return new Promise((resolve, reject) => {
    uploadMemoryImage(req, res, (err: unknown) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

memoriesRouter.post("/", async (req, res) => {
  try {
    await runUpload(req, res);

    const textRaw = req.body?.text;
    const text =
      typeof textRaw === "string" && textRaw.trim() ? textRaw.trim() : null;
    const image_path = req.file?.filename ?? null;

    const result = await ingestMemory({ text, image_path });
    res.status(201).json(result);
  } catch (error) {
    if (error instanceof IngestError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (
      error instanceof Error &&
      /Only JPEG|File too large|Unexpected field/i.test(error.message)
    ) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "LIMIT_FILE_SIZE"
    ) {
      res.status(400).json({ error: "Image must be 20MB or smaller." });
      return;
    }
    console.error("POST /api/memories failed:", error);
    res.status(500).json({ error: "Failed to ingest memory." });
  }
});

graphRouter.get("/", async (_req, res) => {
  try {
    const graph = await getGraph();
    res.json(graph);
  } catch (error) {
    console.error("GET /api/graph failed:", error);
    res.status(500).json({ error: "Failed to load graph." });
  }
});

graphRouter.delete("/", async (_req, res) => {
  try {
    const graph = await resetGraph();
    await clearUploads();
    res.json(graph);
  } catch (error) {
    console.error("DELETE /api/graph failed:", error);
    res.status(500).json({ error: "Failed to reset graph." });
  }
});
