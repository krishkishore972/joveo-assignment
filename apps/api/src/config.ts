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

const webSchema = z.object({
  // Comma-separated browser origins allowed to call this API.
  WEB_ORIGIN: z.string().trim().default("http://localhost:3000"),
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

export function readWebOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const { WEB_ORIGIN } = parseEnvironment(webSchema, env);
  return WEB_ORIGIN.split(",")
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .map((value) => {
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        throw new Error("Invalid environment configuration: WEB_ORIGIN");
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("Invalid environment configuration: WEB_ORIGIN");
      }
      // Browsers send origins without paths or trailing slashes.
      return url.origin;
    });
}
