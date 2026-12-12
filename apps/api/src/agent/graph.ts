import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { createModel } from "./model.js";
import { createAssessClarityNode } from "./nodes/assess-clarity.js";
import { clarify } from "./nodes/clarify.js";
import { createPlanSearchNode } from "./nodes/plan-search.js";
import { createSearchJobsNode } from "./nodes/search-jobs.js";
import { normalizePostingsNode } from "./nodes/normalize-postings.js";
import { createFilterPostingsNode } from "./nodes/filter-postings.js";
import { checkSufficiency } from "./nodes/check-sufficiency.js";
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
    .addEdge("checkSufficiency", END)
    .compile({ checkpointer: new MemorySaver() });
}
