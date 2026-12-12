export function serializeRedactedFixture(
  value: unknown,
  credentials: readonly string[],
): string {
  const variants = credentials
    .filter(Boolean)
    .flatMap((credential) => [
      credential,
      encodeURIComponent(credential),
      new URLSearchParams({ value: credential })
        .toString()
        .slice("value=".length),
    ]);
  const patterns = [...new Set(variants)].sort((a, b) => b.length - a.length);
  const serialized = JSON.stringify(
    value,
    (_key, item: unknown) => {
      if (typeof item !== "string") return item;
      let redacted = item;
      for (const pattern of patterns) {
        redacted = redacted.split(pattern).join("[REDACTED]");
      }
      return redacted;
    },
    2,
  );
  if (serialized === undefined)
    throw new Error("Fixture is not JSON serializable");
  return serialized;
}
