"use client";

import type { ScoutResponse } from "../lib/types";
import styles from "./scout.module.css";

interface OutcomePanelProps {
  response: ScoutResponse;
  onStartOver: () => void;
}

function searchFailureMessage(response: ScoutResponse): string {
  const error = response.searchError;
  if (!error) {
    return "The jobs search did not complete, so there is no brief to show.";
  }
  if (error.code === "TIMEOUT") {
    return "The jobs provider timed out before returning postings. Try again, or broaden the role or location.";
  }
  if (error.code === "NETWORK_ERROR") {
    return "The API could not reach the jobs provider. Try again in a moment.";
  }
  if (error.code === "INVALID_RESPONSE") {
    return "The jobs provider returned an unexpected response, so the run stopped before analysis.";
  }
  return error.status
    ? `The jobs provider rejected the search with HTTP ${error.status}. Try a different role or location.`
    : "The jobs provider rejected the search. Try a different role or location.";
}

export function OutcomePanel({ response, onStartOver }: OutcomePanelProps) {
  const failed = response.status === "search_failed";
  const title = failed ? "The search did not complete" : "More detail needed";

  return (
    <section className={styles.card} aria-labelledby="outcome-heading">
      <div className={styles.sectionHeading}>
        <p className={styles.eyebrow}>
          {failed ? "Search failed" : "Clarification ended"}
        </p>
        <h2 id="outcome-heading">{title}</h2>
        <p>
          {failed
            ? searchFailureMessage(response)
            : "The answers still did not pin down the role and location, so the run stopped without inventing a market. Start again with a specific role and place."}
        </p>
      </div>

      {!failed && response.questions.length > 0 ? (
        <>
          <h3>Still unanswered</h3>
          <ul className={styles.issues}>
            {response.questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </>
      ) : null}

      {failed && response.searchError ? (
        <p className={styles.mono}>
          {response.searchError.code}
          {response.searchError.status
            ? ` · HTTP ${response.searchError.status}`
            : ""}
        </p>
      ) : null}

      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={onStartOver}>
          Start a new search
        </button>
      </div>
    </section>
  );
}
