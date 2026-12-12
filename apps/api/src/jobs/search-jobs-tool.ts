import { tool } from "@langchain/core/tools";
import { searchAdzunaPage } from "./adzuna-client.js";
import {
  adzunaSearchInputSchema,
  type AdzunaSearchInput,
  type AdzunaSearchResponse,
} from "./adzuna-schemas.js";

export function createSearchJobsTool(
  search: (
    input: AdzunaSearchInput,
  ) => Promise<AdzunaSearchResponse> = searchAdzunaPage,
) {
  return tool((input) => search(input), {
    name: "search_jobs",
    description:
      "Search one page of real Adzuna job postings for a role and location. " +
      "Provide an explicit supported country code, query keywords, and location. " +
      "page starts at 1; resultsPerPage defaults to 50 (maximum 50); " +
      "maxDaysOld defaults to 30 (maximum 90). " +
      "count is the provider match count, not the number analysed. " +
      "Descriptions are truncated and salaries may be missing or predicted.",
    schema: adzunaSearchInputSchema,
  });
}
