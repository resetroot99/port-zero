import relayData from './measure-relay.json' with { type: 'json' };
import { encodeAddress } from '../infinity-core/address.ts';
import { describeRegion, relayBearing, validateRelay, type Bearing } from '../infinity-core/manifest.ts';
import { distance, groundPoint, type Point } from './combat.ts';

export const relayManifest = validateRelay(relayData);
export const relayDestination = encodeAddress(describeRegion(relayManifest).destination);
export const RELAY = {
  interpreter: groundPoint(relayManifest.interpreter),
  source: groundPoint(relayManifest.source),
  receiver: groundPoint(relayManifest.receiver),
  gate: groundPoint(relayManifest.egress.at),
};

export const BEARINGS = ['north', 'east', 'south', 'west'] as const;
const toReceiver = relayBearing(relayManifest.source, relayManifest.receiver);
const toGate = relayBearing(relayManifest.receiver, relayManifest.egress.at);
if (toReceiver === null || toGate === null) throw new Error('The relay bearings must be cardinal');
export const ROUTE = { source: toReceiver, receiver: toGate };

export type RelayAction = 'source' | 'receiver';
export type Relay = { hasInterpreter: boolean; source: Bearing; receiver: Bearing };

export function createRelay(): Relay {
  return { hasInterpreter: false, ...relayManifest.initial };
}

export function receiverPowered(relay: Relay): boolean {
  return relay.hasInterpreter && relay.source === ROUTE.source;
}

export function gatePowered(relay: Relay): boolean {
  return receiverPowered(relay) && relay.receiver === ROUTE.receiver;
}

export function canRotate(relay: Relay, player: Point): boolean {
  return relay.hasInterpreter && !gatePowered(relay) && distance(player, RELAY.source) <= 38;
}

export function rotateRelay(relay: Relay, player: Point, action: RelayAction | null) {
  if ((action === 'source' || action === 'receiver') && canRotate(relay, player)) {
    relay[action] = ((relay[action] + 1) % 4) as Bearing;
  }
}
