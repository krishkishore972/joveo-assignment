import { expect, it } from "vitest";
import { readVerificationBudget } from "../src/scripts/verification-options.js";

it("requires explicit live opt-in and defaults to one call", () => {
  expect(readVerificationBudget([])).toBeNull();
  expect(readVerificationBudget(["--live"])).toBe(1);
});

it("accepts an explicitly selected two-call budget", () => {
  expect(readVerificationBudget(["--live", "--max-calls=2"])).toBe(2);
});

it.each(["--max-calls=0", "--max-calls=5", "--max-calls=1.5", "--other=2"])(
  "rejects invalid options without starting the verifier: %s",
  (option) => {
    expect(() => readVerificationBudget(["--live", option])).toThrow();
  },
);
