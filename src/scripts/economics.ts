import {
  calculateBrief,
  formatCurrency,
  formatPercent,
  SEASON_TARGET,
} from "../lib/economics";

const root = document.querySelector<HTMLElement>("[data-calc]");

if (root) {
  const form = root.querySelector<HTMLFormElement>("[data-calc-form]");
  const inputs = Array.from(root.querySelectorAll<HTMLInputElement>("[data-input]"));
  const output = (name: string) => root.querySelector<HTMLElement>(`[data-output="${name}"]`);

  const read = () => {
    const values: Record<string, number> = {};
    inputs.forEach((input) => {
      values[input.dataset.input ?? ""] = Number(input.value);
    });
    return calculateBrief({
      price: values.price ?? 0,
      compute: values.compute ?? 0,
      review: values.review ?? 0,
      leases: values.leases ?? 0,
      feePct: values.feePct ?? 0,
      volume: values.volume ?? 0,
    });
  };

  const update = () => {
    const result = read();
    output("contribution")!.textContent = formatCurrency(result.contributionPerBrief);
    output("revenue")!.textContent = formatCurrency(result.price);
    output("compute")!.textContent = `−${formatCurrency(result.compute)}`;
    output("review")!.textContent = `−${formatCurrency(result.review)}`;
    output("leases")!.textContent = `−${formatCurrency(result.leases)}`;
    output("fee")!.textContent = `−${formatCurrency(result.feeAmount)}`;
    output("contribution-line")!.textContent = formatCurrency(result.contributionPerBrief);
    output("margin")!.textContent = formatPercent(result.marginPct);
    output("break-even")!.textContent = formatCurrency(result.breakEvenPrice, 2);
    output("season-label")!.textContent = `${formatCurrency(result.revenue)} / ${formatCurrency(SEASON_TARGET)}`;
    output("bar")!.style.width = `${Math.min(Math.max(result.seasonProgressPct, 0), 100)}%`;
    output("progress")!.textContent =
      result.seasonProgressPct >= 100
        ? `${result.volume} briefs × ${formatCurrency(result.price)} = ${formatCurrency(result.revenue)}. The first target is met on paper. Paper is not payment.`
        : `${result.volume} briefs × ${formatCurrency(result.price)} = ${formatCurrency(result.revenue)}. ${formatPercent(Math.max(0, 100 - result.seasonProgressPct), 0)} of the target remains on paper.`;

    const big = root.querySelector<HTMLElement>("[data-calc-big]");
    big?.classList.toggle("is-negative", result.contributionPerBrief < 0);

    const meter = root.querySelector<HTMLElement>("[data-meter]");
    meter?.setAttribute("aria-valuenow", String(Math.min(Math.max(result.seasonProgressPct, 0), 100)));
  };

  form?.addEventListener("input", update);
  form?.addEventListener("submit", (event) => event.preventDefault());
  root.querySelector<HTMLButtonElement>("[data-calc-reset]")?.addEventListener("click", () => {
    const defaults: Record<string, number> = {
      price: 100,
      compute: 18,
      review: 25,
      leases: 4,
      feePct: 3,
      volume: 10,
    };
    inputs.forEach((input) => {
      input.value = String(defaults[input.dataset.input ?? ""] ?? 0);
    });
    update();
  });

  update();
}
