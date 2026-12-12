import { expect, it } from "vitest";
import { serializeRedactedFixture } from "../src/scripts/redact-fixture.js";

it("redacts the application ID in Adzuna attribution without losing the posting", () => {
  const fixture = {
    response: {
      results: [
        {
          id: "job-123",
          title: "Data Analyst",
          redirect_url:
            "https://www.adzuna.in/details/job-123?utm_source=test-app-id",
        },
      ],
    },
  };
  const serialized = serializeRedactedFixture(fixture, ["test-app-id"]);
  const result = JSON.parse(serialized);

  expect(serialized).not.toContain("test-app-id");
  expect(result.response.results[0].id).toBe("job-123");
  expect(result.response.results[0].redirect_url).toBe(
    "https://www.adzuna.in/details/job-123?utm_source=[REDACTED]",
  );
  expect(fixture.response.results[0].redirect_url).toContain("test-app-id");
});

it("redacts raw, URL-encoded, and JSON-escaped credential values", () => {
  const key = 'private/key with "quotes"';
  const fixture = {
    app_key: key,
    url: `https://example.com/?app_key=${encodeURIComponent(key)}`,
    form: new URLSearchParams({ app_key: key }).toString(),
  };
  const result = JSON.parse(serializeRedactedFixture(fixture, [key, ""]));

  expect(result).toEqual({
    app_key: "[REDACTED]",
    url: "https://example.com/?app_key=[REDACTED]",
    form: "app_key=[REDACTED]",
  });
});

it("redacts longer overlapping values first and keeps normal data intact", () => {
  const result = JSON.parse(
    serializeRedactedFixture(
      { credentials: ["test-key", "test-key-long"], count: 50, results: [] },
      ["test-key", "test-key-long"],
    ),
  );
  expect(result).toEqual({
    credentials: ["[REDACTED]", "[REDACTED]"],
    count: 50,
    results: [],
  });
});

it("does not corrupt numeric fields when a credential contains digits only", () => {
  expect(
    JSON.parse(
      serializeRedactedFixture({ count: 50, applicationId: "50" }, ["50"]),
    ),
  ).toEqual({ count: 50, applicationId: "[REDACTED]" });
});
