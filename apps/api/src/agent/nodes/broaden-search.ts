import { AdzunaApiError, searchAdzunaPage } from "../../jobs/adzuna-client.js";
import { getUnusedTitleVariants } from "../../jobs/search-sufficiency.js";
import type { ScoutStateData } from "../state.js";

export function createBroadenSearchNode(search = searchAdzunaPage) {
  return async (
    state: Pick<
      ScoutStateData,
      | "searchPlan"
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
    const { searchProgress: progress, searchPlan: plan } = state;
    const lastSearch = progress.lastSearch;
    if (
      state.searchError ||
      !plan ||
      !lastSearch ||
      state.searchDecision?.action !== "broaden_search" ||
      progress.broadeningAttempts >= 2 ||
      progress.searchAttempts >= state.maxSearchCalls
    ) {
      throw new Error(
        "A valid broadening decision within the call budget is required",
      );
    }
    const triedQueries = [
      ...new Set([...progress.triedQueries, lastSearch.query]),
    ];
    const query = getUnusedTitleVariants(plan.titleVariants, triedQueries)[0];
    if (!query) throw new Error("No unused approved title variant remains");

    const input = { ...lastSearch, query, page: 1 };
    const searchProgress = {
      ...progress,
      lastSearch: input,
      searchAttempts: progress.searchAttempts + 1,
      broadeningAttempts: progress.broadeningAttempts + 1,
      triedQueries: [...triedQueries, query],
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
