import type { Journal } from '../infinity-core/covenant.ts';
import { frontierAnchor, type FrontierRegion } from '../infinity-core/frontier.ts';
import { interactWithRefuge, refugeClock, refugeSite, type RefugeOutcome } from '../infinity-core/refuge.ts';
import { currentsDestination } from '../infinity-core/currents.ts';

type Place = 'refuge-marker' | 'refuge-chamber' | null;

export function createRefugePanel(contact: () => { journal: Journal; region: FrontierRegion; place: Place } | null,
  save: () => void, travel: (address: string) => void) {
  const panel = document.querySelector<HTMLElement>('#refuge-panel')!;
  const evidence = document.querySelector<HTMLParagraphElement>('#refuge-evidence')!;
  const action = document.querySelector<HTMLButtonElement>('#refuge-act')!;
  const welcome = document.querySelector<HTMLButtonElement>('#refuge-welcome')!;
  const archive = document.querySelector<HTMLButtonElement>('#refuge-archive')!;
  const back = document.querySelector<HTMLButtonElement>('#refuge-return')!;
  const freight = document.querySelector<HTMLButtonElement>('#refuge-freight')!;
  let checkedChit = '';

  action.addEventListener('click', () => {
    const active = contact();
    if (!active?.place) return;
    const { journal, region, place } = active;
    const record = journal.refuges.find(entry => entry.address === region.address);
    if (place === 'refuge-marker' && record?.awakenedAt != null) checkedChit = region.address;
    else if (interactWithRefuge(journal, region.address, place === 'refuge-marker' ? 'survey' : 'awaken')) save();
  });

  function choose(outcome: RefugeOutcome) {
    const active = contact();
    if (active?.place === 'refuge-chamber' && interactWithRefuge(active.journal, active.region.address, outcome)) save();
  }
  welcome.addEventListener('click', () => choose('welcome'));
  archive.addEventListener('click', () => choose('archive'));
  back.addEventListener('click', () => {
    const active = contact();
    if (!active?.place) return;
    const site = refugeSite(active.region.address, active.journal.foundries, active.journal.crossings);
    if (site) travel(site.settlement.address);
  });
  freight.addEventListener('click', () => {
    const active = contact();
    if (active?.place && active.journal.refuges.some(record => record.address === active.region.address && record.outcome !== null)) {
      travel(currentsDestination(active.region.address));
    }
  });

  return (ctx: CanvasRenderingContext2D, region: FrontierRegion, journal: Journal, place: Place) => {
    const site = region.veil === 4 ? refugeSite(region.address, journal.foundries, journal.crossings) : null;
    panel.hidden = !site || !place;
    if (!site) return;
    const record = journal.refuges.find(entry => entry.address === region.address);
    const marker = frontierAnchor(site.marker);
    const chamber = frontierAnchor(site.chamber);
    ctx.strokeStyle = '#e3cd90';
    ctx.strokeRect(marker.x - 13, marker.z - 13, 26, 26);
    ctx.beginPath();
    ctx.arc(chamber.x, chamber.z, 25, 0, 2 * Math.PI);
    ctx.strokeStyle = '#94e2e5';
    ctx.stroke();
    if (record) {
      ctx.fillStyle = '#93dce9';
      for (const x of [-12, 12]) {
        for (const y of [-9, 9]) ctx.fillRect(chamber.x + x - 3, chamber.z + y - 6, 6, 12);
      }
    }
    if (panel.hidden) return;

    let copy = '';
    let button = '';
    welcome.hidden = place !== 'refuge-chamber' || record?.awakenedAt == null || record?.outcome != null;
    archive.hidden = welcome.hidden;
    back.hidden = record?.outcome == null;
    freight.hidden = back.hidden;
    if (place === 'refuge-marker') {
      if (!record) {
        copy = 'The exchange plate carries two dates. Survey it to compare the sealed chamber with the outside ledger.';
        button = 'Survey exchange plate';
      } else {
        const clock = refugeClock(site.settlement, record.awakenedAt ?? record.surveyedAt);
        copy = `Sealed chamber · ${clock.chamberHours} hours elapsed. Outside ledger · ${clock.outsideYears} years elapsed. ` +
          (checkedChit === region.address ? 'The reader rejects the old transit chit. The harbor council now uses dock credits.' :
            'The old log names a transit guild. The current ledger names a harbor council.');
        if (record.awakenedAt !== null && checkedChit !== region.address) button = 'Try old transit chit';
      }
    } else if (!record) {
      copy = 'Four occupied chambers are sealed. Compare the dates at the exchange before opening them.';
    } else if (record.awakenedAt === null) {
      const clock = refugeClock(site.settlement, journal.crossings);
      copy = `Stable seals. The chamber clock has advanced ${clock.chamberHours} hours while the outside ledger has advanced ${clock.outsideYears} years. Open the chamber when you are ready.`;
      button = 'Wake the sleepers';
    } else if (!record.outcome) {
      copy = 'Tavi and the other three residents are awake. They offer to join Equilibrium or stay here and share a copy of their records.';
    } else {
      copy = record.outcome === 'welcome' ? 'Tavi’s group accepted homes in Equilibrium. Four residents were added to the settlement.' :
        'Tavi’s group chose to stay. A copy of their historical archive is now recorded in Equilibrium.';
    }
    if (evidence.textContent !== copy) evidence.textContent = copy;
    action.hidden = !button;
    if (action.textContent !== button) action.textContent = button;
  };
}
