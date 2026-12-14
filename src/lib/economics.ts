export const SEASON_TARGET = 1000;

export type BriefInputs = {
  price: number;
  compute: number;
  review: number;
  leases: number;
  feePct: number;
  volume: number;
};

export type BriefResult = {
  price: number;
  compute: number;
  review: number;
  leases: number;
  feePct: number;
  volume: number;
  feeAmount: number;
  fixedCosts: number;
  totalCostPerBrief: number;
  contributionPerBrief: number;
  marginPct: number;
  breakEvenPrice: number;
  revenue: number;
  totalContribution: number;
  seasonProgressPct: number;
};

const clamp = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
};

export function calculateBrief(inputs: BriefInputs): BriefResult {
  const price = clamp(inputs.price, 0, 100000);
  const compute = clamp(inputs.compute, 0, 100000);
  const review = clamp(inputs.review, 0, 100000);
  const leases = clamp(inputs.leases, 0, 100000);
  const feePct = clamp(inputs.feePct, 0, 90);
  const volume = Math.round(clamp(inputs.volume, 0, 10000));

  const feeAmount = price * (feePct / 100);
  const fixedCosts = compute + review + leases;
  const totalCostPerBrief = fixedCosts + feeAmount;
  const contributionPerBrief = price - totalCostPerBrief;
  const marginPct = price === 0 ? 0 : (contributionPerBrief / price) * 100;
  const breakEvenPrice =
    feePct >= 100 ? Number.POSITIVE_INFINITY : fixedCosts / (1 - feePct / 100);
  const revenue = price * volume;
  const totalContribution = contributionPerBrief * volume;
  const seasonProgressPct = (revenue / SEASON_TARGET) * 100;

  return {
    price,
    compute,
    review,
    leases,
    feePct,
    volume,
    feeAmount,
    fixedCosts,
    totalCostPerBrief,
    contributionPerBrief,
    marginPct,
    breakEvenPrice,
    revenue,
    totalContribution,
    seasonProgressPct,
  };
}

export function formatCurrency(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}
