import { Command } from "@langchain/langgraph";
import { afterEach, expect, it, vi } from "vitest";
import { createScoutGraph } from "../src/agent/graph.js";
import { createModel } from "../src/agent/model.js";
import { AdzunaApiError } from "../src/jobs/adzuna-client.js";
import { marketBriefSchema } from "../src/agent/brief-schema.js";
import type { SourceExcerpt } from "../src/agent/source-excerpts.js";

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
  extraVariants: string[] = [],
  invalidSkills = false,
  invalidBrief = false,
) {
  let calls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: unknown, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      const input = JSON.parse(body.messages.at(-1).content);
      if (body.response_format?.json_schema.name === "brief_narrative") {
        return Response.json({
          id: "brief-test", object: "chat.completion", created: 0,
          model: "openai/gpt-oss-120b",
          choices: [{
            index: 0, finish_reason: "stop",
            message: {
              role: "assistant",
              content: JSON.stringify({
                summary: invalidBrief ? ["Invalid"] : [
                  "The retrieved adverts provide a sample of hiring activity for the agreed scope.",
                  "Findings are limited by snippet coverage and the available pay evidence.",
                ],
              }),
            },
          }],
        });
      }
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
      if (body.response_format.json_schema.name === "posting_skills") {
        return Response.json({
          id: "skills-test",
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
                  postings: invalidSkills
                    ? []
                    : input.postings.map(
                        (posting: { id: string; excerpts: SourceExcerpt[] }) => ({
                          id: posting.id,
                          skills: posting.excerpts.some(excerpt => excerpt.text.includes("SQL"))
                            ? [{ name: "SQL", evidenceId: posting.excerpts.find(excerpt => excerpt.text.includes("SQL"))!.id }]
                            : [],
                        }),
                      ),
                }),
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
                    (posting: { id: string; title: string; excerpts: SourceExcerpt[] }) => ({
                      id: posting.id,
                      relevant: posting.title !== "Sales Manager",
                      basis: posting.title === "Sales Manager" ? "none" : "description",
                      evidenceId: posting.title === "Sales Manager" ? null : posting.excerpts[0]!.id,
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
                        ...extraVariants,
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
        salaryCurrency: null,
        salaryPeriod: null,
      },
    ],
    relevantPostings: [expect.objectContaining({ id: "job-1", country: "in" })],
    excludedPostings: [],
    postingSkills: [
      { id: "job-1", skills: [{ name: "SQL", evidence: "SQL and Excel" }] },
    ],
    skillFrequencies: [
      {
        name: "SQL",
        postingCount: 1,
        postingPercentage: 100,
        postingIds: ["job-1"],
      },
    ],
    skillInputTruncatedIds: [],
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
      triedQueries: ["Data Analyst"],
    },
    searchDecision: {
      action: "analyse",
      reason: "searches_exhausted",
      targetMet: false,
      nextPage: null,
    },
    searchError: null,
    maxSearchCalls: 4,
    marketStats: expect.objectContaining({
      sampleSize: 1,
      asOf: expect.any(String),
      employers: expect.objectContaining({ unknownPostingCount: 1 }),
    }),
    brief: expect.objectContaining({
      statistics: expect.objectContaining({ sampleSize: 1 }),
      recommendations: expect.objectContaining({ salaryBand: null }),
    }),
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
  expect(saved.values.postingSkills).toEqual(result.postingSkills);
  expect(saved.values.skillFrequencies).toEqual(result.skillFrequencies);
  expect(saved.values.marketStats).toEqual(result.marketStats);
  expect(marketBriefSchema.parse(result.brief)).toEqual(result.brief);
  expect(saved.values.brief).toEqual(result.brief);
  expect(saved.values.skillInputTruncatedIds).toEqual([]);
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
  expect(result.marketStats).toBeNull();
  expect(result.brief).toBeNull();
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
  expect(result.brief?.scope).toEqual({
    role: "Software Engineer", location: "Austin, Texas", country: "us",
  });
  expect(result.brief?.runNotes.clarificationHistory).toEqual(result.clarificationHistory);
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
  expect(result.brief?.statistics.sampleSize).toBe(0);
  expect(result.brief?.sources).toEqual([]);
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
  expect(result.brief).toBeNull();
  expect(result.searchProgress.searchAttempts).toBe(1);
  expect(result.searchDecision).toBeNull();
  expect(result.postings).toEqual([]);
  expect(search).toHaveBeenCalledTimes(1);
  const saved = await graph.getState(config);
  expect(saved.values.searchResponse).toBeNull();
  expect(saved.values.searchProgress.searchAttempts).toBe(1);
  expect(saved.values.searchError).toEqual(result.searchError);
});

it("fetches page two with the same query and stops after reaching the unique target", async () => {
  const page = {
    count: 212,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const secondPage = {
    ...page,
    results: page.results.map((posting, index) => ({
      ...posting,
      id: `job-${index + 50}`,
    })),
  };
  const search = vi
    .fn()
    .mockResolvedValueOnce(page)
    .mockResolvedValueOnce(secondPage);
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "more-evidence-needed" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(result.relevantPostings).toHaveLength(100);
  expect(result.searchDecision).toEqual({
    action: "analyse",
    reason: "target_reached",
    targetMet: true,
    nextPage: null,
  });
  expect(result.searchProgress.searchAttempts).toBe(2);
  expect(result.searchProgress.lastSearch?.page).toBe(2);
  expect(search).toHaveBeenCalledTimes(2);
  expect(search.mock.calls[1][0]).toEqual({
    ...search.mock.calls[0][0],
    page: 2,
  });
  const classifiedIds = vi.mocked(fetch).mock.calls.flatMap(([, init]) => {
    const body = JSON.parse(String(init?.body));
    if (body.response_format?.json_schema.name !== "posting_relevance")
      return [];
    return JSON.parse(body.messages.at(-1).content).postings.map(
      (posting: { id: string }) => posting.id,
    );
  });
  expect(classifiedIds).toHaveLength(100);
  expect(new Set(classifiedIds).size).toBe(100);
  expect(result.searchResponse).toEqual(secondPage);
  const saved = await graph.getState(config);
  expect(saved.values.searchDecision).toEqual(result.searchDecision);
  expect(saved.values.postings).toHaveLength(100);
  expect(saved.values.postingSkills).toHaveLength(100);
  expect(result.brief?.runNotes.targetMet).toBe(true);
  expect(result.brief?.statistics.sampleSize).toBe(100);
  const modelRequests = vi
    .mocked(fetch)
    .mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
  const names = modelRequests.map(
    (body) => body.response_format?.json_schema.name,
  );
  expect(names.indexOf("posting_skills")).toBeGreaterThan(
    names.lastIndexOf("posting_relevance"),
  );
  expect(names.indexOf("brief_narrative")).toBeGreaterThan(names.lastIndexOf("posting_skills"));
  const extractedIds = modelRequests
    .filter(
      (body) => body.response_format?.json_schema.name === "posting_skills",
    )
    .flatMap((body) =>
      JSON.parse(body.messages.at(-1).content).postings.map(
        (posting: { id: string }) => posting.id,
      ),
    );
  expect(extractedIds).toHaveLength(100);
  expect(new Set(extractedIds).size).toBe(100);
});

it("checkpoints skill truncation flags without altering original posting descriptions", async () => {
  const description = "SQL " + "a".repeat(1500);
  const search = vi.fn().mockResolvedValue({
    count: 1,
    results: [{ ...searchPage.results[0], id: "long-job", description }],
  });
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "skill-description-limit" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );
  expect(result.postings[0].description).toBe(description);
  expect(result.postingSkills).toEqual([
    {
      id: "long-job",
      skills: [{ name: "SQL", evidence: description.slice(0, 160) }],
    },
  ]);
  expect(result.skillInputTruncatedIds).toEqual(["long-job"]);
  expect((await graph.getState(config)).values.skillInputTruncatedIds).toEqual([
    "long-job",
  ]);
});

it("does not invoke skill extraction when every posting was excluded", async () => {
  const search = vi.fn().mockResolvedValue({
    count: 1,
    results: [{ ...searchPage.results[0], title: "Sales Manager" }],
  });
  const graph = graphWithResponse(true, [], false, search);
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    { configurable: { thread_id: "no-relevant-skills" } },
  );
  expect(result.relevantPostings).toEqual([]);
  expect(result.postingSkills).toEqual([]);
  expect(result.marketStats?.sampleSize).toBe(0);
  expect(result.marketStats?.employers.top).toEqual([]);
  expect(result.marketStats?.salaries.groups).toEqual([]);
  const skillCalls = vi
    .mocked(fetch)
    .mock.calls.filter(
      ([, init]) =>
        JSON.parse(String(init?.body)).response_format?.json_schema.name ===
        "posting_skills",
    );
  expect(skillCalls).toHaveLength(0);
});

it("checkpoints posting-level skill percentages including relevant ads with no visible skills", async () => {
  const search = vi.fn().mockResolvedValue({
    count: 2,
    results: [
      { ...searchPage.results[0], id: "with-skill" },
      {
        ...searchPage.results[0],
        id: "no-skill",
        description: "Support business reporting.",
      },
    ],
  });
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "skill-mention-percentage" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(result.relevantPostings).toHaveLength(2);
  expect(result.skillFrequencies).toEqual([
    {
      name: "SQL",
      postingCount: 1,
      postingPercentage: 50,
      postingIds: ["with-skill"],
    },
  ]);
  const saved = await graph.getState(config);
  expect(saved.values.skillFrequencies).toEqual(result.skillFrequencies);
  expect(
    saved.values.postingSkills.find((posting) => posting.id === "no-skill")
      ?.skills,
  ).toEqual([]);
});

it("preserves evidence when skill output remains invalid and does not refetch jobs", async () => {
  const search = vi.fn().mockResolvedValue(searchPage);
  const graph = graphWithResponse(true, [], false, search, [], true);
  const config = { configurable: { thread_id: "invalid-skill-output" } };
  await expect(
    graph.invoke(
      { request: { role: "Data Analyst", location: "Bangalore" } },
      config,
    ),
  ).rejects.toThrow("Invalid skill extraction");
  const saved = await graph.getState(config);
  expect(saved.next).toEqual(["extractSkills"]);
  expect(saved.values.postings).toHaveLength(1);
  expect(saved.values.relevantPostings).toHaveLength(1);
  expect(saved.values.postingSkills).toEqual([]);
  expect(saved.values.marketStats).toBeNull();
  expect(search).toHaveBeenCalledTimes(1);
});

it("keeps computed evidence checkpointed when brief generation fails", async () => {
  const search = vi.fn().mockResolvedValue(searchPage);
  const graph = graphWithResponse(true, [], false, search, [], false, true);
  const config = { configurable: { thread_id: "invalid-brief" } };
  await expect(graph.invoke({
    request: { role: "Data Analyst", location: "Bangalore" },
  }, config)).rejects.toThrow("Invalid brief narrative");
  const saved = await graph.getState(config);
  expect(saved.next).toEqual(["generateBrief"]);
  expect(saved.values.marketStats.sampleSize).toBe(1);
  expect(saved.values.skillFrequencies).toHaveLength(1);
  expect(saved.values.brief).toBeNull();
  expect(search).toHaveBeenCalledTimes(1);
});

it("calculates and checkpoints market statistics from relevant postings only", async () => {
  const search = vi.fn().mockResolvedValue({
    count: 3,
    results: [
      {
        ...searchPage.results[0],
        id: "disclosed",
        company: { display_name: "Acme" },
        salary_min: 50000,
        salary_is_predicted: "0",
      },
      {
        ...searchPage.results[0],
        id: "predicted",
        company: { display_name: "ACME" },
        salary_max: 60000,
        salary_is_predicted: "1",
      },
      {
        ...searchPage.results[0],
        id: "excluded",
        title: "Sales Manager",
        company: { display_name: "Unrelated employer" },
      },
    ],
  });
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "relevant-market-stats" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );
  expect(result.postings).toHaveLength(3);
  expect(result.relevantPostings).toHaveLength(2);
  expect(result.skillFrequencies[0]?.postingCount).toBe(2);
  expect(result.marketStats).toMatchObject({
    sampleSize: 2,
    employers: {
      distinctEmployerCount: 1,
      knownPostingCount: 2,
      top: [
        {
          name: "Acme",
          postingCount: 2,
          postingIds: ["disclosed", "predicted"],
        },
      ],
    },
    salaries: {
      disclosedPostingCount: 1,
      disclosurePercentage: 50,
      comparablePostingCount: 0,
      excluded: { predicted: 1, unknownContext: 1 },
      groups: [],
    },
  });
  expect(Number.isFinite(Date.parse(result.marketStats!.asOf))).toBe(true);
  const saved = await graph.getState(config);
  expect(saved.values.marketStats).toEqual(result.marketStats);
  expect(saved.next).toEqual([]);
  expect(search).toHaveBeenCalledTimes(1);
});

it("deduplicates overlapping pages and preserves the first copy", async () => {
  const firstPage = {
    count: 52,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const secondPage = {
    count: 52,
    results: [
      { ...firstPage.results[0], title: "Changed duplicate" },
      { ...firstPage.results[0], id: "new-job" },
    ],
  };
  const search = vi
    .fn()
    .mockResolvedValueOnce(firstPage)
    .mockResolvedValueOnce(secondPage);
  const graph = graphWithResponse(true, [], false, search);
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    { configurable: { thread_id: "overlapping-pages" } },
  );

  expect(result.postings).toHaveLength(51);
  expect(result.postings[0].title).toBe("Data Analyst");
  expect(new Set(result.postings.map((posting) => posting.id)).size).toBe(51);
  expect(result.searchDecision?.reason).toBe("searches_exhausted");
  expect(search).toHaveBeenCalledTimes(2);
});

it("preserves earlier evidence when page two fails and counts the failed attempt", async () => {
  const firstPage = {
    count: 212,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const search = vi
    .fn()
    .mockResolvedValueOnce(firstPage)
    .mockRejectedValueOnce(new AdzunaApiError("HTTP_ERROR", 429));
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "page-two-failed" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(result.postings).toHaveLength(50);
  expect(result.relevantPostings).toHaveLength(50);
  expect(result.searchResponse).toEqual(firstPage);
  expect(result.searchError).toEqual({ code: "HTTP_ERROR", status: 429 });
  expect(result.searchProgress.searchAttempts).toBe(2);
  expect(search).toHaveBeenCalledTimes(2);
  expect((await graph.getState(config)).values.postings).toHaveLength(50);
});

it("stops pagination at four attempts even if duplicate pages claim more matches", async () => {
  const page = {
    count: 1000,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const search = vi.fn().mockResolvedValue(page);
  const graph = graphWithResponse(true, [], false, search);
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    { configurable: { thread_id: "pagination-budget" } },
  );

  expect(search).toHaveBeenCalledTimes(4);
  expect(result.postings).toHaveLength(50);
  expect(result.searchProgress.searchAttempts).toBe(4);
  expect(result.searchDecision).toMatchObject({
    action: "analyse",
    reason: "call_budget_reached",
    targetMet: false,
  });
});

it("ends normally at an approved two-call budget without attempting page three", async () => {
  const page = {
    count: 1000,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const search = vi.fn().mockResolvedValue(page);
  const graph = graphWithResponse(true, [], false, search);
  const config = { configurable: { thread_id: "approved-two-call-budget" } };
  const result = await graph.invoke(
    {
      request: { role: "Data Analyst", location: "Bangalore" },
      maxSearchCalls: 2,
    },
    config,
  );

  expect(search).toHaveBeenCalledTimes(2);
  expect(result.searchProgress.searchAttempts).toBe(2);
  expect(result.searchError).toBeNull();
  expect(result.searchDecision).toMatchObject({
    action: "analyse",
    reason: "call_budget_reached",
    targetMet: false,
  });
  expect((await graph.getState(config)).next).toEqual([]);
});

it("tries at most two unused title variants without changing geography or filters", async () => {
  const search = vi
    .fn()
    .mockResolvedValueOnce({
      count: 1,
      results: [{ ...searchPage.results[0], id: "first" }],
    })
    .mockResolvedValueOnce({
      count: 1,
      results: [{ ...searchPage.results[0], id: "second" }],
    })
    .mockResolvedValueOnce({
      count: 1,
      results: [{ ...searchPage.results[0], id: "third" }],
    });
  const graph = graphWithResponse(true, [], false, search, [
    "BI Analyst",
    "Reporting Analyst",
    "Analytics Specialist",
  ]);
  const config = { configurable: { thread_id: "bounded-broadening" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );

  expect(search).toHaveBeenCalledTimes(3);
  expect(search.mock.calls.map(([args]) => args.query)).toEqual([
    "Data Analyst",
    "BI Analyst",
    "Reporting Analyst",
  ]);
  for (const [args] of search.mock.calls) {
    expect(args).toMatchObject({
      country: "in",
      location: "Bangalore",
      page: 1,
      resultsPerPage: 50,
      maxDaysOld: 30,
    });
  }
  expect(result.postings).toHaveLength(3);
  expect(result.searchProgress.broadeningAttempts).toBe(2);
  expect(result.searchDecision).toMatchObject({
    action: "analyse",
    reason: "searches_exhausted",
    targetMet: false,
  });
  expect((await graph.getState(config)).next).toEqual([]);
});

it("deduplicates overlapping broadened results within the approved total budget", async () => {
  const search = vi.fn().mockResolvedValue(searchPage);
  const graph = graphWithResponse(true, [], false, search, [
    "BI Analyst",
    "Reporting Analyst",
  ]);
  const result = await graph.invoke(
    {
      request: { role: "Data Analyst", location: "Bangalore" },
      maxSearchCalls: 2,
    },
    { configurable: { thread_id: "broadening-call-budget" } },
  );
  expect(search).toHaveBeenCalledTimes(2);
  expect(result.postings).toHaveLength(1);
  expect(result.relevantPostings).toHaveLength(1);
  expect(result.searchProgress.broadeningAttempts).toBe(1);
  expect(result.searchDecision?.reason).toBe("call_budget_reached");
  expect(result.searchError).toBeNull();
});

it("ends with empty limited evidence after exhausted zero-result variants", async () => {
  const search = vi.fn().mockResolvedValue({ count: 0, results: [] });
  const graph = graphWithResponse(true, [], false, search, [
    "data analyst",
    "BI Analyst",
    "bi analyst",
  ]);
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    { configurable: { thread_id: "no-results" } },
  );
  expect(search).toHaveBeenCalledTimes(2);
  expect(result.postings).toEqual([]);
  expect(result.searchDecision?.reason).toBe("searches_exhausted");
  expect(result.searchProgress.triedQueries).toEqual([
    "Data Analyst",
    "BI Analyst",
  ]);
});

it("resumes clarification, fetches and broadens in the agreed city, then terminates", async () => {
  const search = vi.fn().mockResolvedValue({
    count: 1,
    results: [{ ...searchPage.results[0], title: "Software Engineer" }],
  });
  const graph = graphWithResponse(
    false,
    ["Which discipline?", "Which city?"],
    true,
    search,
    ["Software Developer"],
  );
  const config = { configurable: { thread_id: "clarified-search-completion" } };
  await graph.invoke(
    {
      request: { role: "Engineer", location: "Texas" },
      maxSearchCalls: 2,
    },
    config,
  );
  expect(search).not.toHaveBeenCalled();
  const result = await graph.invoke(
    new Command({ resume: "Software engineer in Austin" }),
    config,
  );

  expect(search).toHaveBeenCalledTimes(2);
  expect(search.mock.calls.map(([args]) => args.location)).toEqual([
    "Austin, Texas",
    "Austin, Texas",
  ]);
  expect(search.mock.calls.map(([args]) => args.query)).toEqual([
    "Software Engineer",
    "Software Developer",
  ]);
  expect(result.postings).toHaveLength(1);
  expect(result.clarificationHistory).toHaveLength(1);
  expect(result.searchDecision?.reason).toBe("call_budget_reached");
  expect(result.searchError).toBeNull();
  expect((await graph.getState(config)).next).toEqual([]);
});

it("preserves evidence and stops when a broadened query fails", async () => {
  const search = vi
    .fn()
    .mockResolvedValueOnce(searchPage)
    .mockRejectedValueOnce(new AdzunaApiError("HTTP_ERROR", 429));
  const graph = graphWithResponse(true, [], false, search, ["BI Analyst"]);
  const config = { configurable: { thread_id: "broadened-query-failure" } };
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    config,
  );
  expect(search).toHaveBeenCalledTimes(2);
  expect(result.postings).toHaveLength(1);
  expect(result.relevantPostings).toHaveLength(1);
  expect(result.searchProgress.searchAttempts).toBe(2);
  expect(result.searchProgress.broadeningAttempts).toBe(1);
  expect(result.searchError).toEqual({ code: "HTTP_ERROR", status: 429 });
  expect((await graph.getState(config)).next).toEqual([]);
});

it("keeps earlier postings and stops pagination when the next page is empty", async () => {
  const firstPage = {
    count: 212,
    results: Array.from({ length: 50 }, (_, index) => ({
      ...searchPage.results[0],
      id: `job-${index}`,
    })),
  };
  const search = vi
    .fn()
    .mockResolvedValueOnce(firstPage)
    .mockResolvedValueOnce({ count: 212, results: [] });
  const graph = graphWithResponse(true, [], false, search);
  const result = await graph.invoke(
    { request: { role: "Data Analyst", location: "Bangalore" } },
    { configurable: { thread_id: "empty-next-page" } },
  );

  expect(result.postings).toHaveLength(50);
  expect(result.relevantPostings).toHaveLength(50);
  expect(result.searchResponse?.results).toEqual([]);
  expect(result.searchDecision?.reason).toBe("searches_exhausted");
  expect(search).toHaveBeenCalledTimes(2);
});
