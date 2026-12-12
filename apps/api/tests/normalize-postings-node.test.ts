import { expect, it } from "vitest";
import { normalizePostingsNode } from "../src/agent/nodes/normalize-postings.js";

const plan = {
  country: "in" as const,
  titleVariants: ["Data Analyst"],
  location: "Bangalore",
  postedWithinDays: 30,
  targetPostings: 100,
};

it.each([
  { searchPlan: null, searchResponse: { count: 0, results: [] } },
  { searchPlan: plan, searchResponse: null },
])("requires both a search plan and a response", (state) => {
  expect(() => normalizePostingsNode(state)).toThrow(
    "A search plan and response are required before normalization",
  );
});
