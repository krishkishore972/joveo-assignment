"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createRequest, resumeRequest, toFailure } from "../lib/api";
import type { Failure } from "../lib/api";
import type { HiringRequest, ScoutResponse } from "../lib/types";
import { BriefView } from "./brief-view";
import { ClarificationPanel } from "./clarification";
import { ErrorPanel } from "./error-panel";
import { OutcomePanel } from "./outcome-panel";
import { ProgressPanel } from "./progress";
import { RequestForm } from "./request-form";
import styles from "./scout.module.css";

type Phase = "form" | "clarifying" | "done";
type Busy = "create" | "resume" | null;

function useElapsed(startedAt: number | null): number {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (startedAt === null) {
      setElapsed(0);
      return;
    }

    const update = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  return elapsed;
}

export function Scout() {
  const [phase, setPhase] = useState<Phase>("form");
  const [busy, setBusy] = useState<Busy>(null);
  const [response, setResponse] = useState<ScoutResponse | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [lastAnswer, setLastAnswer] = useState<string | null>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const elapsed = useElapsed(startedAt);

  useEffect(() => {
    if (phase !== "form") regionRef.current?.focus();
  }, [phase]);

  const start = useCallback(async (request: HiringRequest) => {
    setFailure(null);
    setResponse(null);
    setLastAnswer(null);
    setPhase("form");
    setBusy("create");
    setStartedAt(Date.now());

    try {
      const result = await createRequest(request);
      setResponse(result);
      setPhase(
        result.status === "awaiting_clarification" ? "clarifying" : "done",
      );
    } catch (error) {
      setFailure(toFailure(error));
    } finally {
      setBusy(null);
      setStartedAt(null);
    }
  }, []);

  const resume = useCallback(
    async (answer: string) => {
      if (!response) return;

      setFailure(null);
      setLastAnswer(answer);
      setBusy("resume");
      setStartedAt(Date.now());

      try {
        const result = await resumeRequest(response.threadId, answer);
        setResponse(result);
        setPhase(
          result.status === "awaiting_clarification" ? "clarifying" : "done",
        );
      } catch (error) {
        setFailure(toFailure(error));
      } finally {
        setBusy(null);
        setStartedAt(null);
      }
    },
    [response],
  );

  const reset = useCallback(() => {
    setPhase("form");
    setBusy(null);
    setResponse(null);
    setFailure(null);
    setLastAnswer(null);
    setStartedAt(null);
  }, []);

  return (
    <div ref={regionRef} className={styles.focusRegion} tabIndex={-1}>
      {phase === "form" ? (
        <RequestForm onSubmit={start} busy={busy === "create"} />
      ) : null}

      {phase === "clarifying" && response ? (
        <ClarificationPanel
          key={response.questions.join("\n")}
          request={response.request}
          questions={response.questions}
          busy={busy === "resume"}
          onSubmit={resume}
        />
      ) : null}

      {busy ? <ProgressPanel action={busy} elapsed={elapsed} /> : null}

      {failure ? (
        <ErrorPanel
          failure={failure}
          onDismiss={() => setFailure(null)}
          onRetry={
            phase === "clarifying" && lastAnswer
              ? () => void resume(lastAnswer)
              : undefined
          }
          onStartOver={
            phase === "form"
              ? undefined
              : () => {
                  reset();
                }
          }
        />
      ) : null}

      {phase === "done" && response && !busy ? (
        response.brief ? (
          <BriefView response={response} onStartOver={reset} />
        ) : (
          <OutcomePanel response={response} onStartOver={reset} />
        )
      ) : null}
    </div>
  );
}
