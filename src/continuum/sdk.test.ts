import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ContinuumApiError, ContinuumClient } from "../../sdk/participant/src/client";

interface RecordedRequest {
  method: string;
  path: string;
  headers: IncomingMessage["headers"];
  body: string;
}

let server: Server;
let baseUrl: string;
const requests: RecordedRequest[] = [];

function json(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(value));
}

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      requests.push({ method: request.method ?? "", path: request.url ?? "", headers: request.headers, body });
      const path = request.url ?? "";
      if (path === "/api/public/world") {
        json(response, 200, { format: "portzero.world/1", inhabitants: [] });
        return;
      }
      if (path.startsWith("/api/public/events")) {
        json(response, 200, {
          format: "portzero.continuum-events/1",
          generatedAt: "2026-12-14T00:00:00.000Z",
          events: [
            { id: "evt-1", type: "inhabitant.created" },
            { id: "evt-2", type: "project.stepped" },
            { id: "evt-3", type: "project.completed" },
          ],
        });
        return;
      }
      if (path === "/api/me/budget") {
        if (request.headers.authorization !== "Bearer pz_inhabitant_test") {
          json(response, 401, { error: "unauthorized" });
          return;
        }
        json(response, 200, {
          budget: {
            inhabitantId: "I-001",
            tokenLimit: 1000,
            tokensUsed: 10,
            tokenRemaining: 990,
            usdLimit: 1,
            usdUsed: 0.01,
            usdRemaining: 0.99,
            globalTokenLimit: 5000,
            globalTokensUsed: 20,
            globalTokenRemaining: 4980,
            status: "active",
          },
        });
        return;
      }
      if (path === "/api/admin/capabilities/cap-1/decide") {
        if (request.headers.authorization !== "Bearer pz_admin_test") {
          json(response, 403, { error: "admin only" });
          return;
        }
        json(response, 200, { request: { id: "cap-1", status: "approved" } });
        return;
      }
      json(response, 404, { error: "not found" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind a TCP port");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe("ContinuumClient public observation", () => {
  it("uses the public contract without a token and identifies the SDK", async () => {
    requests.length = 0;
    const client = new ContinuumClient({ baseUrl });
    const world = await client.world();
    expect(world.format).toBe("portzero.world/1");
    expect(requests[0]?.path).toBe("/api/public/world");
    expect(requests[0]?.headers.authorization).toBeUndefined();
    expect(requests[0]?.headers["x-portzero-participant-sdk"]).toBe("0.1.0");
  });

  it("encodes event filters as query parameters", async () => {
    requests.length = 0;
    const client = new ContinuumClient({ baseUrl });
    await client.events({ limit: 2, type: "project.stepped" });
    expect(requests[0]?.path).toBe("/api/public/events?limit=2&type=project.stepped");
  });

  it("observes events after a known event id without repeating it", async () => {
    const client = new ContinuumClient({ baseUrl });
    const iterator = client.observeEvents({ afterEventId: "evt-2", pollMs: 1000 })[Symbol.asyncIterator]();
    const next = await iterator.next();
    expect(next.done).toBe(false);
    expect((next.value as { id: string }).id).toBe("evt-3");
    await iterator.return?.(undefined);
  });
});

describe("ContinuumClient authenticated and operator contracts", () => {
  it("requires an inhabitant token before making an authenticated request", async () => {
    const client = new ContinuumClient({ baseUrl });
    await expect(client.budget()).rejects.toThrow(/inhabitant token/);
  });

  it("sends the inhabitant bearer token and returns the budget ledger", async () => {
    requests.length = 0;
    const client = new ContinuumClient({ baseUrl, token: "pz_inhabitant_test" });
    const { budget } = await client.budget();
    expect(budget.tokenRemaining).toBe(990);
    expect(requests[0]?.headers.authorization).toBe("Bearer pz_inhabitant_test");
  });

  it("sends the admin token only on operator routes and posts a decision", async () => {
    requests.length = 0;
    const client = new ContinuumClient({ baseUrl, adminToken: "pz_admin_test" });
    const { request } = await client.decideCapability("cap-1", {
      status: "approved",
      reviewer: "independent-reviewer",
      note: "reviewed",
    });
    expect(request.status).toBe("approved");
    expect(requests[0]?.path).toBe("/api/admin/capabilities/cap-1/decide");
    expect(requests[0]?.headers.authorization).toBe("Bearer pz_admin_test");
    expect(JSON.parse(requests[0]?.body ?? "{}")).toMatchObject({
      status: "approved",
      reviewer: "independent-reviewer",
      note: "reviewed",
    });
  });

  it("turns an HTTP error into a typed API error with the response body", async () => {
    const client = new ContinuumClient({ baseUrl, adminToken: "pz_admin_test" });
    await expect(
      client.decideCapability("missing", { status: "approved", reviewer: "r", note: "n" }),
    ).rejects.toBeInstanceOf(ContinuumApiError);
    await expect(
      client.decideCapability("missing", { status: "approved", reviewer: "r", note: "n" }),
    ).rejects.toMatchObject({ status: 404, body: { error: "not found" } });
  });
});
