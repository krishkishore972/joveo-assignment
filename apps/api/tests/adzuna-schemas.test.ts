import { expect, it } from "vitest";
import {
  adzunaSearchInputSchema,
  adzunaSearchResponseSchema,
} from "../src/jobs/adzuna-schemas.js";

it("validates search input and supplies pagination defaults", () => {
  expect(
    adzunaSearchInputSchema.parse({
      country: "in",
      query: " Data Analyst ",
      location: " Bangalore ",
    }),
  ).toEqual({
    country: "in",
    query: "Data Analyst",
    location: "Bangalore",
    page: 1,
    resultsPerPage: 50,
    maxDaysOld: 30,
  });
});

it.each([
  { country: "xx" },
  { country: undefined },
  { query: " " },
  { location: "" },
  { page: 0 },
  { page: 1.5 },
  { resultsPerPage: 51 },
  { maxDaysOld: 0 },
  { appKey: "credentials-do-not-belong-in-tool-input" },
])("rejects invalid search arguments: %j", (override) => {
  expect(
    adzunaSearchInputSchema.safeParse({
      country: "us",
      query: "Software Engineer",
      location: "Austin",
      ...override,
    }).success,
  ).toBe(false);
});

const job = {
  id: "123",
  title: "Data Analyst",
  description: "SQL and Excel",
  created: "2026-12-12T10:00:00Z",
};

it("accepts a result with missing optional fields and provider metadata", () => {
  const result = adzunaSearchResponseSchema.parse({
    __CLASS__: "Adzuna::API::Response::JobSearchResults",
    count: 500,
    results: [job],
  });
  expect(result.count).toBe(500);
  expect(result.results).toEqual([job]);
});

it.each([0, 1, "0", "1"])("accepts predicted-salary flag %j", (flag) => {
  const result = adzunaSearchResponseSchema.parse({
    results: [
      {
        ...job,
        salary_min: 50000,
        salary_max: 70000,
        salary_is_predicted: flag,
        company: { display_name: "Example employer" },
        location: {
          display_name: "Austin, Texas",
          area: ["US", "Texas", "Austin"],
        },
        redirect_url: "https://www.adzuna.com/land/ad/123",
      },
    ],
  });
  expect(result.results[0]?.salary_is_predicted).toBe(flag);
});

it("accepts null optional fields without inventing salary data", () => {
  const result = adzunaSearchResponseSchema.parse({
    results: [{ ...job, salary_min: null, salary_max: null, company: null }],
  });
  expect(result.results[0]?.salary_min).toBeNull();
  expect(result.results[0]?.company).toBeNull();
});

it("accepts an empty page", () => {
  expect(adzunaSearchResponseSchema.parse({ count: 0, results: [] })).toEqual({
    count: 0,
    results: [],
  });
});

it("rejects an error payload instead of treating it as an empty page", () => {
  expect(
    adzunaSearchResponseSchema.safeParse({
      exception: "AUTH_FAIL",
    }).success,
  ).toBe(false);
});
