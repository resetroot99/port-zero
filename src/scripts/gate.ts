import { issueVisa } from "../lib/visa";
import type { RoleId } from "../data/roles";

const root = document.querySelector<HTMLElement>("[data-gate]");

if (root) {
  const form = root.querySelector<HTMLFormElement>("[data-gate-form]");
  const visa = root.querySelector<HTMLElement>("[data-visa]");
  const placeholder = root.querySelector<HTMLElement>("[data-visa-placeholder]");
  let currentSummary = "";

  const text = (name: string) => root.querySelector<HTMLElement>(`[data-visa-${name}]`);

  const fillList = (name: string, items: string[]) => {
    const list = root.querySelector<HTMLUListElement>(`[data-visa-${name}]`);
    if (!list) return;
    list.innerHTML = "";
    items.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      list.appendChild(li);
    });
  };

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const result = issueVisa({
      name: String(data.get("name") ?? ""),
      roleId: String(data.get("roleId") ?? "guest") as RoleId,
      reason: String(data.get("reason") ?? ""),
    });

    text("pass")!.textContent = result.passNumber;
    text("holder")!.textContent = result.holder;
    text("class")!.textContent = result.role.visaClass;
    text("role")!.textContent = result.role.name;
    text("issued")!.textContent = result.issued;
    text("status")!.textContent = result.status;
    text("hash")!.textContent = result.hash;
    text("reason")!.textContent = result.reason;
    const warning = text("warning");
    if (warning) warning.hidden = !result.needsMore;

    fillList("rights", result.role.rights);
    fillList("obligations", result.role.obligations);

    currentSummary = [
      "PORT ZERO — SIMULATED GATE PASS",
      `Pass: ${result.passNumber}`,
      `Holder: ${result.holder}`,
      `Role: ${result.role.name} (${result.role.visaClass})`,
      `Issued: ${result.issued}`,
      `Status: ${result.status}`,
      `Hash: ${result.hash}`,
      "",
      `Answer: ${result.reason}`,
      "",
      "Rights:",
      ...result.role.rights.map((item) => `- ${item}`),
      "",
      "Obligations:",
      ...result.role.obligations.map((item) => `- ${item}`),
      "",
      "This is a design artifact, not an application or a promise of entry.",
    ].join("\n");

    if (placeholder) placeholder.hidden = true;
    if (visa) {
      visa.hidden = false;
      visa.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });

  root.querySelector<HTMLButtonElement>("[data-gate-reset]")?.addEventListener("click", () => {
    form?.reset();
    if (visa) visa.hidden = true;
    if (placeholder) placeholder.hidden = false;
    currentSummary = "";
  });

  root.querySelector<HTMLButtonElement>("[data-visa-download]")?.addEventListener("click", () => {
    if (!currentSummary) return;
    const blob = new Blob([currentSummary], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "port-zero-simulated-pass.txt";
    link.click();
    URL.revokeObjectURL(url);
  });

  root.querySelector<HTMLButtonElement>("[data-visa-copy]")?.addEventListener("click", async (event) => {
    if (!currentSummary) return;
    const button = event.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(currentSummary);
      const original = button.textContent;
      button.textContent = "Copied.";
      window.setTimeout(() => {
        button.textContent = original;
      }, 1600);
    } catch {
      button.textContent = "Copy failed — select the text.";
    }
  });
}
