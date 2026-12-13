import { tool } from "@langchain/core/tools";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { createModel } from "../src/agent/model.js";

afterEach(() => vi.unstubAllGlobals());

it("sends the configured model and exposes tool calls", async () => {
  const transport = vi.fn(async () => Response.json({
    id: "test-completion",
    object: "chat.completion",
    created: 0,
    model: "openai/gpt-oss-120b",
    choices: [{
      index: 0,
      finish_reason: "tool_calls",
      message: {
        role: "assistant",
        content: null,
        tool_calls: [{
          id: "call_test",
          type: "function",
          function: { name: "search_jobs", arguments: '{"role":"Data Analyst"}' },
        }],
      },
    }],
  }));
  vi.stubGlobal("fetch", transport);
  const search = tool(async ({ role }) => role, {
    name: "search_jobs",
    description: "Search job postings for a role",
    schema: z.object({ role: z.string() }),
  });

  const response = await createModel({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
  }).bindTools([search]).invoke("Find Data Analyst postings.");

  expect(response.tool_calls).toEqual([{
    id: "call_test",
    name: "search_jobs",
    args: { role: "Data Analyst" },
    type: "tool_call",
  }]);
  const request = transport.mock.calls[0] as unknown as [unknown, RequestInit];
  const body = JSON.parse(String(request[1].body));
  expect(body.model).toBe("openai/gpt-oss-120b");
  expect(body.tools[0].function.name).toBe("search_jobs");
  expect(body.response_format).toBeUndefined();
  expect(body.max_completion_tokens).toBe(4096);
});

it("uses strict JSON schema without search tools for structured output", async () => {
  const transport = vi.fn(async () => Response.json({
    id: "test-completion",
    object: "chat.completion",
    created: 0,
    model: "openai/gpt-oss-120b",
    choices: [{
      index: 0,
      finish_reason: "stop",
      message: { role: "assistant", content: '{"role":"Data Analyst"}' },
    }],
  }));
  vi.stubGlobal("fetch", transport);
  const schema = z.object({ role: z.string() });
  const result = await createModel({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
  }).withStructuredOutput(schema, {
    name: "hiring_request",
    method: "jsonSchema",
  }).invoke("Extract the role: Data Analyst");

  expect(result).toEqual({ role: "Data Analyst" });
  const request = transport.mock.calls[0] as unknown as [unknown, RequestInit];
  const body = JSON.parse(String(request[1].body));
  expect(body.response_format.type).toBe("json_schema");
  expect(body.response_format.json_schema.strict).toBe(true);
  expect(body.tools).toBeUndefined();
});
