"use client";

import { type FormEvent, useState } from "react";
import type { HiringRequest } from "../lib/types";
import styles from "./scout.module.css";

interface ClarificationPanelProps {
  request: HiringRequest;
  questions: string[];
  busy: boolean;
  onSubmit: (answer: string) => void;
}

export function ClarificationPanel({
  request,
  questions,
  busy,
  onSubmit,
}: ClarificationPanelProps) {
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = answer.trim();
    if (!trimmed) {
      setError("Answer the questions before continuing.");
      return;
    }
    setError(null);
    onSubmit(trimmed);
  }

  return (
    <section className={styles.card} aria-labelledby="clarify-heading">
      <div className={styles.sectionHeading}>
        <p className={styles.eyebrow}>One quick check</p>
        <h2 id="clarify-heading">A little more detail, please</h2>
        <p>
          You searched for <strong>{request.role}</strong> in{" "}
          <strong>{request.location}</strong>. Answer the questions in one reply
          so the search targets the right market.
        </p>
      </div>

      <ol className={styles.questions}>
        {questions.map((question) => (
          <li key={question}>{question}</li>
        ))}
      </ol>

      <form onSubmit={handleSubmit} noValidate>
        <div className={styles.field}>
          <label htmlFor="clarification-answer">Your answer</label>
          <textarea
            id="clarification-answer"
            className={styles.textarea}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="For example: software engineering, backend services, across the whole state."
            disabled={busy}
            required
          />
          <p className={styles.hint}>
            {answer.length}/2000 characters. The run is paused on the API
            server; if that server restarts, start a new search.
          </p>
        </div>

        {error ? (
          <p className={styles.inlineError} role="alert">
            {error}
          </p>
        ) : null}

        <div className={styles.actions}>
          <button type="submit" className={styles.button} disabled={busy}>
            {busy ? "Continuing…" : "Continue research"}
          </button>
        </div>
      </form>
    </section>
  );
}
