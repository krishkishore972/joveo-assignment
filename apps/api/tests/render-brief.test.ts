import { expect, it } from "vitest";
import { buildBrief } from "../src/agent/build-brief.js";
import { renderBrief } from "../src/agent/render-brief.js";
import { briefInput } from "./fixtures/brief-input.js";

it("renders the same validated brief as JSON and readable Markdown", () => {
  const brief = buildBrief(briefInput());
  const result = renderBrief(brief);
  expect(JSON.parse(result.json)).toEqual(brief);
  for (const heading of ["Summary", "Insights", "Statistics", "Skills", "Recommendations", "Hiring outlook", "Run notes", "Sources"]) {
    expect(result.markdown).toContain(`## ${heading}`);
  }
  expect(result.markdown).toContain("Low confidence; 2 supporting postings");
  expect(result.markdown).toContain("job\\-0");
  expect(result.markdown).toContain("https://example.com/job/0");
  expect(result.markdown).toContain("The Adzuna API");
  expect(result.markdown).toContain("No evidence-backed salary band available.");
});

it("escapes user and model text, HTML, and link syntax", () => {
  const brief = buildBrief(briefInput());
  brief.scope.role = "<img src=x> [evil](javascript:alert(1))";
  brief.sources[0]!.title = "**Injected**\n# heading";
  brief.sources[0]!.url = "https://example.com/(job)?x=<value>";
  const { markdown } = renderBrief(brief);
  expect(markdown).not.toContain("<img");
  expect(markdown).not.toContain("[evil](");
  expect(markdown).not.toContain("\n# heading");
  expect(markdown).toContain("\\*\\*Injected\\*\\*");
  expect(markdown).toContain("https://example.com/%28job%29?x=%3Cvalue%3E");
});

it("rejects invalid briefs before producing either format", () => {
  const brief = buildBrief(briefInput());
  brief.sources[0]!.url = "javascript:alert(1)";
  expect(() => renderBrief(brief)).toThrow();
});

it("renders zero evidence and clarification history explicitly", () => {
  const state = briefInput(0);
  const brief = buildBrief({
    ...state,
    clarificationHistory: [{ questions: ["Which role?"], answer: "Data Analyst" }],
  });
  const { markdown } = renderBrief(brief);
  expect(markdown).toContain("No relevant sources.");
  expect(markdown).toContain("No extracted skills.");
  expect(markdown).toContain("Which role?");
  expect(markdown).toContain("Data Analyst");
  expect(markdown).toContain("0 analysed");
});
