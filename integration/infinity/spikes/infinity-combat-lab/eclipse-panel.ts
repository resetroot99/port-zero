import type { Journal } from '../infinity-core/covenant.ts';
import { eclipsePhase, observeEclipse, orbitPair, unseenSite } from '../infinity-core/eclipse.ts';
import type { FrontierRegion } from '../infinity-core/frontier.ts';
import { drawEclipseOverlay } from './eclipse-draw.ts';

type Place = 'lens' | 'chart' | null;
type Contact = { journal: Journal; region: FrontierRegion; place: Place };

export function createEclipsePanel(contact: () => Contact | null, save: () => void, travel: (address: string) => void) {
  const panel = document.querySelector<HTMLElement>('#eclipse-panel')!;
  const clue = document.querySelector<HTMLParagraphElement>('#eclipse-clue')!;
  const action = document.querySelector<HTMLButtonElement>('#eclipse-action')!;
  const observe = document.querySelector<HTMLFormElement>('#eclipse-observe')!;
  const watch = document.querySelector<HTMLSelectElement>('#eclipse-watch')!;
  const result = document.querySelector<HTMLParagraphElement>('#eclipse-result')!;
  let address = '';
  let requestedWatch = 0;

  action.addEventListener('click', () => {
    const active = contact();
    if (!active?.place) return;
    const { journal, region, place } = active;
    const phase = eclipsePhase(journal, region.address);
    if (place === 'lens' && phase === 'befriended') {
      const site = unseenSite(region, journal.accords);
      if (site) travel(site.settlement);
      return;
    }
    const next = place === 'chart' && phase === 'scanned' ? 'charted' :
      place === 'lens' && phase === null ? 'scanned' : place === 'lens' && phase === 'revealed' ? 'befriended' : null;
    if (next && observeEclipse(journal, region, next)) save();
  });

  observe.addEventListener('submit', event => {
    event.preventDefault();
    const active = contact();
    if (active?.place !== 'lens' || eclipsePhase(active.journal, active.region.address) !== 'charted') return;
    requestedWatch = Number(watch.value);
    if (observeEclipse(active.journal, active.region, 'revealed', requestedWatch)) {
      result.textContent = '';
      save();
    } else {
      result.textContent = 'No eclipse at that watch. Try the watch marked by the archive.';
    }
  });

  return (ctx: CanvasRenderingContext2D, journal: Journal, region: FrontierRegion, place: Place) => {
    const site = unseenSite(region, journal.accords);
    const phase = eclipsePhase(journal, region.address);
    panel.hidden = !site || !place;
    if (!site) return;
    const pair = orbitPair(region);
    if (address !== region.address) {
      address = region.address;
      requestedWatch = 0;
      watch.replaceChildren(...Array.from({ length: pair.cycle }, (_, index) => new Option(`Watch ${index + 1}`, String(index))));
      result.textContent = '';
    }
    drawEclipseOverlay(ctx, region, site, phase, requestedWatch);
    if (panel.hidden) return;
    let copy = '';
    let button = '';
    observe.hidden = place !== 'lens' || phase !== 'charted';
    if (observe.hidden && result.textContent) result.textContent = '';

    if (place === 'chart') {
      if (phase === null) copy = 'Orbital archive. Scan the bent starlight at the other marker to identify the orbit pair.';
      else if (phase === 'scanned') {
        copy = 'The archive has a diagram for the pair you scanned.';
        button = 'Read eclipse chart';
      } else {
        copy = `The two moons cross the marked line together at Watch ${pair.eclipse + 1}. Return to the lens to observe it.`;
      }
    } else if (phase === null) {
      copy = 'A shape passes through the light without casting a shadow.';
      button = 'Scan bent starlight';
    } else if (phase === 'scanned') {
      copy = `The Interpreter measures one orbit every ${pair.inner} watches and the other every ${pair.outer}. Check the orbital archive across the passage.`;
    } else if (phase === 'charted') {
      copy = `The archive predicts Watch ${pair.eclipse + 1}. Set the watch to see what crosses the light.`;
    } else if (phase === 'revealed') {
      copy = '“My name is Ember. I was waiting for the light to fall quiet.”';
      button = 'Greet Ember';
    } else {
      copy = 'Ember remembers your greeting and offers a signal back to the accord settlement.';
      button = 'Follow Ember’s signal';
    }
    if (clue.textContent !== copy) clue.textContent = copy;
    action.hidden = !button;
    if (action.textContent !== button) action.textContent = button;
  };
}
