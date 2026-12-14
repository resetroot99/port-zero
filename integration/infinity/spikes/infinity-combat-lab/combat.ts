export const WIDTH = 360;
export const HEIGHT = 544;
export const TICK_MS = 1000 / 60;
export const MAX_HEALTH = 100;
export const GUARDIAN_HEALTH = 120;
export const PULSE_RECHARGE = 41;
export const DASH_RECHARGE = 120;

export type Point = { x: number; y: number };
export type Input = { direction: Point; pulse: boolean; dash: boolean };
export type Telegraph = Point & { radius: number; ticks: number; duration: number };
type Ring = Point & { radius: number; ticks: number; hit: boolean };

const PULSE_RADIUS = 134;
const PULSE_LIFE = 26;
const DASH_LIFE = 11;
const WARN_TICKS = 66;
const ZERO = { x: 0, y: 0 };

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const groundPoint = (anchor: { x: number; z: number }): Point => ({ x: anchor.x, y: anchor.z });

export function unit(vector: Point): Point {
  const length = Math.hypot(vector.x, vector.y);
  return length > 1 ? { x: vector.x / length, y: vector.y / length } : vector;
}

export function createCombat() {
  return {
    status: 'ready' as 'ready' | 'running' | 'won' | 'lost',
    tick: 0, player: { x: 180, y: 416 }, guardian: { x: 180, y: 173 },
    health: MAX_HEALTH, guardianHealth: GUARDIAN_HEALTH,
    pulseCooldown: 0, dashCooldown: 0, dashTicks: 0,
    dashHeading: ZERO, heading: { x: 0, y: -1 },
    warning: null as Telegraph | null,
    pulse: null as Ring | null,
    blast: null as Ring | null,
    attackAt: 108, hurt: 0, struck: 0,
  };
}
export type Combat = ReturnType<typeof createCombat>;
export const pulseRadius = (pulse: Ring) => PULSE_RADIUS * (1 - pulse.ticks / PULSE_LIFE);

export function advanceTraveler(state: Combat, input: Input, drift: Point = ZERO, speedScale = 1) {
  state.tick++;
  state.dashCooldown = Math.max(0, state.dashCooldown - 1);
  state.pulseCooldown = Math.max(0, state.pulseCooldown - 1);
  state.hurt = Math.max(0, state.hurt - 1);
  state.struck = Math.max(0, state.struck - 1);
  const direction = unit(input.direction);
  if (direction.x || direction.y) state.heading = direction;
  if (input.dash && !state.dashCooldown) {
    state.dashCooldown = DASH_RECHARGE;
    state.dashTicks = DASH_LIFE;
    state.dashHeading = { ...state.heading };
  }
  const dashing = state.dashTicks > 0;
  const movement = dashing ? state.dashHeading : direction;
  const speed = dashing ? 9.6 : 220 / 60 * speedScale;
  state.player.x = clamp(state.player.x + movement.x * speed + (dashing ? 0 : drift.x), 20, WIDTH - 20);
  state.player.y = clamp(state.player.y + movement.y * speed + (dashing ? 0 : drift.y), 22, HEIGHT - 22);
  state.dashTicks = Math.max(0, state.dashTicks - 1);
  if (state.pulse?.ticks === 0) state.pulse = null;
  if (input.pulse && !state.pulseCooldown) {
    state.pulseCooldown = PULSE_RECHARGE;
    state.pulse = { ...state.player, radius: PULSE_RADIUS, ticks: PULSE_LIFE, hit: false };
  }
  if (state.pulse) state.pulse.ticks--;
  return dashing;
}

export function tickCombat(state: Combat, input: Input, pulseDamage = 15) {
  if (state.status !== 'running') return;
  const dashing = advanceTraveler(state, input);
  const enraged = state.guardianHealth <= GUARDIAN_HEALTH / 2;
  state.guardian.x = 180 + Math.sin(state.tick / (enraged ? 47 : 70)) * (enraged ? 76 : 52);
  state.guardian.y = 168 + Math.sin(state.tick / 104) * 26;
  const pulse = state.pulse;
  if (pulse) {
    if (!pulse.hit && distance(pulse, state.guardian) <= pulseRadius(pulse) + 13) {
      pulse.hit = true;
      state.guardianHealth = Math.max(0, state.guardianHealth - pulseDamage);
      state.struck = 12;
      if (!state.guardianHealth) {
        state.warning = null;
        state.status = 'won';
        return;
      }
    }
    if (pulse.ticks <= 0) state.pulse = null;
  }
  if (state.blast && --state.blast.ticks <= 0) state.blast = null;
  if (!state.warning && state.tick >= state.attackAt) {
    const duration = enraged ? 48 : WARN_TICKS;
    state.warning = { ...state.player, radius: enraged ? 104 : 87, ticks: duration, duration };
  }
  const warning = state.warning;
  if (warning && --warning.ticks <= 0) {
    const hit = !dashing && distance(warning, state.player) <= warning.radius;
    state.blast = { ...warning, ticks: 20, hit };
    state.warning = null;
    state.attackAt = state.tick + (enraged ? 54 : 104);
    if (hit) {
      state.health = Math.max(0, state.health - (enraged ? 34 : 25));
      state.hurt = 25;
      if (!state.health) state.status = 'lost';
    }
  }
}
