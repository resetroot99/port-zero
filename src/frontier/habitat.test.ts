import { describe, expect, it } from "vitest";
import {
  DEFAULT_HABITAT_LIMITS,
  allocateAddressIndex,
  buildBwrapArgs,
  buildHabitatArgv,
  habitatAddresses,
  interfaceNames,
  validateHabitatId,
  type HabitatRecord,
} from "./habitat";

const record: HabitatRecord = {
  format: "portzero.habitat/1",
  version: "0.1.0",
  id: "i-001",
  inhabitantId: "I-001",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  workspace: "/tmp/portzero/i-001/workspace",
  shared: "/tmp/portzero/shared",
  netns: "pz-i-001",
  hostInterface: "pzh12345678",
  guestInterface: "pzg12345678",
  hostAddress: "10.200.2.1",
  guestAddress: "10.200.2.2",
  gatewayAddress: "10.200.0.1",
  addressIndex: 2,
  browserPort: 9222,
  cgroupPath: "/sys/fs/cgroup/portzero/i-001",
  status: "ready",
  limits: DEFAULT_HABITAT_LIMITS,
};

describe("habitat construction", () => {
  it("validates IDs and allocates a bounded private address", () => {
    expect(validateHabitatId("I-001")).toBe("i-001");
    expect(() => validateHabitatId("../host")).toThrow();
    expect(() => validateHabitatId("-bad")).toThrow();
    expect(interfaceNames("i-001").host).toMatch(/^pzh[0-9a-f]{8}$/);
    expect(habitatAddresses(2)).toEqual({ host: "10.200.2.1", guest: "10.200.2.2", gateway: "10.200.0.1" });
    expect(allocateAddressIndex([2, 3])).toBe(4);
  });

  it("builds a root with no host home and no network bypass", () => {
    const args = buildBwrapArgs(record, "id; node --version");
    expect(args).toContain("--unshare-user");
    expect(args).toContain("--unshare-pid");
    expect(args).not.toContain("--unshare-net");
    expect(args).toContain("--ro-bind");
    expect(args).toContain("/workspace");
    expect(args).toContain("/shared");
    expect(args).toContain("HTTP_PROXY");
    expect(args).toContain("http://10.200.0.1:3128");
    expect(args.join(" ")).not.toContain("/home/ubuntu");
    expect(args.slice(-3)).toEqual(["/bin/bash", "-lc", "id; node --version"]);
  });

  it("uses a cgroup wrapper and bounded resource limits", () => {
    const args = buildHabitatArgv(record, "id", { root: true, cgroupPath: record.cgroupPath });
    expect(args).toContain("ip");
    expect(args).toContain("netns");
    expect(args).toContain("pz-i-001");
    expect(args).toContain("setpriv");
    expect(args).toContain("prlimit");
    expect(args).not.toContain("--as=6442450944");
    expect(args).toContain("--nproc=2048");
    expect(args).toContain("sh");
    expect(args.join(" ")).toContain("cgroup.procs");
    expect(args).toContain("bwrap");
  });

  it("can create a network-disabled nested namespace for diagnostics", () => {
    const args = buildBwrapArgs(record, "id", { networkEnabled: false });
    expect(args).toContain("--unshare-net");
  });
});
