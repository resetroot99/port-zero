import { request } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import {
  EgressGateway,
  destinationAllowed,
  egressPolicyFromEnv,
  isPrivateAddress,
  methodAllowed,
} from "./egress";

const gateways: EgressGateway[] = [];

afterEach(async () => {
  while (gateways.length > 0) await gateways.pop()?.stop();
});

function proxyRequest(port: number, path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolvePromise, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port,
        method: "GET",
        path,
        headers: { host: "example.com" },
      },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          body += chunk;
        });
        response.on("end", () => resolvePromise({ status: response.statusCode ?? 0, body }));
      },
    );
    req.on("error", reject);
    req.end();
  });
}

describe("egress policy", () => {
  it("classifies private IPv4 and IPv6 destinations", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1"]) {
      expect(isPrivateAddress(address), address).toBe(true);
    }
    for (const address of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) {
      expect(isPrivateAddress(address), address).toBe(false);
    }
  });

  it("enforces public internet, allowlists, and read-only methods", () => {
    expect(destinationAllowed("example.com", { allowPublicInternet: true }).allowed).toBe(true);
    expect(destinationAllowed("example.com", { allowPublicInternet: false }).allowed).toBe(false);
    expect(destinationAllowed("docs.example.com", { allowlist: ["example.com"] }).allowed).toBe(true);
    expect(destinationAllowed("other.example", { allowlist: ["example.com"] }).allowed).toBe(false);
    expect(destinationAllowed("localhost", { allowPublicInternet: true }).allowed).toBe(false);
    expect(destinationAllowed("127.0.0.1", { allowPublicInternet: true }).allowed).toBe(false);
    expect(methodAllowed("GET", {})).toBe(true);
    expect(methodAllowed("HEAD", {})).toBe(true);
    expect(methodAllowed("POST", {})).toBe(false);
    expect(methodAllowed("POST", { allowedMethods: ["GET", "POST"] })).toBe(true);
  });

  it("reads a conservative default policy from the environment", () => {
    const policy = egressPolicyFromEnv({ PORTZERO_EGRESS_ALLOWLIST: "example.com, docs.example.com" });
    expect(policy.allowlist).toEqual(["example.com", "docs.example.com"]);
    expect(policy.allowedMethods).toEqual(["GET", "HEAD", "OPTIONS"]);
    expect(policy.allowPublicInternet).toBe(true);
  });

  it("denies a private destination at the live proxy boundary", async () => {
    const gateway = new EgressGateway({
      host: "127.0.0.1",
      port: 19081,
      policy: { allowPublicInternet: true },
    });
    gateways.push(gateway);
    await gateway.start();
    const result = await proxyRequest(19081, "http://127.0.0.1:19082/private");
    expect(result.status).toBe(403);
    expect(result.body).toContain("private-address");
  });
});
