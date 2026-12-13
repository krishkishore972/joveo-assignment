import {
  decideNextSearch,
  getUnusedTitleVariants,
} from "../../jobs/search-sufficiency.js";
import type { ScoutStateData } from "../state.js";

export function checkSufficiency(
  state: Pick<
    ScoutStateData,
    | "searchPlan"
    | "searchProgress"
    | "searchResponse"
    | "relevantPostings"
    | "searchError"
    | "maxSearchCalls"
  >,
): Pick<ScoutStateData, "searchDecision"> {
  const { searchPlan, searchProgress, searchResponse } = state;
  const lastSearch = searchProgress.lastSearch;
  if (!searchPlan || !lastSearch || !searchResponse || state.searchError) {
    throw new Error(
      "A successful recorded search is required before checking sufficiency",
    );
  }

  return {
    searchDecision: decideNextSearch({
      relevantCount: state.relevantPostings.length,
      targetPostings: searchPlan.targetPostings,
      page: lastSearch.page,
      resultsPerPage: lastSearch.resultsPerPage,
      returnedPostings: searchResponse.results.length,
      providerMatchCount: searchResponse.count,
      searchAttempts: searchProgress.searchAttempts,
      broadeningAttempts: searchProgress.broadeningAttempts,
      maxSearchCalls: state.maxSearchCalls,
      availableTitleVariants: getUnusedTitleVariants(searchPlan.titleVariants, [
        ...searchProgress.triedQueries,
        lastSearch.query,
      ]).length,
    }),
  };
}
