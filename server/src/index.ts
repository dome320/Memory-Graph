import "dotenv/config";
import cors from "cors";
import express from "express";
import { checkConnection } from "./db/pool.js";
import { graphRouter, memoriesRouter } from "./routes/api.js";
import { UPLOADS_DIR } from "./uploads.js";

const PORT = Number(process.env.PORT) || 3001;

const app = express();

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));

app.get("/api/health", async (_req, res) => {
  try {
    const ok = await checkConnection();
    res.json({
      status: "ok",
      database: ok ? "connected" : "unknown",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(503).json({
      status: "degraded",
      database: "disconnected",
      error: message,
    });
  }
});

app.use("/api/memories", memoriesRouter);
app.use("/api/graph", graphRouter);

app.listen(PORT, () => {
  console.log(`Memory Graph API listening on http://localhost:${PORT}`);
});
