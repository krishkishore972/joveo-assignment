import { aggregateSkills } from "../aggregate-skills.js";
import type { ScoutStateData } from "../state.js";

export function aggregateSkillsNode(
  state: Pick<ScoutStateData, "postingSkills" | "relevantPostings">,
): Pick<ScoutStateData, "skillFrequencies"> {
  return {
    skillFrequencies: aggregateSkills(
      state.postingSkills,
      state.relevantPostings.map((posting) => posting.id),
    ),
  };
}
