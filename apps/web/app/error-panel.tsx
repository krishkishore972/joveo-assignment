"use client";

import type { Failure } from "../lib/api";
import styles from "./scout.module.css";

interface ErrorPanelProps {
  failure: Failure;
  onDismiss: () => void;
  onRetry?: () => void;
  onStartOver?: () => void;
}

export function ErrorPanel({
  failure,
  onDismiss,
  onRetry,
  onStartOver,
}: ErrorPanelProps) {
  return (
    <section
      className={styles.error}
      role="alert"
      aria-labelledby="error-title"
    >
      <h2 id="error-title">{failure.title}</h2>
      <p>{failure.message}</p>

      {failure.issues.length > 0 ? (
        <ul className={styles.issues}>
          {failure.issues.map((issue) => (
            <li key={`${issue.field}-${issue.message}`}>
              {issue.field ? <strong>{issue.field}: </strong> : null}
              {issue.message}
            </li>
          ))}
        </ul>
      ) : null}

      {failure.threadId ? (
        <p className={styles.mono}>Thread {failure.threadId}</p>
      ) : null}

      <div className={styles.actions}>
        {onRetry ? (
          <button type="button" className={styles.button} onClick={onRetry}>
            Try again
          </button>
        ) : null}
        <button
          type="button"
          className={styles.buttonSecondary}
          onClick={onDismiss}
        >
          Dismiss
        </button>
        {onStartOver ? (
          <button
            type="button"
            className={styles.buttonSecondary}
            onClick={onStartOver}
          >
            Start a new search
          </button>
        ) : null}
      </div>
    </section>
  );
}
