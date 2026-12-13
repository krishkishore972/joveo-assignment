import { marketBriefSchema } from "./brief-schema.js";

// Dynamic values stay plain text, including when inserted into Markdown links.
function text(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/([\\`*_[\]{}()#+.!|~>-])/g, "\\$1");
}

function linkUrl(value: string): string {
  return value.replace(/[()<>\\\s"]/g, char =>
    `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
  );
}

export function renderBrief(value: unknown): { json: string; markdown: string } {
  const brief = marketBriefSchema.parse(value);
  const { statistics: stats, runNotes: notes, recommendations } = brief;
  const citations = (ids: string[]) => ids.length
    ? `Evidence IDs: ${ids.map(text).join(", ")}.`
    : "No supporting postings.";
  const bullets = (items: string[]) => items.map(item => `- ${text(item)}`).join("\n");
  const band = recommendations.salaryBand;
  const markdown = [
    `# Talent Market Brief: ${text(brief.scope.role)}`,
    `${text(brief.scope.location)} · ${text(brief.scope.country)} · As of ${text(stats.asOf)}`,
    "## Summary",
    ...brief.summary.map(text),
    "## Insights",
    ...brief.insights.map(insight =>
      `### ${text(insight.dimension)}\n\n${text(insight.finding)}\n\n` +
      `${insight.confidence} confidence; ${insight.postingCount} supporting postings.\n\n${citations(insight.postingIds)}`,
    ),
    "## Statistics",
    `- Relevant sample: ${stats.sampleSize} postings.\n` +
    `- Employers: ${stats.employers.distinctEmployerCount} distinct; ${stats.employers.knownPostingCount} postings with a named employer; ${stats.employers.unknownPostingCount} unknown.\n` +
    `- Recency: ${stats.recency.last7Days} in the last 7 days; ${stats.recency.last30Days} in the last 30 days (including the last 7); ${stats.recency.olderThan30Days} older; ${stats.recency.invalidDateCount} invalid dates; ${stats.recency.futureDateCount} future dates.\n` +
    `- Salary disclosure: ${stats.salaries.disclosedPostingCount} postings (${stats.salaries.disclosurePercentage}%); ${stats.salaries.comparablePostingCount} comparable.`,
    "### Top employers",
    ...stats.employers.top.map(employer =>
      `- ${text(employer.name)}: ${employer.postingCount} postings. ${citations(employer.postingIds)}`,
    ),
    "### Comparable pay",
    ...(stats.salaries.groups.length ? stats.salaries.groups.map(group =>
      `- ${text(group.currency)}/${text(group.period)}: median ${group.median}; q1–q3 ${group.q1}–${group.q3}; ${group.postingCount} postings, ${group.singleBoundCount} single-bound observations. ${citations(group.postingIds)}`,
    ) : ["No comparable salary groups."]),
    `Excluded pay records: ${Object.entries(stats.salaries.excluded).map(([reason, count]) => `${text(reason)}: ${count}`).join("; ")}.`,
    "## Skills",
    ...(brief.skills.length ? brief.skills.map(skill =>
      `- ${text(skill.name)}: ${skill.postingCount} postings (${skill.postingPercentage}%). ${citations(skill.postingIds)}`,
    ) : ["No extracted skills."]),
    "## Recommendations",
    `- Suggested title: ${text(recommendations.suggestedTitle)}.\n` +
    `- Salary: ${band ? `${text(band.currency)}/${text(band.period)} ${band.min}–${band.max}, supported by ${band.postingCount} postings. ${citations(band.postingIds)}` : "No evidence-backed salary band available."}\n` +
    `- Top skills: ${recommendations.topSkills.length ? recommendations.topSkills.map(text).join(", ") : "Insufficient evidence"}.`,
    "## Hiring outlook",
    `**${brief.hiringOutlook.label}** — ${text(brief.hiringOutlook.reason)}`,
    "## Run notes",
    "### Original request",
    bullets(Object.entries(notes.request).filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`)),
    "### Clarification history",
    ...(notes.clarificationHistory.length ? notes.clarificationHistory.map((round, index) =>
      `Round ${index + 1}:\n\n${bullets(round.questions)}\n\nAnswer: ${text(round.answer)}`,
    ) : ["No clarification was needed."]),
    `Collection: ${notes.postingsRetrieved} retrieved; ${notes.postingsAnalysed} analysed; ${notes.postingsExcluded} excluded. Target: ${notes.targetPostings} (${notes.targetMet ? "met" : "not met"}).`,
    `Search calls: ${notes.searchAttempts}/${notes.maxSearchCalls}; broadenings: ${notes.broadeningAttempts}/2. Stop reason: ${text(notes.stopReason)}.`,
    "### Assumptions",
    bullets(notes.assumptions),
    "### Limitations",
    bullets(notes.limitations),
    "## Sources",
    ...(brief.sources.length ? brief.sources.map(source =>
      `- ${text(source.id)}: ${source.url ? `[${text(source.title)}](${linkUrl(source.url)})` : `${text(source.title)} (URL unavailable)`}`,
    ) : ["No relevant sources."]),
    `Source attribution: ${notes.attribution}.`,
  ].join("\n\n") + "\n";
  return { json: JSON.stringify(brief, null, 2) + "\n", markdown };
}
