import { describe, expect, it } from "vitest";
import { readGroqConfig, readServerConfig } from "../src/config.js";

describe("server configuration", () => {
  it("defaults to port 4000", () => {
    expect(readServerConfig({}).port).toBe(4000);
  });

  it("accepts a configured port", () => {
    expect(readServerConfig({ PORT: "4100" }).port).toBe(4100);
  });

  it.each(["", "abc", "0", "65536", "4000.5"])(
    "rejects invalid port %j",
    (port) => {
      expect(() => readServerConfig({ PORT: port })).toThrow("PORT");
    },
  );
});

describe("Groq configuration", () => {
  it("uses the selected GPT OSS model by default", () => {
    expect(readGroqConfig({ GROQ_API_KEY: "test-key" })).toEqual({
      apiKey: "test-key",
      model: "openai/gpt-oss-120b",
    });
  });

  it("accepts an explicit model", () => {
    expect(
      readGroqConfig({ GROQ_API_KEY: "test-key", GROQ_MODEL: "another-model" })
        .model,
    ).toBe("another-model");
  });

  it("rejects missing credentials without including environment values", () => {
    expect(() => readGroqConfig({ UNRELATED_SECRET: "never-print-me" })).toThrow(
      "GROQ_API_KEY",
    );
    expect(() => readGroqConfig({ UNRELATED_SECRET: "never-print-me" })).not.toThrow(
      "never-print-me",
    );
  });

  it("rejects whitespace-only credentials and model names", () => {
    expect(() => readGroqConfig({ GROQ_API_KEY: "  " })).toThrow();
    expect(() =>
      readGroqConfig({ GROQ_API_KEY: "test-key", GROQ_MODEL: " " }),
    ).toThrow("GROQ_MODEL");
  });
});
