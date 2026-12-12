import { z } from "zod";

const serverSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
});

const groqSchema = z.object({
  GROQ_API_KEY: z.string().trim().min(1),
  GROQ_MODEL: z.string().trim().min(1).default("openai/gpt-oss-120b"),
});

const adzunaSchema = z.object({
  ADZUNA_API_ID: z.string().trim().min(1),
  ADZUNA_API_KEY: z.string().trim().min(1),
});

function parseEnvironment<T>(schema: z.ZodType<T>, env: NodeJS.ProcessEnv): T {
  const result = schema.safeParse(env);
  if (!result.success) {
    // Report field names only; environment values can contain credentials.
    const fields = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid environment configuration: ${fields.join(", ")}`);
  }
  return result.data;
}

export function readServerConfig(env: NodeJS.ProcessEnv = process.env) {
  const config = parseEnvironment(serverSchema, env);
  return { port: config.PORT };
}

export function readGroqConfig(env: NodeJS.ProcessEnv = process.env) {
  const config = parseEnvironment(groqSchema, env);
  return { apiKey: config.GROQ_API_KEY, model: config.GROQ_MODEL };
}

export function readAdzunaConfig(env: NodeJS.ProcessEnv = process.env) {
  const config = parseEnvironment(adzunaSchema, env);
  return { appId: config.ADZUNA_API_ID, appKey: config.ADZUNA_API_KEY };
}
