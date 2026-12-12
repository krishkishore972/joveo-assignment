import { randomUUID } from "node:crypto";
import { Command, isInterrupted } from "@langchain/langgraph";
import express, { type ErrorRequestHandler } from "express";
import { createScoutGraph } from "./agent/graph.js";
import { hiringRequestSchema, resumeRequestSchema } from "./agent/schemas.js";

export function createApp(graph?: ReturnType<typeof createScoutGraph>) {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "api" });
  });

  app.post("/requests", async (req, res) => {
    const result = hiringRequestSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        error: "INVALID_REQUEST",
        issues: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }

    // Reuse one graph/checkpointer per server, not one per HTTP request.
    graph ??= createScoutGraph();
    const threadId = randomUUID();
    const state = await graph.invoke(
      { request: result.data },
      { configurable: { thread_id: threadId } },
    );

    res.status(state.searchError ? 502 : 201).json({
      threadId,
      status: isInterrupted(state)
        ? "awaiting_clarification"
        : state.searchError
          ? "search_failed"
          : state.searchResponse !== null
            ? "search_completed"
            : "needs_information",
      request: state.request,
      questions: state.questions,
      searchPlan: state.searchPlan,
      searchResponse: state.searchResponse,
      ...(state.searchError ? { searchError: state.searchError } : {}),
    });
  });

  app.post("/requests/:threadId/resume", async (req, res) => {
    const result = resumeRequestSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: "INVALID_REQUEST",
        issues: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }

    const { threadId } = req.params;
    const config = { configurable: { thread_id: threadId } };
    if (!graph) {
      res.status(404).json({ error: "THREAD_NOT_FOUND" });
      return;
    }
    const saved = await graph.getState(config);

    if (!saved.values.request) {
      res.status(404).json({ error: "THREAD_NOT_FOUND" });
      return;
    }
    if (!saved.next.includes("clarify")) {
      res.status(409).json({ error: "THREAD_NOT_PAUSED" });
      return;
    }

    const state = await graph.invoke(
      new Command({ resume: result.data.answer }),
      config,
    );
    res.status(state.searchError ? 502 : 200).json({
      threadId,
      status: isInterrupted(state)
        ? "awaiting_clarification"
        : state.searchError
          ? "search_failed"
          : state.searchResponse !== null
            ? "search_completed"
            : "needs_information",
      request: state.request,
      questions: state.questions,
      searchPlan: state.searchPlan,
      searchResponse: state.searchResponse,
      ...(state.searchError ? { searchError: state.searchError } : {}),
    });
  });

  const handleError: ErrorRequestHandler = (
    error: unknown,
    _req,
    res,
    _next,
  ) => {
    const type =
      typeof error === "object" && error !== null && "type" in error
        ? error.type
        : undefined;

    if (type === "entity.parse.failed") {
      res.status(400).json({ error: "INVALID_JSON" });
    } else if (type === "entity.too.large") {
      res.status(413).json({ error: "PAYLOAD_TOO_LARGE" });
    } else {
      res.status(500).json({ error: "INTERNAL_ERROR" });
    }
  };

  app.use(handleError);
  return app;
}

export const app = createApp();
