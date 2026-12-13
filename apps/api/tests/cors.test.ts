import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const allowedOrigin = "https://web.example";
let baseUrl = "";
let server: Server;

beforeAll(async () => {
  server = createApp(undefined, undefined, 4, [allowedOrigin]).listen(0);
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  server.close();
  await once(server, "close");
});

it("answers a preflight from an allowed origin", async () => {
  const response = await fetch(`${baseUrl}/requests`, {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
  });

  expect(response.status).toBe(204);
  expect(response.headers.get("access-control-allow-origin")).toBe(
    allowedOrigin,
  );
  expect(response.headers.get("access-control-allow-methods")).toContain(
    "POST",
  );
  expect(response.headers.get("access-control-allow-headers")).toContain(
    "Content-Type",
  );
  expect(response.headers.get("vary")).toBe("Origin");
});

it("omits the allow-origin header for an unknown origin", async () => {
  const response = await fetch(`${baseUrl}/health`, {
    headers: { Origin: "https://attacker.example" },
  });

  expect(response.status).toBe(200);
  expect(response.headers.get("access-control-allow-origin")).toBeNull();
  expect(response.headers.get("vary")).toBe("Origin");
});

it("allows the configured origin on a normal request", async () => {
  const response = await fetch(`${baseUrl}/health`, {
    headers: { Origin: allowedOrigin },
  });

  expect(response.status).toBe(200);
  expect(response.headers.get("access-control-allow-origin")).toBe(
    allowedOrigin,
  );
});
