import { END, MemorySaver, START, StateGraph } from "@langchain/langgraph";
import { createModel } from "./model.js";
import { createAssessClarityNode } from "./nodes/assess-clarity.js";
import { clarify } from "./nodes/clarify.js";
import { createPlanSearchNode } from "./nodes/plan-search.js";
import { ScoutState } from "./state.js";

export function createScoutGraph(model = createModel()) {
  return new StateGraph(ScoutState)
    .addNode("assessClarity", createAssessClarityNode(model))
    .addNode("clarify", clarify)
    .addNode("planSearch", createPlanSearchNode(model))
    .addEdge(START, "assessClarity")
    .addConditionalEdges("assessClarity", (state) => {
      if (state.clarity === "clear") return "planSearch";
      return state.clarificationAttempts < 2 ? "clarify" : END;
    })
    .addEdge("clarify", "assessClarity")
    .addEdge("planSearch", END)
    .compile({ checkpointer: new MemorySaver() });
}
