import { createSearchJobsTool } from "../jobs/search-jobs-tool.js";
import { createModel } from "./model.js";

export function createSearchModel(
  model = createModel(),
  searchTool = createSearchJobsTool(),
) {
  return model.bindTools([searchTool]);
}
