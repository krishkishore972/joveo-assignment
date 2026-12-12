import { normalizePostings } from "../../jobs/normalize-postings.js";
import type { ScoutStateData } from "../state.js";

export function normalizePostingsNode(
  state: Pick<ScoutStateData, "searchPlan" | "searchResponse">,
): Pick<ScoutStateData, "postings"> {
  if (!state.searchPlan || !state.searchResponse) {
    throw new Error(
      "A search plan and response are required before normalization",
    );
  }
  return {
    postings: normalizePostings(
      state.searchResponse.results,
      state.searchPlan.country,
    ),
  };
}
