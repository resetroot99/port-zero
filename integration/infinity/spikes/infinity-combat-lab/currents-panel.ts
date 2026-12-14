import type { Journal } from '../infinity-core/covenant.ts';
import { canObserve, CURRENTS_EVIDENCE, currentsSite, interactWithCurrents, type EvidenceId } from '../infinity-core/currents.ts';
import { frontierAnchor, type FrontierRegion } from '../infinity-core/frontier.ts';

export function createCurrentsPanel(contact: () => { journal: Journal; region: FrontierRegion; place: EvidenceId | null } | null,
  save: () => void, travel: (address: string) => void) {
  const panel = document.querySelector<HTMLElement>('#currents-panel')!;
  const account = document.querySelector<HTMLParagraphElement>('#currents-account')!;
  const observe = document.querySelector<HTMLButtonElement>('#currents-observe')!;
  const dispatch = document.querySelector<HTMLButtonElement>('#currents-dispatch')!;
  const back = document.querySelector<HTMLButtonElement>('#currents-return')!;
  const labels = { halt: 'Inspect halted ferry', ledger: 'Read transfer ledger', cargo: 'Check reserve cargo' };

  observe.addEventListener('click', () => {
    const active = contact();
    if (active?.place && interactWithCurrents(active.journal, active.region.address, active.place)) save();
  });
  dispatch.addEventListener('click', () => {
    const active = contact();
    if (active?.place === 'cargo' && interactWithCurrents(active.journal, active.region.address, 'dispatch')) save();
  });
  back.addEventListener('click', () => {
    const active = contact();
    if (!active?.place) return;
    const site = currentsSite(active.region.address, active.journal.refuges, active.journal.crossings);
    if (site) travel(site.settlement);
  });

  return (ctx: CanvasRenderingContext2D, region: FrontierRegion, journal: Journal, place: EvidenceId | null) => {
    const site = region.veil === 6 ? currentsSite(region.address, journal.refuges, journal.crossings) : null;
    panel.hidden = !site || !place;
    if (!site) return;
    const record = journal.currents.find(item => item.address === region.address);
    const known = new Set(record?.evidence.map(item => item.id));
    const landmarks = [{ id: 'halt', cell: site.transport }, { id: 'ledger', cell: site.ledger }, { id: 'cargo', cell: site.cargo }] as const;
    landmarks.forEach(({ id, cell }, index) => {
      const { x, z } = frontierAnchor(cell);
      ctx.strokeStyle = known.has(id) ? '#a6f4dd' : '#d2bfdc';
      ctx.strokeRect(x - 15, z - 11, 30, 22);
      ctx.fillStyle = ctx.strokeStyle;
      for (let line = 0; line <= index; line++) ctx.fillRect(x - 8, z - 5 + line * 5, 16, 2);
    });
    if (!place) return;
    const verified = known.size === CURRENTS_EVIDENCE.length;
    let copy: string;
    if (record?.dispatchedAt != null) copy = 'The reserve cargo was sent to Equilibrium. Its arrival is recorded in the settlement ledger.';
    else if (verified) copy = 'The time stamps match. The guide took the ferry out of service after its coolant failed and moved the food into the lower bay. The reserve is intact.';
    else if (!known.has('halt')) copy = 'An attendant suspects the guide ruined the shipment. Inspect the ferry to find a record of what happened.';
    else if (known.has('ledger')) copy = 'The transfer ledger records a coolant fault before the ferry was halted. The lower bay should still hold the reserve.';
    else if (known.has('cargo')) copy = 'The dated seal shows the reserve arrived intact. Check the transfer ledger to see why it was moved.';
    else copy = 'The ferry log confirms the stop. The transfer ledger and the reserve seal can tell you why.';
    if (account.textContent !== copy) account.textContent = copy;
    observe.hidden = !canObserve<EvidenceId>(CURRENTS_EVIDENCE, known, place);
    if (observe.textContent !== labels[place]) observe.textContent = labels[place];
    dispatch.hidden = place !== 'cargo' || !verified || record?.dispatchedAt != null;
  };
}
