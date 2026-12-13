"use client";

import { type FormEvent, useState } from "react";
import type { HiringRequest, WorkArrangement } from "../lib/types";
import styles from "./scout.module.css";

const arrangements: { value: WorkArrangement; label: string }[] = [
  { value: "onsite", label: "Onsite" },
  { value: "hybrid", label: "Hybrid" },
  { value: "remote", label: "Remote" },
];

interface RequestFormProps {
  busy: boolean;
  onSubmit: (request: HiringRequest) => void;
}

export function RequestForm({ busy, onSubmit }: RequestFormProps) {
  const [role, setRole] = useState("");
  const [location, setLocation] = useState("");
  const [seniority, setSeniority] = useState("");
  const [arrangement, setArrangement] = useState<"" | WorkArrangement>("");
  const [currency, setCurrency] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedRole = role.trim();
    const trimmedLocation = location.trim();
    if (!trimmedRole || !trimmedLocation) {
      setError("Add both a role and a location to start a search.");
      return;
    }

    const normalizedCurrency = currency.trim().toUpperCase();
    if (normalizedCurrency && !/^[A-Z]{3}$/.test(normalizedCurrency)) {
      setError("Use a three-letter currency code such as USD, INR or GBP.");
      return;
    }

    setError(null);
    const request: HiringRequest = {
      role: trimmedRole,
      location: trimmedLocation,
    };

    const trimmedSeniority = seniority.trim();
    if (trimmedSeniority) request.seniority = trimmedSeniority;
    if (arrangement) request.workArrangement = arrangement;
    if (normalizedCurrency) request.currency = normalizedCurrency;

    onSubmit(request);
  }

  return (
    <section className={styles.card} aria-labelledby="request-heading">
      <div className={styles.sectionHeading}>
        <h2 id="request-heading">Describe the hiring need</h2>
        <p>
          A role and a location are enough to start. Optional details narrow the
          search and improve the brief.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <fieldset disabled={busy} className={styles.fieldset}>
          <legend className={styles.srOnly}>Hiring request</legend>

          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label htmlFor="role">Role</label>
              <input
                id="role"
                className={styles.input}
                value={role}
                onChange={(event) => setRole(event.target.value)}
                placeholder="Data Analyst"
                maxLength={120}
                autoComplete="off"
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="location">Location</label>
              <input
                id="location"
                className={styles.input}
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="Bangalore"
                maxLength={160}
                autoComplete="off"
                required
              />
              <p className={styles.hint}>City, region or country.</p>
            </div>
          </div>

          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label htmlFor="seniority">Seniority (optional)</label>
              <input
                id="seniority"
                className={styles.input}
                value={seniority}
                onChange={(event) => setSeniority(event.target.value)}
                placeholder="Senior, lead, intern…"
                maxLength={80}
                autoComplete="off"
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="arrangement">Work arrangement (optional)</label>
              <select
                id="arrangement"
                className={styles.select}
                value={arrangement}
                onChange={(event) =>
                  setArrangement(event.target.value as "" | WorkArrangement)
                }
              >
                <option value="">Any</option>
                {arrangements.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="currency">Currency (optional)</label>
              <input
                id="currency"
                className={styles.input}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                placeholder="USD"
                maxLength={3}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="currency-hint"
              />
              <p id="currency-hint" className={styles.hint}>
                Only used to compare advertised pay.
              </p>
            </div>
          </div>
        </fieldset>

        {error ? (
          <p className={styles.inlineError} role="alert">
            {error}
          </p>
        ) : null}

        <div className={styles.actions}>
          <button type="submit" className={styles.button} disabled={busy}>
            {busy ? "Starting…" : "Research this market"}
          </button>
          <p className={styles.hint}>
            Looks up live job adverts and takes about 2–5 minutes.
          </p>
        </div>
      </form>
    </section>
  );
}
