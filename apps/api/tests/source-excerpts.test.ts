import { expect, it } from "vitest";
import { createSourceExcerpts } from "../src/agent/source-excerpts.js";

it("creates stable, posting-scoped IDs for exact contiguous source text", () => {
  const text = "Build SQL-based reports, and maintain dashboards… Preserve punctuation.";
  const excerpts = createSourceExcerpts("job-1", text);
  expect(excerpts).toEqual([{ id: "job-1:description:0", text }]);
  expect(createSourceExcerpts("job-1", text)).toEqual(excerpts);
  expect(createSourceExcerpts("job-2", text)[0]!.id).not.toBe(excerpts[0]!.id);
  expect(createSourceExcerpts("job-1", " \n\t")).toEqual([]);
});

it("bounds quotations at 160 characters without losing skills across chunk boundaries", () => {
  const text = "x".repeat(145) + " End-to-End (E2E) Testing " + "y".repeat(230);
  const excerpts = createSourceExcerpts("job", text);
  expect(excerpts.every(excerpt => excerpt.text.length <= 160 && text.includes(excerpt.text))).toBe(true);
  expect(excerpts.some(excerpt => excerpt.text.includes("End-to-End (E2E) Testing"))).toBe(true);
  expect(excerpts.at(-1)!.text.endsWith("y".repeat(20))).toBe(true);
  expect(new Set(excerpts.map(excerpt => excerpt.id)).size).toBe(excerpts.length);
});
