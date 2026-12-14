import { Resolver } from "node:dns/promises";
import { afterEach, describe, expect, it } from "vitest";
import { InternalDns } from "./dns";

const servers: InternalDns[] = [];

afterEach(async () => {
  while (servers.length > 0) await (servers.pop() as InternalDns).stop();
});

describe("internal DNS", () => {
  it("resolves registered service names to the host gateway and rejects unknown names", async () => {
    const dns = new InternalDns({
      host: "127.0.0.1",
      port: 0,
      records: [
        { name: "svc-test.pz.internal", address: "10.200.0.1" },
        { name: "registry.i-001.pz.internal", address: "10.200.0.1" },
      ],
    });
    const address = await dns.start();
    servers.push(dns);
    const resolver = new Resolver();
    resolver.setServers([`127.0.0.1:${address.port}`]);
    expect(await resolver.resolve4("svc-test.pz.internal")).toEqual(["10.200.0.1"]);
    expect(await resolver.resolve4("registry.i-001.pz.internal")).toEqual(["10.200.0.1"]);
    await expect(resolver.resolve4("missing.pz.internal")).rejects.toThrow();
    expect(dns.size).toBe(2);
    expect(dns.names).toContain("svc-test.pz.internal");
  });

  it("updates records without restarting the listener", async () => {
    const dns = new InternalDns({ host: "127.0.0.1", port: 0 });
    const address = await dns.start();
    servers.push(dns);
    dns.setRecords([{ name: "git.pz.internal", address: "10.200.0.1" }]);
    const resolver = new Resolver();
    resolver.setServers([`127.0.0.1:${address.port}`]);
    expect(await resolver.resolve4("git.pz.internal")).toEqual(["10.200.0.1"]);
  });
});
