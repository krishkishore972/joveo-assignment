import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { createModel } from "./model.js";
import { createAssessClarityNode } from "./nodes/assess-clarity.js";
import { clarify } from "./nodes/clarify.js";
import { createPlanSearchNode } from "./nodes/plan-search.js";
import { createSearchJobsNode } from "./nodes/search-jobs.js";
import { normalizePostingsNode } from "./nodes/normalize-postings.js";
import { createFilterPostingsNode } from "./nodes/filter-postings.js";
import { checkSufficiency } from "./nodes/check-sufficiency.js";
import { createFetchNextPageNode } from "./nodes/fetch-next-page.js";
import { createBroadenSearchNode } from "./nodes/broaden-search.js";
import { createExtractSkillsNode } from "./nodes/extract-skills.js";
import { aggregateSkillsNode } from "./nodes/aggregate-skills.js";
import { marketStatisticsNode } from "./nodes/market-statistics.js";
import { createGenerateBriefNode } from "./nodes/generate-brief.js";
import { searchAdzunaPage } from "../jobs/adzuna-client.js";
import { ScoutState } from "./state.js";

export function createScoutGraph(
  model = createModel(),
  search = searchAdzunaPage,
) {
  return new StateGraph(ScoutState)
    .addNode("assessClarity", createAssessClarityNode(model))
    .addNode("clarify", clarify)
    .addNode("planSearch", createPlanSearchNode(model))
    .addNode("searchJobs", createSearchJobsNode(model, search))
    .addNode("normalizePostings", normalizePostingsNode)
    .addNode("filterPostings", createFilterPostingsNode(model))
    .addNode("checkSufficiency", checkSufficiency)
    .addNode("fetchNextPage", createFetchNextPageNode(search))
    .addNode("broadenSearch", createBroadenSearchNode(search))
    .addNode("extractSkills", createExtractSkillsNode(model))
    .addNode("aggregateSkills", aggregateSkillsNode)
    .addNode("marketStatistics", marketStatisticsNode)
    .addNode("generateBrief", createGenerateBriefNode(model))
    .addEdge(START, "assessClarity")
    .addConditionalEdges("assessClarity", (state) => {
      if (state.clarity === "clear") return "planSearch";
      return state.clarificationAttempts < 2 ? "clarify" : END;
    })
    .addEdge("clarify", "assessClarity")
    .addEdge("planSearch", "searchJobs")
    .addConditionalEdges("searchJobs", (state) =>
      state.searchError ? END : "normalizePostings",
    )
    .addEdge("normalizePostings", "filterPostings")
    .addEdge("filterPostings", "checkSufficiency")
    .addConditionalEdges("checkSufficiency", (state) => {
      if (state.searchDecision?.action === "fetch_next_page")
        return "fetchNextPage";
      if (state.searchDecision?.action === "broaden_search")
        return "broadenSearch";
      if (state.searchDecision?.action === "analyse") return "extractSkills";
      return END;
    })
    .addConditionalEdges("fetchNextPage", (state) =>
      state.searchError ? END : "normalizePostings",
    )
    .addConditionalEdges("broadenSearch", (state) =>
      state.searchError ? END : "normalizePostings",
    )
    .addEdge("extractSkills", "aggregateSkills")
    .addEdge("aggregateSkills", "marketStatistics")
    .addEdge("marketStatistics", "generateBrief")
    .addEdge("generateBrief", END)
    .compile({ checkpointer: new MemorySaver() });
}
