import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { ChatGroq } from "@langchain/groq";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createScoutGraph } from "../src/agent/graph.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";
import { renderBrief } from "../src/agent/render-brief.js";
import { marketBriefSchema } from "../src/agent/brief-schema.js";
import type { SourceExcerpt } from "../src/agent/source-excerpts.js";

const searchPage = { count: 0, results: [] };
const search = vi.fn().mockResolvedValue(searchPage);
let failRelevance: "temporary" | "quota" | null = null;
let failBrief = false;

const graph = createScoutGraph(
  new ChatGroq({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
    maxRetries: 0,
    fetch: async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const input = JSON.parse(body.messages.at(-1).content);
      if (body.response_format?.json_schema.name === "brief_narrative") {
        return Response.json({
          id: "brief-test", object: "chat.completion", created: 0,
          model: "openai/gpt-oss-120b",
          choices: [{
            index: 0, finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify({
                summary: failBrief ? ["Private test-secret-key"] : [
                  "The retrieved adverts provide a sample for the agreed hiring scope.",
                  "The findings are limited by the available posting and salary evidence.",
                ],
              }),
            },
          }],
        });
      }
      if (body.response_format?.json_schema.name === "posting_skills") {
        return Response.json({
          id: "skills-test",
          object: "chat.completion",
          created: 0,
          model: "openai/gpt-oss-120b",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  postings: input.postings.map(
                    (posting: { id: string; excerpts: SourceExcerpt[] }) => ({
                      id: posting.id,
                      skills: posting.excerpts.some(excerpt => excerpt.text.includes("SQL"))
                        ? [{ name: "SQL", evidenceId: posting.excerpts.find(excerpt => excerpt.text.includes("SQL"))!.id }]
                        : [],
                    }),
                  ),
                }),
              },
            },
          ],
        });
      }
      if (body.response_format?.json_schema.name === "posting_relevance") {
        if (failRelevance) {
          const temporary = failRelevance === "temporary";
          failRelevance = null;
          return Response.json(
            {
              error: {
                message:
                  (temporary
                    ? "Tokens per minute (TPM): Limit 8000, Used 4506, Requested 3727. Try again in 0.001s. "
                    : "Daily tokens per day (TPD) quota exhausted. ") +
                  "Private test-secret-key. See https://console.groq.com/settings/billing",
                type: "tokens",
                code: "rate_limit_exceeded",
              },
            },
            { status: 429 },
          );
        }
        return Response.json({
          id: "relevance-test",
          object: "chat.completion",
          created: 0,
          model: "openai/gpt-oss-120b",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  decisions: input.postings.map((posting: { id: string; excerpts: SourceExcerpt[] }) => ({
                    id: posting.id,
                    relevant: true,
                    basis: "description",
                    evidenceId: posting.excerpts[0]!.id,
                    reason: "Role matches.",
                  })),
                }),
              },
            },
          ],
        });
      }
      if (body.tools) {
        return Response.json({
          id: "search-test",
          object: "chat.completion",
          created: 0,
          model: "openai/gpt-oss-120b",
          choices: [
            {
              index: 0,
              finish_reason: "tool_calls",
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: "call_search",
                    type: "function",
                    function: {
                      name: "search_jobs",
                      arguments: JSON.stringify({
                        country: input.country,
                        query: input.titleVariants[0],
                        location: input.location,
                        maxDaysOld: input.postedWithinDays,
                      }),
                    },
                  },
                ],
              },
            },
          ],
        });
      }
      const isClear =
        input.request.role !== "Engineer" ||
        input.clarificationHistory.some((entry: { answer: string }) =>
          entry.answer.includes("Software engineer in Austin"),
        );
      const planning =
        body.response_format.json_schema.name === "job_search_plan";
      return Response.json({
        id: "http-test",
        object: "chat.completion",
        created: 0,
        model: "openai/gpt-oss-120b",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify(
                planning
                  ? {
                      country:
                        input.request.location === "Bangalore" ? "in" : "us",
                      titleVariants: [
                        input.request.role === "Engineer"
                          ? "Software Engineer"
                          : input.request.role,
                      ],
                      location: input.clarificationHistory.length
                        ? "Austin, Texas"
                        : input.request.location,
                      postedWithinDays: 30,
                      targetPostings: 100,
                    }
                  : {
                      isClear,
                      questions: isClear
                        ? []
                        : ["Which discipline?", "Which city?"],
                    },
              ),
            },
          },
        ],
      });
    },
  }),
  search,
);
const reportGraphError = vi.fn();
const app = createApp(graph, reportGraphError, 2);
const server = app.listen(0, "127.0.0.1");
let baseUrl: string;

beforeAll(async () => {
  if (!server.listening) await once(server, "listening");
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(
  () =>
    new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    }),
);

it("serves health without exposing framework headers", async () => {
  const response = await fetch(`${baseUrl}/health`);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok", service: "api" });
  expect(response.headers.get("x-powered-by")).toBeNull();
});

it("returns 404 for an unknown route", async () => {
  expect((await fetch(`${baseUrl}/does-not-exist`)).status).toBe(404);
});

it("reports a failed search without exposing provider details or retrying", async () => {
  const callsBefore = search.mock.calls.length;
  search.mockRejectedValueOnce(new AdzunaApiError("HTTP_ERROR", 429));
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
  });

  expect(response.status).toBe(502);
  const body = await response.json();
  expect(body).toMatchObject({
    status: "search_failed",
    searchResponse: null,
    searchError: { code: "HTTP_ERROR", status: 429 },
    brief: null,
    markdown: null,
  });
  expect(search.mock.calls.length - callsBefore).toBe(1);
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
  expect(saved.values.searchProgress.searchAttempts).toBe(1);
});

it("retains a thread ID and reports graph exceptions privately without exposing their message", async () => {
  const failure = new Error(
    "Failure includes test-secret-key and private provider output",
  );
  search.mockRejectedValueOnce(failure);
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
  });
  const body = await response.json();

  expect(response.status).toBe(500);
  expect(body).toEqual({
    error: "INTERNAL_ERROR",
    threadId: expect.any(String),
  });
  expect(reportGraphError).toHaveBeenLastCalledWith({
    threadId: body.threadId,
    error: failure,
  });
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
  expect(saved.values.searchPlan).not.toBeNull();
  expect(saved.next).toContain("searchJobs");
});

it("captures a non-retryable model quota error and keeps the failed node's checkpoint", async () => {
  search.mockResolvedValueOnce({
    count: 1,
    results: [
      {
        id: "job-1",
        title: "Data Analyst",
        description: "SQL",
        created: "2026-12-12",
      },
    ],
  });
  failRelevance = "quota";
  const callsBefore = search.mock.calls.length;
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
  });
  const body = await response.json();

  expect(response.status).toBe(500);
  expect(body).toEqual({
    error: "INTERNAL_ERROR",
    threadId: expect.any(String),
  });
  const diagnostic = reportGraphError.mock.calls.at(-1)![0];
  expect(diagnostic.threadId).toBe(body.threadId);
  expect(diagnostic.error.name).toBe("RateLimitQuotaExhaustedError");
  expect(diagnostic.error.rateLimitType).toBe("stop");
  expect(diagnostic.error.rateLimitReason).toBe("quota_message");
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
  expect(saved.next).toContain("filterPostings");
  expect(saved.values.postings).toHaveLength(1);
  expect(saved.values.searchProgress.searchAttempts).toBe(1);
  expect(search.mock.calls.length - callsBefore).toBe(1);
});

it("recovers a temporary model TPM error without refetching jobs", async () => {
  search.mockResolvedValueOnce({
    count: 1,
    results: [
      {
        id: "job-retry",
        title: "Data Analyst",
        description: "SQL",
        created: "2026-12-12",
      },
    ],
  });
  failRelevance = "temporary";
  const callsBefore = search.mock.calls.length;
  const errorsBefore = reportGraphError.mock.calls.length;
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
  });
  const body = await response.json();

  expect(response.status).toBe(201);
  expect(body.status).toBe("limited_evidence");
  expect(search.mock.calls.length - callsBefore).toBe(1);
  expect(reportGraphError.mock.calls.length).toBe(errorsBefore);
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
  expect(saved.values.relevantPostings).toHaveLength(1);
  expect(saved.values.searchProgress.searchAttempts).toBe(1);
});

it("accepts a hiring request and returns normalized input", async () => {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: " Data Analyst ",
      location: " Bangalore ",
      currency: "inr",
    }),
  });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({
    threadId: expect.any(String),
    status: "limited_evidence",
    request: { role: "Data Analyst", location: "Bangalore", currency: "INR" },
    questions: [],
    searchPlan: {
      country: "in",
      titleVariants: ["Data Analyst"],
      location: "Bangalore",
      postedWithinDays: 30,
      targetPostings: 100,
    },
    searchResponse: searchPage,
    searchDecision: expect.objectContaining({ targetMet: false }),
    evidenceCounts: { retrieved: 0, relevant: 0, excluded: 0 },
    brief: expect.objectContaining({
      statistics: expect.objectContaining({ sampleSize: 0 }),
      sources: [],
    }),
    markdown: expect.stringContaining("No relevant sources."),
  });
});

it("returns clarification questions and saves the run under its thread ID", async () => {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Engineer", location: "Texas" }),
  });
  expect(response.status).toBe(201);
  const body = await response.json();
  expect(body).toMatchObject({
    threadId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    status: "awaiting_clarification",
    questions: ["Which discipline?", "Which city?"],
    searchPlan: null,
    searchResponse: null,
    brief: null,
    markdown: null,
  });
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
  expect(saved.values.request).toEqual({ role: "Engineer", location: "Texas" });
  expect(saved.next).toEqual(["clarify"]);
});

it("returns field errors for an invalid hiring request", async () => {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Engineer" }),
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: "INVALID_REQUEST",
    issues: [{ field: "location", message: expect.any(String) }],
  });
});

it("returns JSON for malformed JSON input", async () => {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: '{"role":',
  });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "INVALID_JSON" });
});

it("rejects oversized request bodies", async () => {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "a".repeat(110_000), location: "Texas" }),
  });
  expect(response.status).toBe(413);
  expect(await response.json()).toEqual({ error: "PAYLOAD_TOO_LARGE" });
});

async function startRequest(role = "Engineer") {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, location: "Texas" }),
  });
  return response.json();
}

function resumeRequest(threadId: string, body: unknown) {
  return fetch(`${baseUrl}/requests/${threadId}/resume`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

it("resumes the existing thread and preserves its clarification history", async () => {
  const started = await startRequest();
  const response = await resumeRequest(started.threadId, {
    answer: "Software engineer in Austin",
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    threadId: started.threadId,
    status: "limited_evidence",
    questions: [],
    searchPlan: {
      country: "us",
      titleVariants: ["Software Engineer"],
      location: "Austin, Texas",
      postedWithinDays: 30,
      targetPostings: 100,
    },
    searchResponse: searchPage,
    brief: expect.objectContaining({
      scope: { role: "Software Engineer", location: "Austin, Texas", country: "us" },
      runNotes: expect.objectContaining({
        clarificationHistory: [{
          questions: ["Which discipline?", "Which city?"],
          answer: "Software engineer in Austin",
        }],
      }),
    }),
    markdown: expect.stringContaining("Software Engineer"),
  });
  const saved = await graph.getState({
    configurable: { thread_id: started.threadId },
  });
  expect(saved.values.clarificationAttempts).toBe(1);
  expect(saved.values.clarificationHistory).toEqual([
    {
      questions: ["Which discipline?", "Which city?"],
      answer: "Software engineer in Austin",
    },
  ]);
});

it("rejects invalid answers without consuming the paused run", async () => {
  const started = await startRequest();
  for (const body of [
    {},
    { answer: " " },
    { answer: 42 },
    { answer: "a".repeat(2001) },
  ]) {
    const response = await resumeRequest(started.threadId, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "INVALID_REQUEST" });
  }
  const response = await resumeRequest(started.threadId, {
    answer: "Software engineer in Austin",
  });
  expect(response.status).toBe(200);
  expect((await response.json()).status).toBe("limited_evidence");
});

it("returns 404 for a thread that does not exist", async () => {
  const response = await resumeRequest(crypto.randomUUID(), {
    answer: "Austin",
  });
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "THREAD_NOT_FOUND" });
});

it("returns 409 when a thread is not waiting for clarification", async () => {
  const started = await startRequest("Data Analyst");
  const response = await resumeRequest(started.threadId, { answer: "Austin" });
  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: "THREAD_NOT_PAUSED" });
});

it("asks again for vague answers, then reports the clarification limit", async () => {
  const started = await startRequest();
  const first = await resumeRequest(started.threadId, { answer: "Any" });
  expect((await first.json()).status).toBe("awaiting_clarification");
  const second = await resumeRequest(started.threadId, { answer: "Not sure" });
  expect(second.status).toBe(200);
  expect(await second.json()).toMatchObject({
    threadId: started.threadId,
    status: "needs_information",
    brief: null,
    markdown: null,
  });
});

it("returns limited evidence normally when its configured call budget is spent", async () => {
  const page = {
    count: 1000,
    results: Array.from({ length: 50 }, (_, index) => ({
      id: String(index),
      title: "Data Analyst",
      description: "SQL",
      created: "2026-12-12",
    })),
  };
  search.mockResolvedValueOnce(page).mockResolvedValueOnce(page);
  const callsBefore = search.mock.calls.length;
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
  });
  const body = await response.json();

  expect(response.status).toBe(201);
  expect(body).toMatchObject({
    status: "limited_evidence",
    searchDecision: {
      action: "analyse",
      reason: "call_budget_reached",
      targetMet: false,
    },
    evidenceCounts: { retrieved: 50, relevant: 50, excluded: 0 },
  });
  expect(body.searchError).toBeUndefined();
  expect(marketBriefSchema.parse(body.brief).statistics.sampleSize).toBe(50);
  expect(body.markdown).toBe(renderBrief(body.brief).markdown);
  expect(search.mock.calls.length - callsBefore).toBe(2);
  expect(
    (await graph.getState({ configurable: { thread_id: body.threadId } })).next,
  ).toEqual([]);
});

it("returns search_completed when the relevant target is reached within budget", async () => {
  const pages = [0, 50].map((offset) => ({
    count: 100,
    results: Array.from({ length: 50 }, (_, index) => ({
      id: String(offset + index),
      title: "Data Analyst",
      description: "SQL",
      created: "2026-12-12",
    })),
  }));
  search.mockResolvedValueOnce(pages[0]).mockResolvedValueOnce(pages[1]);
  const response = await fetch(`${baseUrl}/requests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
  });
  const body = await response.json();
  expect(response.status).toBe(201);
  expect(body).toMatchObject({
    status: "search_completed",
    evidenceCounts: { retrieved: 100, relevant: 100, excluded: 0 },
    searchDecision: {
      action: "analyse",
      reason: "target_reached",
      targetMet: true,
    },
  });
  expect(marketBriefSchema.parse(body.brief).runNotes.targetMet).toBe(true);
  expect(body.markdown).toBe(renderBrief(body.brief).markdown);
  expect(body.brief).toEqual((await graph.getState({
    configurable: { thread_id: body.threadId },
  })).values.brief);
});

it("resumes an ambiguous request into postings and terminates with its original budget", async () => {
  const callsBefore = search.mock.calls.length;
  const started = await startRequest();
  expect(started.status).toBe("awaiting_clarification");
  expect(search.mock.calls.length).toBe(callsBefore);
  const pages = [0, 50].map((offset) => ({
    count: 1000,
    results: Array.from({ length: 50 }, (_, index) => ({
      id: String(offset + index),
      title: "Software Engineer",
      description: "TypeScript",
      created: "2026-12-12",
    })),
  }));
  search.mockResolvedValueOnce(pages[0]).mockResolvedValueOnce(pages[1]);
  const response = await resumeRequest(started.threadId, {
    answer: "Software engineer in Austin",
  });
  const body = await response.json();
  expect(response.status).toBe(200);
  expect(body.status).toBe("search_completed");
  expect(body.threadId).toBe(started.threadId);
  expect(body.evidenceCounts.retrieved).toBe(100);
  expect(search.mock.calls.length - callsBefore).toBe(2);
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
  expect(saved.values.maxSearchCalls).toBe(2);
  expect(saved.values.searchProgress.searchAttempts).toBe(2);
  expect(saved.values.searchPlan.location).toBe("Austin, Texas");
  expect(body.brief).toEqual(saved.values.brief);
  expect(body.markdown).toBe(renderBrief(body.brief).markdown);
  expect(saved.next).toEqual([]);
});

it("does not expose malformed brief output and retains the analysis checkpoint", async () => {
  search.mockResolvedValueOnce({
    count: 1,
    results: [{ id: "brief-failure", title: "Data Analyst", description: "SQL", created: "2026-12-12" }],
  });
  const callsBefore = search.mock.calls.length;
  failBrief = true;
  try {
    const response = await fetch(`${baseUrl}/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "Data Analyst", location: "Bangalore" }),
    });
    const body = await response.json();
    expect(response.status).toBe(500);
    expect(body).toEqual({ error: "INTERNAL_ERROR", threadId: expect.any(String) });
    expect(JSON.stringify(body)).not.toContain("test-secret-key");
    const saved = await graph.getState({ configurable: { thread_id: body.threadId } });
    expect(saved.next).toEqual(["generateBrief"]);
    expect(saved.values.marketStats.sampleSize).toBe(1);
    expect(saved.values.brief).toBeNull();
    expect(search.mock.calls.length - callsBefore).toBe(1);
    expect(reportGraphError.mock.calls.at(-1)![0].error.name).toBe("BriefGenerationError");
  } finally {
    failBrief = false;
  }
});

it.each([0, 5, 1.5])(
  "rejects invalid server call budget %j before starting a run",
  (budget) => {
    expect(() => createApp(graph, undefined, budget)).toThrow();
  },
);
