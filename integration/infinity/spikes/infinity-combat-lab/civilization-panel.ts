import { proposeInvestment, replayCivilization, type CivilAction, type Investment } from '../infinity-core/civilization.ts';
import type { Journal } from '../infinity-core/covenant.ts';
import { foundryCell, type Restoration } from '../infinity-core/foundry.ts';
import { frontierAnchor, type FrontierRegion } from '../infinity-core/frontier.ts';
import { pairedRefuge } from '../infinity-core/refuge.ts';

function historyLabel(kind: 'harvest' | 'shortage' | CivilAction, amount: number) {
  switch (kind) {
    case 'harvest': return `The growers brought in ${amount} food.`;
    case 'shortage': return amount ? `${amount} workers left after a short harvest.` : 'The remaining workers drew down the last reserves.';
    case 'stores': return 'The council opened a new storehouse.';
    case 'grid': return 'The workshop extended the power grid.';
    case 'welcome': return 'Four Stillwater residents joined the settlement.';
    case 'archive': return 'Stillwater’s residents sent a copy of their historical records.';
    case 'cargo': return amount ? `The repaired freight route delivered ${amount} food to the stores.` : 'The freight cargo arrived after the stores filled.';
  }
}

export function createCivilizationPanel(contact: () => { journal: Journal; site: Restoration } | null,
  save: () => void, travel: (address: string) => void) {
  const panel = document.querySelector<HTMLDetailsElement>('#settlement-panel')!;
  const inventory = document.querySelector<HTMLParagraphElement>('#settlement-inventory')!;
  const history = document.querySelector<HTMLParagraphElement>('#settlement-history')!;
  const status = document.querySelector<HTMLParagraphElement>('#settlement-investment')!;
  const stores = document.querySelector<HTMLButtonElement>('#fund-stores')!;
  const grid = document.querySelector<HTMLButtonElement>('#fund-grid')!;
  const visit = document.querySelector<HTMLButtonElement>('#visit-refuge')!;
  let snapshot: { key: string; value: ReturnType<typeof replayCivilization> } | null = null;

  function invest(action: Investment) {
    const active = contact();
    if (!active) return;
    const event = proposeInvestment(active.site, active.journal.crossings, active.journal.interventions, action);
    if (event) {
      active.journal.interventions.push(event);
      save();
    }
  }
  stores.addEventListener('click', () => invest('stores'));
  grid.addEventListener('click', () => invest('grid'));
  visit.addEventListener('click', () => {
    const active = contact();
    if (active) travel(pairedRefuge(active.site.address));
  });

  return (ctx: CanvasRenderingContext2D, region: FrontierRegion, journal: Journal, nearby: boolean) => {
    const site = journal.foundries.find(candidate => candidate.address === region.address && journal.crossings - candidate.crossing >= 4);
    panel.hidden = !site || !nearby;
    if (!site) {
      panel.open = false;
      return;
    }
    const key = `${site.address}/${journal.crossings}/${journal.interventions.length}`;
    if (snapshot?.key !== key) snapshot = { key, value: replayCivilization(site, journal.crossings, journal.interventions) };
    const { value } = snapshot;
    const cell = foundryCell(region);
    if (cell !== null) {
      const { x, z } = frontierAnchor(cell);
      ctx.fillStyle = '#d9b779';
      for (let index = 0; index < value.storage; index++) ctx.fillRect(x - 18 + index * 13, z - 41, 9, 7);
      ctx.fillStyle = '#88ecd5';
      for (let index = 0; index < value.grid; index++) ctx.fillRect(x + 34, z - 16 + index * 13, 8, 8);
    }
    if (panel.hidden || !panel.open) return;
    const supplies = `Cycle ${value.epoch + 1} · ${value.population} residents (${value.workers} workers, ${value.dependents} dependents) · ` +
      `${value.food}/${value.capacity} food · ${value.alloy} alloy · Grid ${value.grid}`;
    if (inventory.textContent !== supplies) inventory.textContent = supplies;
    const record = value.history.slice(-3).map(item => historyLabel(item.kind, item.amount)).join(' ');
    if (history.textContent !== record) history.textContent = record;
    stores.disabled = value.invested || value.alloy < 2 || value.storage >= 3;
    grid.disabled = value.invested || value.alloy < 3 || value.grid >= 3;
    const message = value.invested ? 'The council has funded a project this cycle. Take two linked passages to see the next harvest.' :
      'Stores hold more food for lean harvests. Grid upgrades increase harvests and alloy production.';
    if (status.textContent !== message) status.textContent = message;
  };
}
