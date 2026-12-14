import { createServer, type Server } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { InternalGateway, ServiceRegistry, validateServiceName, validateServicePort } from "./services";

const roots: string[] = [];
const servers: Server[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop() as Server;
    await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
  }
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolvePromise) => server.listen(0, "127.0.0.1", () => resolvePromise()));
  servers.push(server);
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Test server has no port.");
  return address.port;
}

describe("internal service gateway", () => {
  it("validates service identity and reserved ports", () => {
    expect(validateServiceName("Hello-Service")).toBe("hello-service");
    expect(() => validateServiceName("-bad")).toThrow();
    expect(validateServicePort(8081)).toBe(8081);
    expect(() => validateServicePort(8080)).toThrow();
  });

  it("serves discovery and proxies only registered services", async () => {
    const upstream = createServer((request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ path: request.url, method: request.method }));
    });
    const upstreamPort = await listen(upstream);
    const root = mkdtempSync(resolve(tmpdir(), "portzero-services-test-"));
    roots.push(root);
    const registry = new ServiceRegistry(root);
    registry.upsert({
      format: "portzero.service/1",
      version: "0.1.0",
      id: "svc-test",
      name: "test-service",
      habitatId: "i-001",
      guestAddress: "127.0.0.1",
      port: upstreamPort,
      command: "test",
      healthPath: "/health",
      status: "running",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      logPath: "/tmp/test.log",
      url: "http://127.0.0.1:18080/s/svc-test/",
    });
    expect(registry.findByHost("svc-test.pz.internal")?.id).toBe("svc-test");
    expect(registry.findByHost("test-service.i-001.pz.internal")?.id).toBe("svc-test");
    expect(registry.findByHost("test-service.pz.internal")?.id).toBe("svc-test");
    expect(registry.findByHost("unknown.pz.internal")).toBeUndefined();
    expect(registry.dnsRecords("10.200.0.1").length).toBeGreaterThanOrEqual(3);
    const gateway = new InternalGateway({
      registry,
      host: "127.0.0.1",
      port: 18080,
      targetResolver: () => `http://127.0.0.1:${upstreamPort}`,
    });
    await gateway.start();
    try {
      const discovery = await fetch("http://127.0.0.1:18080/services");
      expect(discovery.status).toBe(200);
      const body = (await discovery.json()) as { services: { id: string }[] };
      expect(body.services[0].id).toBe("svc-test");
      const routed = await fetch("http://127.0.0.1:18080/s/svc-test/hello?x=1");
      expect(routed.status).toBe(200);
      expect(await routed.json()).toEqual({ path: "/hello?x=1", method: "GET" });
      const missing = await fetch("http://127.0.0.1:18080/s/svc-missing/");
      expect(missing.status).toBe(404);
      const post = await fetch("http://127.0.0.1:18080/s/svc-test/hello", { method: "POST" });
      expect(post.status).toBe(405);
    } finally {
      await gateway.stop();
    }
  });
});
