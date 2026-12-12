import { Command } from "@langchain/langgraph";
import { afterEach, expect, it, vi } from "vitest";
import { createScoutGraph } from "../src/agent/graph.js";
import { createModel } from "../src/agent/model.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";

afterEach(() => vi.unstubAllGlobals());

const searchPage = {
  count: 1,
  results: [
    {
      id: "job-1",
      title: "Data Analyst",
      description: "SQL and Excel",
      created: "2026-12-12T10:00:00Z",
    },
  ],
};

function graphWithResponse(
  isClear: boolean,
  questions: string[],
  clearOnResume = false,
  search = vi.fn().mockResolvedValue(searchPage),
) {
  let calls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const input = JSON.parse(body.messages.at(-1).content);
      if (body.tools) {
        return Response.json({
          id: "search-test",
          object: "chat.completion",
          created: 0,
          model: "openai/gpt-oss-120b",
          choices: [
            {
              index: 0,
              finish_reason: "tool_calls",
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: "call_search",
                    type: "function",
                    function: {
                      name: "search_jobs",
                      arguments: JSON.stringify({
                        country: input.country,
                        query: input.titleVariants[0],
                        location: input.location,
                        maxDaysOld: input.postedWithinDays,
                      }),
                    },
                  },
                ],
              },
            },
          ],
        });
      }
      if (body.response_format.json_schema.name === "posting_relevance") {
        return Response.json({
          id: "relevance-test",
          object: "chat.completion",
          created: 0,
          model: "openai/gpt-oss-120b",
          choices: [
            {
              index: 0,
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  decisions: input.postings.map(
                    (posting: { id: string; title: string }) => ({
                      id: posting.id,
                      relevant: posting.title !== "Sales Manager",
                      reason:
                        posting.title === "Sales Manager"
                          ? "Unrelated sales role."
                          : "Role matches.",
                    }),
                  ),
                }),
              },
            },
          ],
        });
      }
      const planning =
        body.response_format.json_schema.name === "job_search_plan";
      return Response.json({
        id: "graph-test",
        object: "chat.completion",
        created: 0,
        model: "openai/gpt-oss-120b",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify(
                planning
                  ? {
                      country:
                        input.request.location === "Bangalore" ? "in" : "us",
                      titleVariants: [
                        input.request.role === "Engineer"
                          ? "Software Engineer"
                          : input.request.role,
                      ],
                      location: input.clarificationHistory.length
                        ? "Austin, Texas"
                        : input.request.location,
                      postedWithinDays: 30,
                      targetPostings: 100,
                    }
                  : clearOnResume && calls++ > 0
                    ? { isClear: true, questions: [] }
                    : { isClear, questions },
              ),
            },
          },
        ],
      });
    }),
  );
  return createScoutGraph(
    createModel({
      apiKey: "test-key",
      model: "openai/gpt-oss-120b",
    }),
    search,
  );
}

it("runs clarity assessment and preserves initialized state", async () => {
  const search = vi.fn().mockResolvedValue(searchPage);
  const graph = graphWithResponse(true, [], false, search);
  const request = { role: "Data Analyst", location: "Bangalore" };
  const result = await graph.invoke(
    { request },
    { configurable: { thread_id: "clear" } },
  );

  expect(result).toEqual({
    request,
    clarity: "clear",
    questions: [],
    clarificationHistory: [],
    clarificationAttempts: 0,
    searchPlan: {
      country: "in",
      titleVariants: ["Data Analyst"],
      location: "Bangalore",
      postedWithinDays: 30,
      targetPostings: 100,
    },
    searchResponse: searchPage,
    postings: [
      {
        source: "adzuna",
        id: "job-1",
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
      },
    ],
    relevantPostings: [expect.objectContaining({ id: "job-1", country: "in" })],
    excludedPostings: [],
    searchProgress: {
      lastSearch: {
        country: "in",
        query: "Data Analyst",
        location: "Bangalore",
        page: 1,
        resultsPerPage: 50,
        maxDaysOld: 30,
      },
      searchAttempts: 1,
      broadeningAttempts: 0,
    },
    searchDecision: {
      action: "broaden_search",
      reason: "current_search_exhausted",
      targetMet: false,
      nextPage: null,
    },
    searchError: null,
  });
  expect(search).toHaveBeenCalledExactlyOnceWith({
    country: "in",
    query: "Data Analyst",
    location: "Bangalore",
    page: 1,
    resultsPerPage: 50,
    maxDaysOld: 30,
  });
  const saved = await graph.getState({ configurable: { thread_id: "clear" } });
  expect(saved.values.searchResponse).toEqual(searchPage);
  expect(saved.values.postings).toEqual(result.postings);
  expect(saved.values.relevantPostings).toEqual(result.postings);
  expect(saved.values.excludedPostings).toEqual([]);
  expect(saved.values.searchProgress).toEqual(result.searchProgress);
  expect(saved.values.searchDecision).toEqual(result.searchDecision);
  expect(result.__interrupt__).toBeUndefined();
});

it("returns questions for an ambiguous request without inventing answers", async () => {
  const questions = [
    "Which engineering discipline?",
    "Which city or statewide?",
  ];
  const search = vi.fn();
  const graph = graphWithResponse(false, questions, false, search);
  const result = await graph.invoke(
    {
      request: { role: "Engineer", location: "Texas" },
    },
    { configurable: { thread_id: "ambiguous" } },
  );

  expect(result.clarity).toBe("needs_clarification");
  expect(result.questions).toEqual(questions);
  expect(result.clarificationHistory).toEqual([]);
  expect(result.clarificationAttempts).toBe(0);
  expect(result.searchPlan).toBeNull();
  expect(result.searchResponse).toBeNull();
  expect(result.postings).toEqual([]);
  expect(result.relevantPostings).toEqual([]);
  expect(result.excludedPostings).toEqual([]);
  expect(result.searchProgress.searchAttempts).toBe(0);
  expect(result.searchDecision).toBeNull();
  expect(search).not.toHaveBeenCalled();
  expect(result.__interrupt__?.[0]?.value).toEqual({
    type: "clarification",
    questions,
  });
});

it("resumes the same thread, records answers once, and reassesses", async () => {
  const questions = ["Which discipline?", "Which city?"];
  const search = vi.fn().mockResolvedValue(searchPage);
  const graph = graphWithResponse(false, questions, true, search);
  const config = { configurable: { thread_id: "resume" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    config,
  );
  expect(search).not.toHaveBeenCalled();

  const result = await graph.invoke(
    new Command({ resume: "Software engineering in Austin" }),
    config,
  );
  expect(result.clarity).toBe("clear");
  expect(result.questions).toEqual([]);
  expect(result.clarificationAttempts).toBe(1);
  expect(result.searchPlan?.location).toBe("Austin, Texas");
  expect(result.searchResponse).toEqual(searchPage);
  expect(search).toHaveBeenCalledExactlyOnceWith({
    country: "us",
    query: "Software Engineer",
    location: "Austin, Texas",
    page: 1,
    resultsPerPage: 50,
    maxDaysOld: 30,
  });
  expect(result.clarificationHistory).toEqual([
    {
      questions,
      answer: "Software engineering in Austin",
    },
  ]);
  expect(result.__interrupt__).toBeUndefined();
});

it("stops after two vague answers without claiming the request is clear", async () => {
  const graph = graphWithResponse(false, ["Which discipline?"]);
  const config = { configurable: { thread_id: "vague" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    config,
  );
  const first = await graph.invoke(new Command({ resume: "Any" }), config);
  expect(first.__interrupt__).toHaveLength(1);
  const final = await graph.invoke(new Command({ resume: "Not sure" }), config);
  expect(final.clarity).toBe("needs_clarification");
  expect(final.clarificationAttempts).toBe(2);
  expect(final.clarificationHistory).toHaveLength(2);
  expect(final.searchPlan).toBeNull();
  expect(final.__interrupt__).toBeUndefined();
});

it("allows a corrected resume after rejecting an empty answer", async () => {
  const graph = graphWithResponse(false, ["Which discipline?"], true);
  const config = { configurable: { thread_id: "invalid-answer" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    config,
  );
  await expect(
    graph.invoke(new Command({ resume: " " }), config),
  ).rejects.toThrow();
  const result = await graph.invoke(
    new Command({ resume: "Software engineering, Austin" }),
    config,
  );
  expect(result.clarity).toBe("clear");
  expect(result.clarificationAttempts).toBe(1);
});

it("keeps the state of separate threads isolated", async () => {
  const graph = graphWithResponse(false, ["Which discipline?"]);
  const first = { configurable: { thread_id: "first" } };
  const second = { configurable: { thread_id: "second" } };
  await graph.invoke(
    { request: { role: "Engineer", location: "Texas" } },
    first,
  );
  await graph.invoke(
    { request: { role: "Engineer", location: "California" } },
    second,
  );
  await graph.invoke(new Command({ resume: "Not sure" }), first);
  const untouched = await graph.getState(second);
  expect(untouched.values.request.location).toBe("California");
  expect(untouched.values.clarificationHistory).toEqual([]);
  expect(untouched.values.clarificationAttempts).toBe(0);
  expect(untouched.next).toEqual(["clarify"]);
});

it("stores an empty search page without claiming there were postings", async () => {
  const emptyPage = { count: 0, results: [] };
  const search = vi.fn().mockResolvedValue(emptyPage);
  const graph = graphWithResponse(true, [], false, search);
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    { configurable: { thread_id: "empty-search" } },
  );

  expect(result.searchResponse).toEqual(emptyPage);
  expect(result.postings).toEqual([]);
  expect(result.relevantPostings).toEqual([]);
  expect(result.excludedPostings).toEqual([]);
  expect(search).toHaveBeenCalledTimes(1);
});

it("checkpoints relevance results without removing fetched or normalized evidence", async () => {
  const mixedPage = {
    count: 2,
    results: [
      searchPage.results[0],
      { ...searchPage.results[0], id: "job-2", title: "Sales Manager" },
    ],
  };
  const search = vi.fn().mockResolvedValue(mixedPage);
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "filtered-postings" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(result.searchResponse?.results).toHaveLength(2);
  expect(result.postings).toHaveLength(2);
  expect(result.relevantPostings.map((posting) => posting.id)).toEqual([
    "job-1",
  ]);
  expect(result.excludedPostings).toEqual([
    { id: "job-2", reason: "Unrelated sales role." },
  ]);
  const saved = await graph.getState(config);
  expect(saved.values.relevantPostings).toEqual(result.relevantPostings);
  expect(saved.values.excludedPostings).toEqual(result.excludedPostings);
  expect(search).toHaveBeenCalledTimes(1);
});

it("checkpoints deduplicated postings while preserving the original search page", async () => {
  const duplicatePage = {
    count: 2,
    results: [searchPage.results[0], searchPage.results[0]],
  };
  const search = vi.fn().mockResolvedValue(duplicatePage);
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "normalized-postings" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(result.postings).toHaveLength(1);
  expect(result.postings[0]).toMatchObject({ id: "job-1", country: "in" });
  expect(result.searchResponse?.results).toHaveLength(2);
  const saved = await graph.getState(config);
  expect(saved.values.postings).toEqual(result.postings);
  expect(search).toHaveBeenCalledTimes(1);
});

it("checkpoints a failed search attempt without retrying or analysing", async () => {
  const failure = new AdzunaApiError("HTTP_ERROR", 429);
  const search = vi.fn().mockRejectedValue(failure);
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "failed-search" } };

  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );
  expect(result.searchError).toEqual({ code: "HTTP_ERROR", status: 429 });
  expect(result.searchProgress.searchAttempts).toBe(1);
  expect(result.searchDecision).toBeNull();
  expect(result.postings).toEqual([]);
  expect(search).toHaveBeenCalledTimes(1);
  const saved = await graph.getState(config);
  expect(saved.values.searchResponse).toBeNull();
  expect(saved.values.searchProgress.searchAttempts).toBe(1);
  expect(saved.values.searchError).toEqual(result.searchError);
});

it("records a next-page decision without making another API attempt yet", async () => {
  const page = {
    count: 212,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const search = vi.fn().mockResolvedValue(page);
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "more-evidence-needed" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(result.relevantPostings).toHaveLength(50);
  expect(result.searchDecision).toEqual({
    action: "fetch_next_page",
    reason: "more_pages_available",
    targetMet: false,
    nextPage: 2,
  });
  expect(result.searchProgress.searchAttempts).toBe(1);
  expect(search).toHaveBeenCalledTimes(1);
  const saved = await graph.getState(config);
  expect(saved.values.searchDecision).toEqual(result.searchDecision);
});
