import { describe, expect, it } from "vitest";
import {
  readAdzunaConfig,
  readGroqConfig,
  readServerConfig,
  readWebOrigins,
} from "../src/config.js";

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

describe("Adzuna configuration", () => {
  it("reads and trims the existing credential variables", () => {
    expect(
      readAdzunaConfig({
        ADZUNA_API_ID: " test-id ",
        ADZUNA_API_KEY: " test-key ",
      }),
    ).toEqual({ appId: "test-id", appKey: "test-key" });
  });

  it.each([
    {},
    { ADZUNA_API_ID: "test-id" },
    { ADZUNA_API_KEY: "test-key" },
    { ADZUNA_API_ID: " ", ADZUNA_API_KEY: "test-key" },
    { ADZUNA_API_ID: "test-id", ADZUNA_API_KEY: "" },
  ])("rejects missing or blank credentials: %j", (env) => {
    expect(() => readAdzunaConfig(env)).toThrow(
      "Invalid environment configuration",
    );
  });

  it("reports the missing field without exposing other credentials", () => {
    expect(() => readAdzunaConfig({ ADZUNA_API_KEY: "secret-value" })).toThrow(
      "ADZUNA_API_ID",
    );
    expect(() =>
      readAdzunaConfig({ ADZUNA_API_KEY: "secret-value" }),
    ).not.toThrow("secret-value");
  });
});

describe("Browser origin configuration", () => {
  it("defaults to the local web dev server", () => {
    expect(readWebOrigins({})).toEqual(["http://localhost:3000"]);
  });

  it("normalizes comma-separated origins", () => {
    expect(
      readWebOrigins({
        WEB_ORIGIN: " https://app.example , http://localhost:3001/ ",
      }),
    ).toEqual(["https://app.example", "http://localhost:3001"]);
  });

  it("rejects values that are not http(s) origins", () => {
    expect(() => readWebOrigins({ WEB_ORIGIN: "not-a-url" })).toThrow(
      "WEB_ORIGIN",
    );
    expect(() => readWebOrigins({ WEB_ORIGIN: "ftp://app.example" })).toThrow(
      "WEB_ORIGIN",
    );
  });

  it("drops empty entries instead of failing", () => {
    expect(readWebOrigins({ WEB_ORIGIN: "https://app.example," })).toEqual([
      "https://app.example",
    ]);
  });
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
    expect(() =>
      readGroqConfig({ UNRELATED_SECRET: "never-print-me" }),
    ).toThrow("GROQ_API_KEY");
    expect(() =>
      readGroqConfig({ UNRELATED_SECRET: "never-print-me" }),
    ).not.toThrow("never-print-me");
  });

  it("rejects whitespace-only credentials and model names", () => {
    expect(() => readGroqConfig({ GROQ_API_KEY: "  " })).toThrow();
    expect(() =>
      readGroqConfig({ GROQ_API_KEY: "test-key", GROQ_MODEL: " " }),
    ).toThrow("GROQ_MODEL");
  });
});
