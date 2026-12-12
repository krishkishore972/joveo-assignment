import { describe, expect, it } from "vitest";
import { hiringRequestSchema } from "../src/agent/schemas.js";

describe("hiring request", () => {
  it("accepts a role and location without optional details", () => {
    expect(
      hiringRequestSchema.parse({ role: "Data Analyst", location: "Bangalore" }),
    ).toEqual({ role: "Data Analyst", location: "Bangalore" });
  });

  it("trims input and normalizes the currency code", () => {
    expect(
      hiringRequestSchema.parse({
        role: "  Data Analyst ",
        location: " Bangalore ",
        seniority: " Senior ",
        workArrangement: "hybrid",
        currency: " inr ",
      }),
    ).toEqual({
      role: "Data Analyst",
      location: "Bangalore",
      seniority: "Senior",
      workArrangement: "hybrid",
      currency: "INR",
    });
  });

  it("allows ambiguous requests for the clarification step", () => {
    expect(
      hiringRequestSchema.safeParse({ role: "Engineer", location: "Texas" })
        .success,
    ).toBe(true);
  });

  it.each([
    {},
    { role: "Analyst" },
    { role: " ", location: "Texas" },
    { role: "Analyst", location: "" },
    { role: "x".repeat(121), location: "Texas" },
    { role: "Analyst", location: "Texas", seniority: "" },
    { role: "Analyst", location: "Texas", workArrangement: "anywhere" },
    { role: "Analyst", location: "Texas", currency: "rupees" },
    { role: "Analyst", location: "Texas", currency: "123" },
    { role: "Analyst", location: "Texas", unexpected: true },
  ])("rejects invalid input: %j", (input) => {
    expect(hiringRequestSchema.safeParse(input).success).toBe(false);
  });
});
