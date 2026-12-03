/** Regression checks for the server-side admin boundary. */
import { describe, it, expect, afterEach } from "vitest";
import { createGatewayApp } from "../mcp/server.js";
import { WarrantRepository } from "../storage/db.js";
import type { Server } from "node:http";

const originalNodeEnv = process.env.NODE_ENV;
const originalDemoMode = process.env.WARRANT_DEMO_ADMIN_MODE;
const originalToken = process.env.WARRANT_ADMIN_TOKEN;

afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = originalNodeEnv;
  if (originalDemoMode === undefined) delete process.env.WARRANT_DEMO_ADMIN_MODE; else process.env.WARRANT_DEMO_ADMIN_MODE = originalDemoMode;
  if (originalToken === undefined) delete process.env.WARRANT_ADMIN_TOKEN; else process.env.WARRANT_ADMIN_TOKEN = originalToken;
});

async function withGateway(run: (base: string) => Promise<void>) {
  const repo = new WarrantRepository(":memory:");
  const { app } = createGatewayApp({ repo });
  const server: Server = await new Promise((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Gateway did not bind a TCP port");
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    repo.close();
  }
}

describe("admin credential boundary", () => {
  it("denies every admin route in production without a configured token", async () => {
    process.env.NODE_ENV = "production";
    process.env.WARRANT_DEMO_ADMIN_MODE = "1";
    delete process.env.WARRANT_ADMIN_TOKEN;
    await withGateway(async (base) => {
      expect((await fetch(`${base}/admin/grants`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status).toBe(503);
      expect((await fetch(`${base}/admin/providers/train/bookings`)).status).toBe(503);
    });
  });

  it("requires the server-held bearer token before grant creation", async () => {
    process.env.NODE_ENV = "production";
    process.env.WARRANT_ADMIN_TOKEN = "test-only-admin-token-at-least-32-characters";
    await withGateway(async (base) => {
      const payload = JSON.stringify({ scopes: ["*"], spendCapMinor: 1000, expiresAt: new Date(Date.now() + 60000).toISOString() });
      const send = (token?: string) => fetch(`${base}/admin/grants`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: payload
      });
      expect((await send()).status).toBe(401);
      expect((await send("wrong-token")).status).toBe(401);
      expect((await send(process.env.WARRANT_ADMIN_TOKEN)).status).toBe(201);
    });
  });
});
