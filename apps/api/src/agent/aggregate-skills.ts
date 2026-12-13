import {
  skillFrequencySchema,
  type PostingSkills,
  type SkillFrequency,
} from "./skill-schemas.js";

// Merge equivalent names only, not related skills (e.g. SQL and PostgreSQL).
const aliases = new Map<string, string>([
  ["sql", "SQL"],
  ["structured query language", "SQL"],
  ["power bi", "Power BI"],
  ["powerbi", "Power BI"],
  ["microsoft power bi", "Power BI"],
  ["ms power bi", "Power BI"],
  ["excel", "Excel"],
  ["microsoft excel", "Excel"],
  ["ms excel", "Excel"],
  ["javascript", "JavaScript"],
  ["js", "JavaScript"],
  ["typescript", "TypeScript"],
  ["ts", "TypeScript"],
  ["node.js", "Node.js"],
  ["nodejs", "Node.js"],
  ["node js", "Node.js"],
  ["postgresql", "PostgreSQL"],
  ["postgres", "PostgreSQL"],
  ["mysql", "MySQL"],
  ["sql server", "SQL Server"],
  ["microsoft sql server", "SQL Server"],
  ["python", "Python"],
  ["tableau", "Tableau"],
  ["r", "R"],
  ["java", "Java"],
  ["c", "C"],
  ["c++", "C++"],
  ["c#", "C#"],
  ["csharp", "C#"],
  ["c sharp", "C#"],
]);

export function aggregateSkills(
  postingSkills: readonly PostingSkills[],
  relevantPostingIds: readonly string[],
): SkillFrequency[] {
  const relevantIds = new Set(relevantPostingIds);
  const extractedIds = new Set(postingSkills.map((posting) => posting.id));
  if (
    extractedIds.size !== postingSkills.length ||
    extractedIds.size !== relevantIds.size ||
    postingSkills.some((posting) => !relevantIds.has(posting.id))
  ) {
    throw new Error(
      "Skill extraction must cover every relevant posting exactly once",
    );
  }

  const groups = new Map<string, Set<string>>();
  for (const posting of postingSkills) {
    for (const skill of posting.skills) {
      const key = skill.name.trim().replace(/\s+/g, " ").toLowerCase();
      const name = aliases.get(key) ?? key;
      let ids = groups.get(name);
      if (!ids) {
        ids = new Set<string>();
        groups.set(name, ids);
      }
      ids.add(posting.id);
    }
  }
  return [...groups]
    .map(([name, ids]) =>
      skillFrequencySchema.parse({
        name,
        postingCount: ids.size,
        postingPercentage:
          Math.round((ids.size / relevantIds.size) * 10_000) / 100,
        postingIds: [...ids].sort(),
      }),
    )
    .sort(
      (a, b) =>
        b.postingCount - a.postingCount || a.name.localeCompare(b.name, "en"),
    );
}
