import { AdzunaApiError, searchAdzunaPage } from "../../jobs/adzuna-client.js";
import type { ScoutStateData } from "../state.js";

export function createFetchNextPageNode(search = searchAdzunaPage) {
  return async (
    state: Pick<
      ScoutStateData,
      | "searchProgress"
      | "searchDecision"
      | "searchResponse"
      | "searchError"
      | "maxSearchCalls"
    >,
  ): Promise<
    Pick<
      ScoutStateData,
      "searchResponse" | "searchProgress" | "searchError" | "searchDecision"
    >
  > => {
    const { searchProgress: progress, searchDecision: decision } = state;
    const lastSearch = progress.lastSearch;
    if (
      state.searchError ||
      !lastSearch ||
      decision?.action !== "fetch_next_page" ||
      decision.nextPage !== lastSearch.page + 1
    ) {
      throw new Error("A valid next-page decision is required");
    }
    if (progress.searchAttempts >= state.maxSearchCalls) {
      throw new Error("Search call budget reached");
    }

    const input = { ...lastSearch, page: lastSearch.page + 1 };
    const searchProgress = {
      ...progress,
      lastSearch: input,
      searchAttempts: progress.searchAttempts + 1,
    };
    try {
      const searchResponse = await search(input);
      return {
        searchResponse,
        searchProgress,
        searchError: null,
        searchDecision: null,
      };
    } catch (error) {
      if (!(error instanceof AdzunaApiError)) throw error;
      return {
        searchResponse: state.searchResponse,
        searchProgress,
        searchError: { code: error.code, status: error.status ?? null },
        searchDecision: null,
      };
    }
  };
}
