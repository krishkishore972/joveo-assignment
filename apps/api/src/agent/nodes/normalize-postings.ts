import { normalizePostings } from "../../jobs/normalize-postings.js";
import type { ScoutStateData } from "../state.js";

export function normalizePostingsNode(
  state: Pick<ScoutStateData, "searchPlan" | "searchResponse" | "postings">,
): Pick<ScoutStateData, "postings"> {
  if (!state.searchPlan || !state.searchResponse) {
    throw new Error(
      "A search plan and response are required before normalization",
    );
  }
  const seen = new Set(state.postings.map((posting) => posting.id));
  const incoming = normalizePostings(
    state.searchResponse.results,
    state.searchPlan.country,
  );
  return {
    postings: [
      ...state.postings,
      ...incoming.filter((posting) => !seen.has(posting.id)),
    ],
  };
}
