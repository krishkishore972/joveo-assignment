import { interrupt } from "@langchain/langgraph";
import { clarificationAnswerSchema } from "../schemas.js";
import type { ScoutStateData } from "../state.js";

export function clarify(state: ScoutStateData) {
  const answer = clarificationAnswerSchema.parse(
    interrupt(
      { type: "clarification", questions: state.questions },
      { responseSchema: clarificationAnswerSchema },
    ),
  );

  return {
    clarity: "unchecked" as const,
    questions: [],
    clarificationAttempts: state.clarificationAttempts + 1,
    clarificationHistory: [
      ...state.clarificationHistory,
      { questions: state.questions, answer },
    ],
  };
}
