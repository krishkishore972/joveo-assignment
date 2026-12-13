import { expect, it } from "vitest";
import type { AdzunaJob } from "../src/jobs/adzuna-schemas.js";
import { normalizePostings } from "../src/jobs/normalize-postings.js";

const job: AdzunaJob = {
  id: "123",
  title: " Data Analyst ",
  description: " SQL and Excel ",
  created: "2026-12-12T10:00:00Z",
};

it("standardizes provider fields without inventing missing data", () => {
  expect(normalizePostings([job], "in")).toEqual([
    {
      source: "adzuna",
      id: "123",
      country: "in",
      title: "Data Analyst",
      description: "SQL and Excel",
      postedAt: "2026-12-12T10:00:00Z",
      sourceUrl: null,
      employer: null,
      location: null,
      salaryMin: null,
      salaryMax: null,
      salaryIsPredicted: null,
      salaryCurrency: null,
      salaryPeriod: null,
    },
  ]);
});

it.each([
  [0, false],
  ["0", false],
  [1, true],
  ["1", true],
  [null, null],
] as const)("normalizes predicted-salary flag %j", (flag, expected) => {
  const [posting] = normalizePostings(
    [
      {
        ...job,
        salary_min: 50000,
        salary_max: 70000,
        salary_is_predicted: flag,
        company: { display_name: " Example employer " },
        location: { display_name: " Austin, Texas " },
        redirect_url: "https://www.adzuna.com/details/123",
      },
    ],
    "us",
  );

  expect(posting).toMatchObject({
    country: "us",
    salaryMin: 50000,
    salaryMax: 70000,
    salaryIsPredicted: expected,
    employer: "Example employer",
    location: "Austin, Texas",
    sourceUrl: "https://www.adzuna.com/details/123",
  });
});

it("removes the application ID from published source links", () => {
  const [posting] = normalizePostings(
    [{
      ...job,
      redirect_url:
        "https://www.adzuna.in/details/123?utm_medium=api&utm_source=ba0123456789abcdef&utm_campaign=api",
    }],
    "in",
  );

  expect(posting?.sourceUrl).toBe(
    "https://www.adzuna.in/details/123?utm_medium=api&utm_campaign=api",
  );
});

it("keeps the first copy of an ID without merging distinct ads with the same title", () => {
  const jobs = [job, { ...job, title: "Changed copy" }, { ...job, id: "456" }];
  const postings = normalizePostings(jobs, "in");

  expect(postings.map((posting) => posting.id)).toEqual(["123", "456"]);
  expect(postings[0]?.title).toBe("Data Analyst");
  expect(jobs[0]?.title).toBe(" Data Analyst ");
});

it("preserves a single salary bound and normalizes blank optional labels", () => {
  const [posting] = normalizePostings(
    [
      {
        ...job,
        salary_min: 0,
        company: { display_name: " " },
        location: { display_name: null },
      },
    ],
    "in",
  );

  expect(posting).toMatchObject({
    salaryMin: 0,
    salaryMax: null,
    employer: null,
    location: null,
  });
});

it("returns no postings for an empty result page", () => {
  expect(normalizePostings([], "in")).toEqual([]);
});
