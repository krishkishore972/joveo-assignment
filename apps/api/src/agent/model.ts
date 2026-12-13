import { ChatGroq } from "@langchain/groq";
import { readGroqConfig } from "../config.js";

export function createModel(config = readGroqConfig()) {
  return new ChatGroq({
    apiKey: config.apiKey,
    model: config.model,
    temperature: 0,
    reasoningEffort: "low",
    maxTokens: 4096,
    timeout: 30_000,
    // Invocation-level TPM recovery avoids nested retries and the billing-link heuristic.
    maxRetries: 0,
  });
}
