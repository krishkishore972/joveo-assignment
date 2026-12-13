import { summarizeMarket } from "../market-statistics.js";
import type { ScoutStateData } from "../state.js";

export function marketStatisticsNode(
  state: Pick<ScoutStateData, "relevantPostings">,
): Pick<ScoutStateData, "marketStats"> {
  return { marketStats: summarizeMarket(state.relevantPostings) };
}
