import { advanceTraveler, createCombat, distance, groundPoint as plane, HEIGHT, pulseRadius, tickCombat, WIDTH, type Input, type Point } from './combat.ts';

import opening from './awakening.json' with { type: 'json' };
import interiorData from './interior.json' with { type: 'json' };
import { describeRegion, validateInterior, validateRegion } from '../infinity-core/manifest.ts';
import { childRegion, encodeAddress } from '../infinity-core/address.ts';
import { archiveDestination, archiveManifest, RECORD } from './archive.ts';
import { createRelay, gatePowered, RELAY, relayDestination, relayManifest, rotateRelay, type RelayAction } from './relay.ts';
import { HORIZON, horizonManifest, tuneNode, type Alignment } from './origin-secret.ts';

export const manifest = validateRegion(opening);
const region = describeRegion(manifest);
export const destination = encodeAddress(region.destination);
const originRelay = manifest.originRelay;
if (!originRelay || encodeAddress(childRegion(region.address, originRelay.passage.segment)) !== horizonManifest.address ||
    horizonManifest.bounds.width !== WIDTH || horizonManifest.bounds.depth !== HEIGHT) {
  throw new Error('The Origin relay must lead to the first horizon within the local movement bounds');
}
export const ORIGIN_RELAY = { console: plane(originRelay.console), nodes: originRelay.nodes.map(plane), passage: plane(originRelay.passage.at) };
export const interiorManifest = validateInterior(interiorData);
if (interiorManifest.address !== destination || interiorManifest.bounds.width !== WIDTH || interiorManifest.bounds.depth !== HEIGHT) {
  throw new Error('The miniature interior must match the passage destination and local movement bounds');
}
export const interiorDestination = encodeAddress(describeRegion(interiorManifest).destination);
if (relayManifest.address !== interiorDestination || relayManifest.bounds.width !== WIDTH || relayManifest.bounds.depth !== HEIGHT) {
  throw new Error('The relay must match the interior exit and local movement bounds');
}
if (archiveManifest.address !== relayDestination || archiveDestination !== manifest.address ||
    archiveManifest.bounds.width !== WIDTH || archiveManifest.bounds.depth !== HEIGHT) {
  throw new Error('The archive must connect the relay to Origin within the local movement bounds');
}
export const LUMEN_SPARK = plane(manifest.companion);
export const CHAIN_NODES = manifest.chain.map(plane);
export const GRAVITY_WELL = plane(manifest.gravity);
export const ESCAPE_GATE = plane(manifest.egress.at);
const SPARKS = manifest.hostiles.map(plane);
export const EVOLUTION_ENERGY = SPARKS.length;
export const INTERIOR = {
  star: plane(interiorManifest.star),
  lookout: plane(interiorManifest.lookout),
  secondLook: plane(interiorManifest.secondLook),
  distortion: plane(interiorManifest.distortion),
  egress: plane(interiorManifest.egress.at),
};

const OPENING = [0, 1, 2, 3, 4, 5, 6] as const;
const GUARDIAN_ECHO = [0, 3, 5] as const;
const LUMEN_ECHO = [1, 2, 4, 6] as const;
export const MOTIF_PITCHES = [220, 261.63, 293.66, 329.63, 392, 440, 523.25] as const;
export const BEAT_TICKS = 23;
const OPENING_END = 32 + OPENING.length * BEAT_TICKS;
const ECHO_GAP = 26;
const ECHO_END = (GUARDIAN_ECHO.length + LUMEN_ECHO.length) * BEAT_TICKS + ECHO_GAP;
const CHAIN_STEP = 16;
const CLOSE = 27;
const WIPE_RADIUS = 31;

export type Stage = 'awakening' | 'chain' | 'guardian' | 'echo' | 'escape' | 'interior' | 'relay' | 'archive' | 'origin-return' | 'horizon' | 'checkpoint';
export type JourneyAction = RelayAction | 'replay-record' | { type: 'tune-node'; note: number };
export type Signal = { sequence: readonly number[]; offset: number; sender: 'Artifact' | 'Guardian' | 'Lumen' | `Record ${string}` };

export function createJourney() {
  const combat = createCombat();
  combat.status = 'running';
  combat.player = plane(manifest.start);
  return {
    stage: 'awakening' as Stage,
    combat, elapsed: 0, lumenMet: false, chainStart: null as number | null, litNodes: 0, fall: 0,
    note: 'artifact' as 'artifact' | 'guardian' | 'lumen',
    started: false, energy: 0, evolved: false,
    interior: { observed: false, sawPresence: false, secondLook: false },
    relay: createRelay(),
    archive: { recordFound: false, replayStart: null as number | null },
    alignment: { progress: 0, mismatch: false, tunedAt: null } as Alignment,
    sawHorizon: false,
    sparks: SPARKS.map(position => ({ ...position, state: 'hostile' as 'hostile' | 'energy' | 'collected' })),
  };
}
export type Journey = ReturnType<typeof createJourney>;

export function restoreJourney(checkpoint: 'archive' | 'shelter'): Journey {
  const journey = createJourney();
  journey.started = true;
  journey.lumenMet = true;
  journey.evolved = true;
  journey.energy = EVOLUTION_ENERGY;
  journey.litNodes = CHAIN_NODES.length;
  journey.interior.observed = true;
  journey.interior.sawPresence = true;
  journey.relay.hasInterpreter = true;
  journey.archive.recordFound = true;
  if (checkpoint === 'archive') {
    journey.stage = 'archive';
    journey.combat.player = { ...RECORD.at };
  } else {
    journey.stage = 'checkpoint';
    journey.alignment.progress = RECORD.pulseOrder.length;
    journey.sawHorizon = true;
    journey.combat.player = { ...HORIZON.shelter };
    journey.combat.status = 'won';
  }
  return journey;
}

export function journeySignal(journey: Journey): Signal | null {
  if (journey.stage === 'awakening' && journey.started) {
    return { sequence: OPENING, offset: journey.elapsed - 32, sender: 'Artifact' };
  }
  if ((journey.stage === 'archive' || journey.stage === 'origin-return') && journey.archive.replayStart !== null) {
    return { sequence: RECORD.pulseOrder, offset: journey.elapsed - journey.archive.replayStart, sender: `Record ${RECORD.id}` };
  }
  if (journey.stage !== 'echo') return null;
  const lumenStart = GUARDIAN_ECHO.length * BEAT_TICKS + ECHO_GAP;
  return journey.elapsed < lumenStart
    ? { sequence: GUARDIAN_ECHO, offset: journey.elapsed, sender: 'Guardian' }
    : { sequence: LUMEN_ECHO, offset: journey.elapsed - lumenStart, sender: 'Lumen' };
}

export function currentNote(signal: Signal): number | null {
  return signal.offset < 0 ? null : signal.sequence[Math.floor(signal.offset / BEAT_TICKS)] ?? null;
}

export function retryGuardian(journey: Journey) {
  if (journey.stage !== 'guardian' || journey.combat.status !== 'lost') return;
  enterGuardian(journey);
}

function enterGuardian(journey: Journey) {
  journey.stage = 'guardian';
  journey.elapsed = 0;
  journey.combat = createCombat();
  journey.combat.status = 'running';
}

function startPassage(journey: Journey) {
  journey.stage = 'escape';
  journey.elapsed = 0;
  journey.combat = createCombat();
  journey.combat.status = 'running';
  journey.combat.player = { x: 222, y: 468 };
}

function enterInterior(journey: Journey) {
  journey.stage = 'interior';
  journey.elapsed = 0;
  journey.combat = createCombat();
  journey.combat.status = 'running';
  journey.combat.player = plane(interiorManifest.start);
}

function tickInterior(journey: Journey, input: Input) {
  advanceTraveler(journey.combat, { ...input, pulse: false, dash: false });
  const { player } = journey.combat;
  const observation = journey.interior;
  if (!observation.observed) {
    observation.observed = distance(player, INTERIOR.lookout) <= CLOSE;
    return;
  }
  if (!observation.sawPresence) {
    if (distance(player, INTERIOR.secondLook) <= CLOSE) observation.secondLook = true;
    observation.sawPresence = distance(player, INTERIOR.distortion) <= CLOSE;
    return;
  }
  if (distance(player, INTERIOR.egress) <= CLOSE) {
    journey.stage = 'relay';
    journey.elapsed = 0;
    journey.combat = createCombat();
    journey.combat.status = 'running';
    journey.combat.player = plane(relayManifest.start);
  }
}

function tickRelay(journey: Journey, input: Input, action: RelayAction | null) {
  advanceTraveler(journey.combat, { ...input, pulse: false, dash: false });
  const { player } = journey.combat;
  const relay = journey.relay;
  if (distance(player, RELAY.interpreter) <= CLOSE) relay.hasInterpreter = true;
  rotateRelay(relay, player, action);
  if (gatePowered(relay) && distance(player, RELAY.gate) <= CLOSE) {
    journey.stage = 'archive';
    journey.elapsed = 0;
    journey.combat = createCombat();
    journey.combat.status = 'running';
    journey.combat.player = plane(archiveManifest.start);
  }
}

function tickRecordReplay(journey: Journey, replay: boolean) {
  const { archive } = journey;
  if (!archive.recordFound) return;
  if (replay) archive.replayStart = journey.elapsed;
  if (archive.replayStart !== null && journey.elapsed - archive.replayStart >= RECORD.pulseOrder.length * BEAT_TICKS) {
    archive.replayStart = null;
  }
}

function tickArchive(journey: Journey, input: Input, replay: boolean) {
  advanceTraveler(journey.combat, { ...input, pulse: false, dash: false });
  const { archive } = journey;
  if (distance(journey.combat.player, RECORD.at) <= CLOSE) archive.recordFound = true;
  if (!archive.recordFound) return;
  tickRecordReplay(journey, replay);
  if (distance(journey.combat.player, RECORD.returnGate) <= CLOSE) {
    enterQuietRegion(journey, 'origin-return', plane(manifest.start));
    archive.replayStart = null;
  }
}

function enterQuietRegion(journey: Journey, stage: 'origin-return' | 'horizon', start: Point) {
  journey.stage = stage;
  journey.elapsed = 0;
  journey.combat = createCombat();
  journey.combat.status = 'running';
  journey.combat.player = start;
}

function tickOriginReturn(journey: Journey, input: Input, action: JourneyAction | null) {
  advanceTraveler(journey.combat, { ...input, pulse: false, dash: false });
  const { alignment, archive, combat, elapsed } = journey;
  tickRecordReplay(journey, action === 'replay-record');
  if (action && typeof action === 'object' && action.type === 'tune-node') {
    tuneNode(alignment, combat.player, ORIGIN_RELAY.console, archive.recordFound, action.note, elapsed);
    if (alignment.tunedAt === elapsed) archive.replayStart = null;
  }
  if (alignment.progress === RECORD.pulseOrder.length && distance(combat.player, ORIGIN_RELAY.passage) <= CLOSE) {
    enterQuietRegion(journey, 'horizon', plane(horizonManifest.start));
    archive.replayStart = null;
  }
}

function tickHorizon(journey: Journey, input: Input) {
  advanceTraveler(journey.combat, { ...input, pulse: false, dash: false });
  const { player } = journey.combat;
  if (distance(player, HORIZON.lookout) <= CLOSE) journey.sawHorizon = true;
  if (journey.sawHorizon && distance(player, HORIZON.shelter) <= CLOSE) {
    journey.stage = 'checkpoint';
    journey.combat.status = 'won';
  }
}

export function gravityPull(player: Point): Point {
  const x = GRAVITY_WELL.x - player.x;
  const y = GRAVITY_WELL.y - player.y;
  const separation = Math.hypot(x, y);
  if (!separation || separation > 205) return { x: 0, y: 0 };
  const strength = 2.8 * (1 - separation / 205) ** 1.15;
  return { x: x / separation * strength, y: y / separation * strength };
}

function tickSparks(journey: Journey) {
  const { player, pulse } = journey.combat;
  for (const spark of journey.sparks) {
    if (spark.state === 'collected') continue;
    const range = distance(player, spark);
    if (spark.state === 'hostile' && pulse && distance(pulse, spark) <= pulseRadius(pulse) + 6) {
      spark.state = 'energy';
    }
    if (spark.state === 'energy' && range < 10) {
      spark.state = 'collected';
      journey.energy++;
      continue;
    }
    const reach = spark.state === 'hostile' ? 230 : 120;
    if (range > 0 && range < reach) {
      const speed = spark.state === 'hostile' ? .7 : 5.8;
      const ratio = Math.min(1, speed / range);
      spark.x += (player.x - spark.x) * ratio;
      spark.y += (player.y - spark.y) * ratio;
    }
  }
  journey.evolved = journey.energy === EVOLUTION_ENERGY;
}

export function tickJourney(journey: Journey, input: Input, action: JourneyAction | null = null) {
  const combat = journey.combat;
  if (combat.status === 'lost' || journey.stage === 'checkpoint') return;
  if (!journey.started) {
    if (!input.direction.x && !input.direction.y) return;
    journey.started = true;
  }
  journey.elapsed++;
  if (journey.fall) journey.fall--;

  switch (journey.stage) {
    case 'awakening':
      advanceTraveler(combat, {
        ...input, dash: false,
        pulse: journey.sparks.some(spark => spark.state === 'hostile' && distance(combat.player, spark) < 134),
      });
      tickSparks(journey);
      if (distance(combat.player, LUMEN_SPARK) <= CLOSE) journey.lumenMet = true;
      if (journey.lumenMet && journey.evolved && journey.elapsed >= OPENING_END) {
        journey.stage = 'chain';
        journey.elapsed = 0;
      }
      break;

    case 'chain':
      advanceTraveler(combat, {
        ...input, dash: false,
        pulse: input.pulse || (journey.chainStart === null && distance(combat.player, CHAIN_NODES[0]) < 126),
      });
      if (journey.chainStart === null && combat.pulse &&
          distance(combat.pulse, CHAIN_NODES[0]) <= pulseRadius(combat.pulse) + 10) {
        journey.chainStart = journey.elapsed;
      }
      if (journey.chainStart !== null) {
        const elapsed = journey.elapsed - journey.chainStart;
        journey.litNodes = Math.min(CHAIN_NODES.length, 1 + Math.floor(elapsed / CHAIN_STEP));
        if (elapsed >= CHAIN_NODES.length * CHAIN_STEP + 15) enterGuardian(journey);
      }
      break;

    case 'guardian':
      tickCombat(combat, input, journey.evolved ? 20 : 15);
      if (combat.status === 'won') {
        journey.stage = 'echo';
        journey.elapsed = 0;
        journey.note = 'guardian';
      }
      break;

    case 'echo':
      if (journeySignal(journey)?.sender === 'Lumen') journey.note = 'lumen';
      if (journey.elapsed >= ECHO_END + 25) startPassage(journey);
      break;

    case 'escape':
      advanceTraveler(combat, { ...input, pulse: false }, gravityPull(combat.player));
      if (distance(combat.player, GRAVITY_WELL) <= WIPE_RADIUS) {
        startPassage(journey);
        journey.fall = 105;
      } else if (distance(combat.player, ESCAPE_GATE) <= CLOSE) {
        enterInterior(journey);
      }
      break;

    case 'interior':
      tickInterior(journey, input);
      break;

    case 'relay':
      tickRelay(journey, input, action === 'source' || action === 'receiver' ? action : null);
      break;

    case 'archive':
      tickArchive(journey, input, action === 'replay-record');
      break;

    case 'origin-return':
      tickOriginReturn(journey, input, action);
      break;

    case 'horizon':
      tickHorizon(journey, input);
      break;
  }
}
