import type { NextFunction, Request, Response } from "express";

const allowedMethods = "GET,POST,OPTIONS";
const allowedHeaders = "Content-Type";

/**
 * The web app calls this API directly from the browser, so it needs CORS.
 * Only configured origins receive an Allow-Origin header; requests without an
 * Origin (curl, tests, health checks) are unaffected.
 */
export function createCorsMiddleware(allowedOrigins: readonly string[]) {
  const allowed = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Vary", "Origin");

    const origin = req.headers.origin;
    if (typeof origin === "string" && allowed.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
    }

    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", allowedMethods);
      res.setHeader("Access-Control-Allow-Headers", allowedHeaders);
      res.setHeader("Access-Control-Max-Age", "600");
      res.status(204).end();
      return;
    }

    next();
  };
}
