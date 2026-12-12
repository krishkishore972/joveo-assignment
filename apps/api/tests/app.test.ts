import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { ChatGroq } from "@langchain/groq";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createScoutGraph } from "../src/agent/graph.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";

const searchPage = { count: 0, results: [] };
const search = vi.fn().mockResolvedValue(searchPage);

const graph = createScoutGraph(
  new ChatGroq({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
    fetch: async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const input = JSON.parse(body.messages.at(-1).content);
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
const app = createApp(graph);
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
  });
  expect(search.mock.calls.length - callsBefore).toBe(1);
  const saved = await graph.getState({
    configurable: { thread_id: body.threadId },
  });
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
    status: "search_completed",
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
    status: "search_completed",
    questions: [],
    searchPlan: {
      country: "us",
      titleVariants: ["Software Engineer"],
      location: "Austin, Texas",
      postedWithinDays: 30,
      targetPostings: 100,
    },
    searchResponse: searchPage,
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
  expect((await response.json()).status).toBe("search_completed");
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
  });
});
