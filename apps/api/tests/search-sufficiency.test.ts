import { expect, it } from "vitest";
import {
  decideNextSearch,
  searchProgressSchema,
  getUnusedTitleVariants,
} from "../src/jobs/search-sufficiency.js";

it("initializes progress without claiming a search already happened", () => {
  expect(searchProgressSchema.parse({})).toEqual({
    lastSearch: null,
    searchAttempts: 0,
    broadeningAttempts: 0,
    triedQueries: [],
  });
});

it.each([
  { searchAttempts: -1 },
  { searchAttempts: 1.5 },
  { searchAttempts: 5 },
  { broadeningAttempts: 3 },
])("rejects invalid search progress: %j", (progress) => {
  expect(searchProgressSchema.safeParse(progress).success).toBe(false);
});

const input = {
  availableTitleVariants: 3,
  relevantCount: 40,
  targetPostings: 100,
  page: 1,
  resultsPerPage: 50,
  returnedPostings: 50,
  providerMatchCount: 212,
  searchAttempts: 1,
  broadeningAttempts: 0,
};

it("does not broaden when no unused approved title variant remains", () => {
  expect(
    decideNextSearch({
      ...input,
      returnedPostings: 0,
      availableTitleVariants: 0,
    }),
  ).toMatchObject({
    action: "analyse",
    reason: "searches_exhausted",
    targetMet: false,
  });
});

it("selects unused title variants without case-only duplicates", () => {
  expect(
    getUnusedTitleVariants(
      [
        "Data Analyst",
        "data analyst",
        "BI Analyst",
        "bi analyst",
        "Reporting Analyst",
      ],
      ["DATA ANALYST"],
    ),
  ).toEqual(["BI Analyst", "Reporting Analyst"]);
});

it("stops once the relevant target is met, regardless of the market match count", () => {
  expect(decideNextSearch({ ...input, relevantCount: 100 })).toMatchObject({
    action: "analyse",
    targetMet: true,
    nextPage: null,
  });
});

it("requests only the next page when the provider reports more matches", () => {
  expect(decideNextSearch(input)).toMatchObject({
    action: "fetch_next_page",
    targetMet: false,
    nextPage: 2,
  });
});

it("does not treat raw matches or fetched postings as relevant evidence", () => {
  expect(decideNextSearch({ ...input, relevantCount: 0 })).toMatchObject({
    action: "fetch_next_page",
    targetMet: false,
  });
});

it.each([
  { relevantCount: 0, returnedPostings: 0, providerMatchCount: 0 },
  { relevantCount: 3, returnedPostings: 5, providerMatchCount: 5 },
  { returnedPostings: 0, providerMatchCount: 212 },
  { page: 2, providerMatchCount: 100 },
])(
  "suggests broadening when the current search has no more pages: %j",
  (override) => {
    expect(decideNextSearch({ ...input, ...override })).toMatchObject({
      action: "broaden_search",
      targetMet: false,
      nextPage: null,
    });
  },
);

it("allows another page for a full page when the provider count is unknown", () => {
  expect(
    decideNextSearch({ ...input, providerMatchCount: undefined }),
  ).toMatchObject({
    action: "fetch_next_page",
    nextPage: 2,
  });
});

it("does not assume another page exists after a partial page with unknown count", () => {
  expect(
    decideNextSearch({
      ...input,
      returnedPostings: 20,
      providerMatchCount: undefined,
    }).action,
  ).toBe("broaden_search");
});

it("stops at the API-attempt budget even if more pages are available", () => {
  expect(decideNextSearch({ ...input, searchAttempts: 4 })).toMatchObject({
    action: "analyse",
    reason: "call_budget_reached",
    targetMet: false,
    nextPage: null,
  });
});

it("honors a smaller approved call budget", () => {
  expect(
    decideNextSearch({ ...input, searchAttempts: 2, maxSearchCalls: 2 }),
  ).toMatchObject({
    action: "analyse",
    reason: "call_budget_reached",
    targetMet: false,
  });
});

it("stops broadening after two exhausted broader searches", () => {
  expect(
    decideNextSearch({
      ...input,
      returnedPostings: 0,
      broadeningAttempts: 2,
    }),
  ).toMatchObject({
    action: "analyse",
    reason: "searches_exhausted",
    targetMet: false,
  });
});

it("still permits pagination after two broadenings if a page and call budget remain", () => {
  expect(
    decideNextSearch({
      ...input,
      broadeningAttempts: 2,
      searchAttempts: 3,
    }),
  ).toMatchObject({ action: "fetch_next_page", nextPage: 2 });
});
