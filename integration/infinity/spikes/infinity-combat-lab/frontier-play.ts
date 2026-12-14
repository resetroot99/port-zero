import { frontierAnchor, frontierReachable, frontierWalkable, generateFrontier, type FrontierRegion, type GeneratorVersion } from '../infinity-core/frontier.ts';
import { TRACE_BUDGET, type Journal } from '../infinity-core/covenant.ts';
import { foundryCell } from '../infinity-core/foundry.ts';
import { unseenSite } from '../infinity-core/eclipse.ts';
import { refugeSite } from '../infinity-core/refuge.ts';
import { currentsSite } from '../infinity-core/currents.ts';
import { advanceTraveler, createCombat, distance, groundPoint, type Combat, type Input, type Point } from './combat.ts';

export function enterFrontier(address: string, version: GeneratorVersion = 1, region = generateFrontier(address, version)) {
  if (!frontierReachable(region)) throw new Error('Frontier layout is unreachable');
  const state = createCombat();
  state.status = 'running';
  state.player = groundPoint(frontierAnchor(region.entrance));
  return { region, state };
}

export function moveFrontier(region: FrontierRegion, state: Combat, direction: Input['direction'], equipment: Journal['equipment']) {
  const before = { ...state.player };
  advanceTraveler(state, { direction, dash: false, pulse: false }, undefined, equipment === 'drive' ? 1.25 : 1);
  const { x, y } = state.player;
  if (!frontierWalkable(region, x, y)) {
    if (frontierWalkable(region, x, before.y)) state.player.y = before.y;
    else if (frontierWalkable(region, before.x, y)) state.player.x = before.x;
    else state.player = before;
  }
}

export function frontierInteraction(region: FrontierRegion, player: Point, journal: Journal) {
  if (region.veil === 6) {
    const currents = currentsSite(region.address, journal.refuges, journal.crossings);
    if (currents) {
      if (distance(player, groundPoint(frontierAnchor(currents.transport))) <= 30) return { kind: 'halt' as const };
      if (distance(player, groundPoint(frontierAnchor(currents.ledger))) <= 30) return { kind: 'ledger' as const };
      if (distance(player, groundPoint(frontierAnchor(currents.cargo))) <= 30) return { kind: 'cargo' as const };
    }
  }
  if (region.veil === 4) {
    const refuge = refugeSite(region.address, journal.foundries, journal.crossings);
    if (refuge) {
      if (distance(player, groundPoint(frontierAnchor(refuge.marker))) <= 30) return { kind: 'refuge-marker' as const };
      if (distance(player, groundPoint(frontierAnchor(refuge.chamber))) <= 30) return { kind: 'refuge-chamber' as const };
    }
  }
  const unseen = unseenSite(region, journal.accords);
  if (unseen) {
    if (distance(player, groundPoint(frontierAnchor(unseen.lens))) <= 30) return { kind: 'lens' as const };
    if (distance(player, groundPoint(frontierAnchor(unseen.chart))) <= 30) return { kind: 'chart' as const };
  }
  const site = foundryCell(region);
  if (site !== null && distance(player, groundPoint(frontierAnchor(site))) <= 32) return { kind: 'foundry' as const };
  if (!journal.attuned.includes(region.address) && journal.attuned.length < TRACE_BUDGET &&
      distance(player, groundPoint(frontierAnchor(region.trace.cell))) <= (journal.equipment === 'lens' ? 52 : 24)) {
    return { kind: 'trace' as const };
  }
  const portal = region.portals.find(exit => distance(player, groundPoint(frontierAnchor(exit.cell))) <= 24);
  return portal ? { kind: 'portal' as const, portal } : null;
}
