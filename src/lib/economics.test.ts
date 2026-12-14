import { describe, expect, it } from "vitest";
import { calculateBrief, formatCurrency, formatPercent } from "./economics";
import { issueVisa } from "./visa";

describe("calculateBrief", () => {
  it("calculates the blueprint's $100 brief at a 50% contribution margin", () => {
    const result = calculateBrief({
      price: 100,
      compute: 18,
      review: 25,
      leases: 4,
      feePct: 3,
      volume: 10,
    });

    expect(result.feeAmount).toBe(3);
    expect(result.fixedCosts).toBe(47);
    expect(result.contributionPerBrief).toBe(50);
    expect(result.marginPct).toBe(50);
    expect(result.revenue).toBe(1000);
    expect(result.totalContribution).toBe(500);
    expect(result.seasonProgressPct).toBe(100);
  });

  it("calculates a break-even price that accounts for percentage fees", () => {
    const result = calculateBrief({
      price: 100,
      compute: 18,
      review: 25,
      leases: 4,
      feePct: 3,
      volume: 1,
    });

    expect(result.breakEvenPrice).toBeCloseTo(48.4536, 3);
  });

  it("clamps negative values and returns zero margin for a zero price", () => {
    const result = calculateBrief({
      price: 0,
      compute: -10,
      review: 0,
      leases: 0,
      feePct: 3,
      volume: 0,
    });

    expect(result.price).toBe(0);
    expect(result.compute).toBe(0);
    expect(result.marginPct).toBe(0);
    expect(result.breakEvenPrice).toBe(0);
  });
});

describe("formatting", () => {
  it("formats currency and percentages for the ledger", () => {
    expect(formatCurrency(100)).toBe("$100");
    expect(formatCurrency(48.45, 2)).toBe("$48.45");
    expect(formatPercent(50)).toBe("50.0%");
  });
});

describe("issueVisa", () => {
  it("issues a deterministic simulated pass with the selected role", () => {
    const first = issueVisa({
      name: "Ada Lovelace",
      roleId: "reviewer",
      reason: "I want to audit the source tables and the verifier notes.",
    });
    const second = issueVisa({
      name: "Ada Lovelace",
      roleId: "reviewer",
      reason: "I want to audit the source tables and the verifier notes.",
    });

    expect(first.passNumber).toBe(second.passNumber);
    expect(first.passNumber).toMatch(/^PZ-2026-[A-Z0-9]{6}$/);
    expect(first.role.id).toBe("reviewer");
    expect(first.status).toBe("SIMULATED — NOT SUBMITTED");
    expect(first.needsMore).toBe(false);
  });

  it("flags a short answer and changes the pass when the reason changes", () => {
    const short = issueVisa({
      name: "Ada Lovelace",
      roleId: "guest",
      reason: "Curious.",
    });
    const longer = issueVisa({
      name: "Ada Lovelace",
      roleId: "guest",
      reason: "I want to observe the first council session and read the ledger.",
    });

    expect(short.needsMore).toBe(true);
    expect(short.passNumber).not.toBe(longer.passNumber);
  });

  it("falls back to an unnamed applicant and the first role", () => {
    const visa = issueVisa({
      name: "   ",
      roleId: "unknown" as never,
      reason: "A sufficiently long reason to pass the threshold.",
    });

    expect(visa.holder).toBe("UNNAMED APPLICANT");
    expect(visa.role.id).toBe("guest");
  });
});
