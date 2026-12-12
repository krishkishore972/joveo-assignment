import { ChatGroq } from "@langchain/groq";
import { expect, it, vi } from "vitest";
import { createSearchModel } from "../src/agent/search-model.js";
import { createSearchJobsTool } from "../src/jobs/search-jobs-tool.js";

it("exposes the real jobs tool to the model without executing the search", async () => {
  const args = { country: "in", query: "Data Analyst", location: "Bangalore" };
  const transport = vi.fn(async () =>
    Response.json({
      id: "test-completion",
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
                  arguments: JSON.stringify(args),
                },
              },
            ],
          },
        },
      ],
    }),
  );
  const model = new ChatGroq({
    apiKey: "test-key",
    model: "openai/gpt-oss-120b",
    maxRetries: 0,
    fetch: transport,
  });
  const search = vi.fn().mockResolvedValue({ count: 0, results: [] });
  const searchModel = createSearchModel(model, createSearchJobsTool(search));

  const response = await searchModel.invoke(
    "Find Data Analyst jobs in Bangalore, India.",
  );

  expect(response.tool_calls).toEqual([
    {
      id: "call_search",
      name: "search_jobs",
      args,
      type: "tool_call",
    },
  ]);
  expect(search).not.toHaveBeenCalled();
  const request = transport.mock.calls[0] as unknown as [unknown, RequestInit];
  const body = JSON.parse(String(request[1].body));
  expect(body.tools[0].function.name).toBe("search_jobs");
  expect(body.tools[0].function.parameters.properties.country.enum).toContain(
    "in",
  );
  expect(body.tools[0].function.parameters.properties.appKey).toBeUndefined();
  expect(body.response_format).toBeUndefined();
});
