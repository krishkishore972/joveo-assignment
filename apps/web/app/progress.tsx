"use client";

import { formatDuration } from "../lib/format";
import styles from "./scout.module.css";

interface ProgressPanelProps {
  action: "create" | "resume";
  elapsed: number;
}

export function ProgressPanel({ action, elapsed }: ProgressPanelProps) {
  return (
    <section className={styles.progress} role="status" aria-live="polite">
      <div className={styles.spinner} aria-hidden="true" />
      <div className={styles.progressBody}>
        <h2>
          {action === "create"
            ? "Researching the market"
            : "Continuing the research"}
        </h2>
        <p>
          Finding postings, checking relevance and building the brief. This
          usually takes 2–5 minutes, and can be slower when the model provider
          is busy.
        </p>
        <p className={styles.progressMeta}>
          Elapsed <span className={styles.mono}>{formatDuration(elapsed)}</span>
          {" · "}Keep this tab open.
        </p>
        <div className={styles.progressTrack} aria-hidden="true">
          <div className={styles.progressBar} />
        </div>
      </div>
    </section>
  );
}
