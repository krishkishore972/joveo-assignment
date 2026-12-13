export function readVerificationBudget(args: string[]): number | null {
  if (args.length === 0) return null;
  if (
    args[0] !== "--live" ||
    args.length > 2 ||
    (args[1] !== undefined && !/^--max-calls=[1-4]$/.test(args[1]))
  ) {
    throw new Error("Expected --live and optional --max-calls=1..4");
  }
  return args[1] ? Number(args[1].split("=")[1]) : 1;
}
