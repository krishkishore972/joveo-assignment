import type { AIMessage } from "@langchain/core/messages";
import { createSearchJobsTool } from "../jobs/search-jobs-tool.js";

export async function executeSearch(
  response: AIMessage,
  searchTool = createSearchJobsTool(),
) {
  const calls = response.tool_calls ?? [];
  if (response.invalid_tool_calls?.length || calls.length !== 1) {
    throw new Error("Expected exactly one valid search_jobs tool call");
  }

  const call = calls[0]!;
  if (call.name !== searchTool.name) {
    throw new Error("Expected a search_jobs tool call");
  }

  const input = searchTool.schema.parse(call.args);
  return searchTool.invoke(input);
}
