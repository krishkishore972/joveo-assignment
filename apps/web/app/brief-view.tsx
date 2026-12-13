"use client";

import {
  downloadText,
  formatDate,
  formatNumber,
  formatPeriod,
  formatSalary,
  slugify,
} from "../lib/format";
import type {
  Confidence,
  MarketBrief,
  ScoutResponse,
  SkillFrequency,
} from "../lib/types";
import styles from "./scout.module.css";

interface BriefViewProps {
  response: ScoutResponse;
  onStartOver: () => void;
}

function confidenceClass(confidence: Confidence): string {
  if (confidence === "High") return styles.confidenceHigh ?? "";
  if (confidence === "Medium") return styles.confidenceMedium ?? "";
  return styles.confidenceLow ?? "";
}

function outlookClass(label: MarketBrief["hiringOutlook"]["label"]): string {
  if (label === "Favourable") return styles.outlookFavourable ?? "";
  if (label === "Hard to fill") return styles.outlookHard ?? "";
  return styles.outlookCompetitive ?? "";
}

const dimensionLabels: Record<
  MarketBrief["insights"][number]["dimension"],
  string
> = {
  demand: "Demand",
  compensation: "Compensation",
  skills: "Skills",
};

const stopReasons: Record<MarketBrief["runNotes"]["stopReason"], string> = {
  target_reached: "The target number of relevant postings was reached.",
  call_budget_reached:
    "The search used its full call budget before reaching the target.",
  searches_exhausted:
    "No further query variants were available within the search rules.",
};

function SkillTable({ skills }: { skills: SkillFrequency[] }) {
  if (skills.length === 0) {
    return <p>The model did not extract usable skills from these adverts.</p>;
  }

  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Skill</th>
          <th scope="col">Postings</th>
          <th scope="col">Share</th>
        </tr>
      </thead>
      <tbody>
        {skills.map((skill) => (
          <tr key={skill.name}>
            <td>{skill.name}</td>
            <td>{formatNumber(skill.postingCount)}</td>
            <td>{skill.postingPercentage}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function BriefView({ response, onStartOver }: BriefViewProps) {
  const brief = response.brief;
  if (!brief) return null;

  const { statistics: stats, runNotes: notes, recommendations } = brief;
  const band = recommendations.salaryBand;
  const limited = response.status === "limited_evidence";
  const baseName = `${slugify(brief.scope.role)}-${slugify(brief.scope.location)}`;

  function downloadJson() {
    downloadText(
      `${baseName}-brief.json`,
      JSON.stringify(brief, null, 2),
      "application/json",
    );
  }

  function downloadMarkdown() {
    if (!response.markdown) return;
    downloadText(`${baseName}-brief.md`, response.markdown, "text/markdown");
  }

  return (
    <div className={styles.brief}>
      <section className={styles.briefHeader} aria-labelledby="brief-heading">
        <div>
          <p className={styles.eyebrow}>Hiring market brief</p>
          <h2 id="brief-heading">
            {brief.scope.role} in {brief.scope.location}
          </h2>
          <p className={styles.meta}>
            {brief.scope.country.toUpperCase()} · {formatDate(stats.asOf)} ·{" "}
            <span
              className={limited ? styles.badgeWarning : styles.badgeSuccess}
            >
              {limited ? "Limited evidence" : "Complete"}
            </span>
          </p>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            onClick={downloadJson}
          >
            Download JSON
          </button>
          <button
            type="button"
            className={styles.buttonSecondary}
            onClick={downloadMarkdown}
            disabled={!response.markdown}
          >
            Download Markdown
          </button>
          <button
            type="button"
            className={styles.buttonSecondary}
            onClick={onStartOver}
          >
            New search
          </button>
        </div>
      </section>

      {limited && !notes.targetMet ? (
        <p className={styles.notice} role="status">
          This brief is based on limited evidence.{" "}
          {stopReasons[notes.stopReason]} Findings describe the retrieved
          sample, not the whole market.
        </p>
      ) : null}

      <section className={styles.card} aria-labelledby="summary-heading">
        <h3 id="summary-heading">Summary</h3>
        {brief.summary.map((sentence) => (
          <p key={sentence}>{sentence}</p>
        ))}
      </section>

      <section className={styles.card} aria-labelledby="numbers-heading">
        <h3 id="numbers-heading">Evidence at a glance</h3>
        <dl className={styles.statsGrid}>
          <div>
            <dt>Analysed</dt>
            <dd>{formatNumber(stats.sampleSize)}</dd>
          </div>
          <div>
            <dt>Retrieved</dt>
            <dd>{formatNumber(response.evidenceCounts.retrieved)}</dd>
          </div>
          <div>
            <dt>Excluded</dt>
            <dd>{formatNumber(response.evidenceCounts.excluded)}</dd>
          </div>
          <div>
            <dt>Distinct employers</dt>
            <dd>{formatNumber(stats.employers.distinctEmployerCount)}</dd>
          </div>
          <div>
            <dt>Last 7 days</dt>
            <dd>{formatNumber(stats.recency.last7Days)}</dd>
          </div>
          <div>
            <dt>Pay disclosed</dt>
            <dd>
              {formatNumber(stats.salaries.disclosedPostingCount)} (
              {stats.salaries.disclosurePercentage}%)
            </dd>
          </div>
        </dl>
        <p className={styles.hint}>
          {formatNumber(stats.employers.knownPostingCount)} postings name an
          employer; {formatNumber(stats.employers.unknownPostingCount)} do not.{" "}
          {formatNumber(stats.recency.last30Days)} postings appeared in the last
          30 days, {formatNumber(stats.recency.olderThan30Days)} are older.
          {stats.recency.invalidDateCount > 0
            ? ` ${formatNumber(stats.recency.invalidDateCount)} had invalid dates.`
            : ""}
        </p>

        {stats.employers.top.length > 0 ? (
          <>
            <h4>Top employers</h4>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Employer</th>
                  <th scope="col">Postings</th>
                </tr>
              </thead>
              <tbody>
                {stats.employers.top.map((employer) => (
                  <tr key={employer.name}>
                    <td>{employer.name}</td>
                    <td>{formatNumber(employer.postingCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </section>

      <section className={styles.card} aria-labelledby="insights-heading">
        <h3 id="insights-heading">Insights</h3>
        <div className={styles.insightGrid}>
          {brief.insights.map((insight) => (
            <article
              key={insight.dimension}
              className={styles.insight}
              aria-label={dimensionLabels[insight.dimension]}
            >
              <div className={styles.insightHeader}>
                <h4>{dimensionLabels[insight.dimension]}</h4>
                <span
                  className={`${styles.badge} ${confidenceClass(insight.confidence)}`}
                >
                  {insight.confidence} confidence
                </span>
              </div>
              <p>{insight.finding}</p>
              <p className={styles.meta}>
                {formatNumber(insight.postingCount)} supporting postings
              </p>
              {insight.postingIds.length > 0 ? (
                <details className={styles.details}>
                  <summary>Evidence IDs</summary>
                  <p className={styles.mono}>{insight.postingIds.join(", ")}</p>
                </details>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <section className={styles.card} aria-labelledby="skills-heading">
        <h3 id="skills-heading">Requested skills</h3>
        <SkillTable skills={brief.skills} />
        <p className={styles.hint}>
          Extracted from the first 1,000 characters of each advert, so this is a
          floor rather than a full census.
        </p>
      </section>

      <section className={styles.card} aria-labelledby="recommend-heading">
        <h3 id="recommend-heading">Recommendations</h3>
        <div className={styles.recommendGrid}>
          <div>
            <h4>Suggested title</h4>
            <p className={styles.recommendValue}>
              {recommendations.suggestedTitle}
            </p>
          </div>
          <div>
            <h4>Advertised pay band</h4>
            {band ? (
              <p className={styles.recommendValue}>
                {formatSalary(band.min, band.currency)} –{" "}
                {formatSalary(band.max, band.currency)}{" "}
                <span className={styles.meta}>
                  {formatPeriod(band.period)} ·{" "}
                  {formatNumber(band.postingCount)} postings
                </span>
              </p>
            ) : (
              <p>
                No pay band is recommended. A band needs at least five
                comparable adverts with a verified currency and pay period.
              </p>
            )}
          </div>
          <div>
            <h4>Skills to prioritise</h4>
            {recommendations.topSkills.length > 0 ? (
              <ul className={styles.chips}>
                {recommendations.topSkills.map((skill) => (
                  <li key={skill} className={styles.chip}>
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No skills were supported strongly enough to recommend.</p>
            )}
          </div>
        </div>

        {stats.salaries.groups.length > 0 ? (
          <>
            <h4>Comparable advertised pay</h4>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Currency</th>
                  <th scope="col">Period</th>
                  <th scope="col">Postings</th>
                  <th scope="col">Q1</th>
                  <th scope="col">Median</th>
                  <th scope="col">Q3</th>
                </tr>
              </thead>
              <tbody>
                {stats.salaries.groups.map((group) => (
                  <tr
                    key={`${group.currency}-${group.period}-${group.postingCount}`}
                  >
                    <td>{group.currency}</td>
                    <td>{formatPeriod(group.period)}</td>
                    <td>{formatNumber(group.postingCount)}</td>
                    <td>{formatSalary(group.q1, group.currency)}</td>
                    <td>{formatSalary(group.median, group.currency)}</td>
                    <td>{formatSalary(group.q3, group.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className={styles.hint}>
            No comparable pay group was available after excluding predicted,
            incomplete or context-free salaries.
          </p>
        )}
      </section>

      <section
        className={`${styles.card} ${outlookClass(brief.hiringOutlook.label)}`}
        aria-labelledby="outlook-heading"
      >
        <h3 id="outlook-heading">Hiring outlook</h3>
        <p className={styles.outlookLabel}>{brief.hiringOutlook.label}</p>
        <p>{brief.hiringOutlook.reason}</p>
      </section>

      <section className={styles.card} aria-labelledby="notes-heading">
        <h3 id="notes-heading">Run notes</h3>
        <dl className={styles.notesGrid}>
          <dt>Request</dt>
          <dd>
            {notes.request.role} in {notes.request.location}
            {notes.request.seniority ? ` · ${notes.request.seniority}` : ""}
            {notes.request.workArrangement
              ? ` · ${notes.request.workArrangement}`
              : ""}
            {notes.request.currency ? ` · ${notes.request.currency}` : ""}
          </dd>
          <dt>Search</dt>
          <dd>
            {formatNumber(notes.postingsRetrieved)} retrieved,{" "}
            {formatNumber(notes.postingsAnalysed)} analysed,{" "}
            {formatNumber(notes.postingsExcluded)} excluded.{" "}
            {notes.searchAttempts} of {notes.maxSearchCalls} search calls used,{" "}
            {notes.broadeningAttempts} broadenings. Target{" "}
            {formatNumber(notes.targetPostings)} postings{" "}
            {notes.targetMet ? "met" : "not met"}.{" "}
            {stopReasons[notes.stopReason]}
          </dd>
          {notes.clarificationHistory.length > 0 ? (
            <>
              <dt>Clarification</dt>
              <dd>
                <ul className={styles.plainList}>
                  {notes.clarificationHistory.map((entry) => (
                    <li key={entry.answer}>
                      <strong>Q:</strong> {entry.questions.join(" ")}{" "}
                      <strong>A:</strong> {entry.answer}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}
          {notes.assumptions.length > 0 ? (
            <>
              <dt>Assumptions</dt>
              <dd>
                <ul className={styles.plainList}>
                  {notes.assumptions.map((assumption) => (
                    <li key={assumption}>{assumption}</li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}
          {notes.limitations.length > 0 ? (
            <>
              <dt>Limitations</dt>
              <dd>
                <ul className={styles.plainList}>
                  {notes.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}
          <dt>Attribution</dt>
          <dd>{notes.attribution}</dd>
        </dl>
      </section>

      <section className={styles.card} aria-labelledby="sources-heading">
        <h3 id="sources-heading">
          Sources ({formatNumber(brief.sources.length)})
        </h3>
        <ol className={styles.sources}>
          {brief.sources.map((source) => (
            <li key={source.id}>
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.link}
                >
                  {source.title}
                </a>
              ) : (
                source.title
              )}{" "}
              <span className={styles.mono}>{source.id}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
