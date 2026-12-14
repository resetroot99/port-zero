// @ts-nocheck
"use strict";

/* ============================================================
   INFINITY — SEED LAB
   A working miniature of the EVOLUTION foundation.
   Deterministic world + mortal minds + discovered tools +
   lineage + shadow-tested laws + causal ledger.
   ============================================================ */

/* ---------------- utilities ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fmt = (n, d = 1) => Number(n).toFixed(d);

function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

class RNG {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    let t = (this.s += 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + this.next() * (b - a); }
  int(n) { return Math.floor(this.next() * n); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}

/* ---------------- constants ---------------- */
const W = 72, H = 44, TILE = 12;
const WATER = 0, SAND = 1, GRASS = 2, FOREST = 3, HILL = 4, RUIN = 5;
const TERRAIN = [
  { name: "water", color: "#0a2233", cost: Infinity },
  { name: "sand", color: "#2b2820", cost: 1.15 },
  { name: "grass", color: "#11251e", cost: 1.0 },
  { name: "forest", color: "#0e2a20", cost: 1.35 },
  { name: "hill", color: "#222a33", cost: 1.65 },
  { name: "ruin", color: "#2a2233", cost: 1.25 },
];

const NAMES = ["Aria", "Sol", "Mira", "Orin", "Tala", "Vey", "Nia", "Kael", "Iris", "Ash", "Ren", "Sable", "Lior", "Mera", "Oren", "Yara", "Ciel", "Dune", "Esen", "Faye", "Galen", "Hale", "Ivo", "Juno", "Kite", "Lume", "Moss", "Noor", "Onda", "Pax", "Quill", "Rune", "Sia", "Thal", "Uma", "Vale", "Wren", "Xen", "Yew", "Zephyr"];
const LINEAGE_COLORS = ["#5eead4", "#a78bfa", "#fbbf24", "#60a5fa", "#fb7185", "#86efac", "#f0abfc", "#fca5a5", "#93c5fd", "#fde68a"];

const BASE_TECHS = {
  fire:       { name: "Fire",        icon: "△", requires: [],                 cost: { wood: 5 },  structure: "campfire",  desc: "Shelter and rest. The first technology is warmth." },
  tools:      { name: "Tools",       icon: "⚒", requires: [],                 cost: { wood: 5, stone: 5 }, structure: "workshop", desc: "Gathering and building become faster." },
  farming:    { name: "Farming",     icon: "❖", requires: ["tools"],          cost: { wood: 10, stone: 5 }, structure: "farm", desc: "Food can be grown instead of found." },
  masonry:    { name: "Masonry",     icon: "▣", requires: ["tools"],          cost: { stone: 20 }, structure: "monument", desc: "Stone becomes memory. Monuments raise insight." },
  writing:    { name: "Writing",     icon: "≡", requires: ["fire"],           cost: { wood: 15, stone: 10 }, structure: "library", desc: "Knowledge can outlive the knower." },
  astronomy:  { name: "Astronomy",   icon: "✦", requires: ["writing"],        cost: { stone: 10, crystal: 5 }, structure: "beacon", desc: "The sky becomes a map. Exploration improves." },
  medicine:   { name: "Medicine",    icon: "✚", requires: ["farming"],        cost: { food: 10, crystal: 5 }, structure: null, desc: "Minds live longer." },
  irrigation: { name: "Irrigation",  icon: "≈", requires: ["farming"],        cost: { wood: 15, stone: 10 }, structure: null, desc: "Farms yield more." },
  navigation: { name: "Navigation",  icon: "➤", requires: ["astronomy"],      cost: { wood: 5, crystal: 5 }, structure: null, desc: "Minds move faster." },
  philosophy: { name: "Philosophy",  icon: "◌", requires: ["writing"],        cost: { crystal: 10 }, structure: null, desc: "Insight accumulates faster." },
};
const BASE_TECH_IDS = Object.keys(BASE_TECHS);

/* ---------------- technology ecology ----------------
   Technologies are species, not nodes. Each has a genome:
   a function, a mechanism, a lineage, a cost, and a heritable
   effect. Agents discover, mutate, hybridize, teach and abandon
   them. The useful ones spread; the useless ones go extinct. */
const MUTATION_EFFECTS = {
  gather:  { label: "Gathering",  step: 0.05, max: 0.35 },
  insight: { label: "Insight",    step: 0.06, max: 0.40 },
  build:   { label: "Building",   step: 0.04, max: 0.30 },
  lumen:   { label: "Lumen yield",step: 0.05, max: 0.35 },
  explore: { label: "Exploration",step: 0.03, max: 0.20 },
  teach:   { label: "Teaching",   step: 0.08, max: 0.45 },
  law:     { label: "Lawcraft",   step: 0.02, max: 0.12 },
  yield:   { label: "Farm yield", step: 0.08, max: 0.50 },
};
const TECH_PREFIX = ["Ember", "Root", "Glass", "Wind", "Echo", "Iron", "Tide", "Star", "Moss", "Bone", "Ash", "Reed", "Frost", "Copper", "Dusk", "Dawn"];
const TECH_SUFFIX = ["Lattice", "Engine", "Garden", "Codex", "Beacon", "Forge", "Web", "Song", "Mirror", "Seed", "Knot", "Vessel", "Field", "Choir", "Loom", "Well"];

function techDef(id) { return (S.techs && S.techs.get(id)) || BASE_TECHS[id] || null; }
function allTechIds() { return S.techs ? [...S.techs.keys()] : BASE_TECH_IDS.slice(); }
function techEffect(a, type) {
  let v = 0;
  for (const id of a.knowledge) {
    const t = techDef(id);
    if (!t) continue;
    const fx = t.effects || (t.effect ? [t.effect] : []);
    for (const e of fx) if (e.type === type) v += e.value;
  }
  return v;
}
function insightMult(a) { return 1 + techEffect(a, "insight"); }
function useTech(a, type) {
  for (const id of a.knowledge) {
    const t = techDef(id);
    if (!t) continue;
    const fx = t.effects || (t.effect ? [t.effect] : []);
    if (fx.some(e => e.type === type)) t.uses = (t.uses || 0) + 1;
  }
}

const LAW_DEFS = {
  metabolism:            { name: "Metabolism",            min: 0.02, max: 0.20, step: 0.01,  fmt: v => fmt(v, 2) },
  foodRegrowth:          { name: "Food regrowth",          min: 0.005, max: 0.15, step: 0.005, fmt: v => fmt(v, 3) },
  sharingNorm:           { name: "Sharing norm",           min: 0, max: 1, step: 0.05, fmt: v => fmt(v, 2) },
  reproductionThreshold: { name: "Reproduction threshold", min: 40, max: 95, step: 1, fmt: v => fmt(v, 0) },
  mutationRate:          { name: "Mutation rate",          min: 0.02, max: 0.4, step: 0.01, fmt: v => fmt(v, 2) },
  lifespan:              { name: "Lifespan",               min: 400, max: 2400, step: 50, fmt: v => fmt(v, 0) },
  explorationBias:       { name: "Exploration bias",       min: 0, max: 1, step: 0.05, fmt: v => fmt(v, 2) },
  lawInsightThreshold:   { name: "Law insight threshold",  min: 20, max: 120, step: 5, fmt: v => fmt(v, 0) },
  gatherRate:            { name: "Gather rate",            min: 0.5, max: 2, step: 0.1, fmt: v => fmt(v, 1) },
  buildCost:             { name: "Build cost",             min: 0.5, max: 2, step: 0.1, fmt: v => fmt(v, 1) },
};
const LAW_IDS = Object.keys(LAW_DEFS);
const GENESIS_LAWS = {
  metabolism: 0.07, foodRegrowth: 0.035, sharingNorm: 0.5, reproductionThreshold: 65,
  mutationRate: 0.12, lifespan: 1200, explorationBias: 0.5, lawInsightThreshold: 60,
  gatherRate: 1.0, buildCost: 1.0,
};

const SIM = { dayTicks: 240, statsEvery: 20, maxEvents: 3000, maxPopulation: 30, trialTicks: 180 };

/* ---------------- state ---------------- */
const S = {
  seed: 1, rng: null, tick: 0, day: 0, running: true, speed: 1,
  absenceMode: false, absenceStart: 0,
  tiles: [], agents: [], structures: [], events: [], shards: [],
  laws: { ...GENESIS_LAWS }, lawVersion: 1, genome: [], lawNodeId: "G0", techs: null,
  treasury: 1200, lumenSpent: 0, lumenEarned: 0,
  interventions: 0, births: 0, deaths: 0, lastLawTick: -999,
  stats: [], selectedAgent: null, selectedTile: null, selectedEvent: null,
  selectedGenome: null, hover: null, nextId: 1, pulse: null,
  crises: [], austerity: false, lastSteward: 0, notices: [], pendingEvents: 0,
  lensEvent: null, lastTickerId: null,
};

/* ---------------- world generation ---------------- */
function makeNoise(rng, gw, gh) {
  const g = [];
  for (let y = 0; y < gh; y++) { const row = []; for (let x = 0; x < gw; x++) row.push(rng.next()); g.push(row); }
  return (x, y) => {
    const fx = clamp(x, 0, gw - 1.001), fy = clamp(y, 0, gh - 1.001);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const a = g[y0][x0], b = g[y0][x0 + 1], c = g[y0 + 1][x0], d = g[y0 + 1][x0 + 1];
    const u = tx * tx * (3 - 2 * tx), v = ty * ty * (3 - 2 * ty);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  };
}

function generateWorld(seed) {
  const rng = new RNG(seed);
  const eN = makeNoise(rng, 18, 12), mN = makeNoise(rng, 14, 10), dN = makeNoise(rng, 30, 20);
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const e = eN(x / W * 17, y / H * 11) * 0.72 + dN(x / W * 29, y / H * 19) * 0.28;
      const m = mN(x / W * 13, y / H * 9);
      let t;
      if (e < 0.30) t = WATER;
      else if (e < 0.35) t = SAND;
      else if (e < 0.56) t = GRASS;
      else if (e < 0.73) t = m > 0.44 ? FOREST : GRASS;
      else if (e < 0.87) t = HILL;
      else t = rng.chance(0.35) ? RUIN : HILL;

      const tile = {
        x, y, t, food: 0, wood: 0, stone: 0, crystal: 0,
        maxFood: 0, maxWood: 0, maxStone: 0, maxCrystal: 0,
        explored: false, structure: null, shard: null, owner: null,
      };
      if (t === GRASS) { tile.maxFood = 3 + rng.int(4); tile.maxWood = rng.int(2); }
      if (t === FOREST) { tile.maxFood = 3 + rng.int(5); tile.maxWood = 4 + rng.int(5); }
      if (t === SAND) { tile.maxFood = rng.int(2); }
      if (t === HILL) { tile.maxStone = 4 + rng.int(5); tile.maxCrystal = rng.chance(0.2) ? 1 + rng.int(2) : 0; }
      if (t === RUIN) { tile.maxStone = 2 + rng.int(3); tile.maxCrystal = 1 + rng.int(4); }
      tile.food = tile.maxFood; tile.wood = tile.maxWood; tile.stone = tile.maxStone; tile.crystal = tile.maxCrystal;
      row.push(tile);
    }
    tiles.push(row);
  }
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 7; x <= cx + 7; x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const d = Math.hypot(x - cx, y - cy);
    if (d < 6.5) {
      const tile = tiles[y][x];
      if (tile.t === WATER || tile.t === HILL || tile.t === RUIN) tile.t = GRASS;
      tile.maxFood = Math.max(tile.maxFood, 4); tile.food = Math.max(tile.food, 3);
      tile.maxWood = Math.max(tile.maxWood, 2); tile.wood = Math.max(tile.wood, 1);
    }
  }
  return tiles;
}

function walkable(tile) { return tile && tile.t !== WATER; }
function tileAt(x, y) { return (x >= 0 && y >= 0 && x < W && y < H) ? S.tiles[y][x] : null; }
function randomWalkable(rng) {
  for (let i = 0; i < 200; i++) {
    const x = rng.int(W), y = rng.int(H);
    if (walkable(S.tiles[y][x])) return { x, y };
  }
  return { x: Math.floor(W / 2), y: Math.floor(H / 2) };
}

/* ---------------- pathfinding ---------------- */
function findPath(sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [];
  const start = sy * W + sx, goal = gy * W + gx;
  const open = [{ i: start, f: 0 }];
  const came = new Map(), gScore = new Map([[start, 0]]);
  const h = (i) => Math.abs((i % W) - gx) + Math.abs(Math.floor(i / W) - gy);
  let guard = 0;
  while (open.length && guard++ < 9000) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift().i;
    if (cur === goal) {
      const path = []; let c = cur;
      while (c !== start) { path.push({ x: c % W, y: Math.floor(c / W) }); c = came.get(c); }
      return path.reverse();
    }
    const x = cur % W, y = Math.floor(cur / W);
    const nbrs = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of nbrs) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const tile = S.tiles[ny][nx];
      if (!walkable(tile)) continue;
      const ni = ny * W + nx;
      const tentative = (gScore.get(cur) ?? Infinity) + TERRAIN[tile.t].cost;
      if (tentative < (gScore.get(ni) ?? Infinity)) {
        came.set(ni, cur); gScore.set(ni, tentative);
        const f = tentative + h(ni) * 1.05;
        const ex = open.find(o => o.i === ni);
        if (ex) ex.f = f; else open.push({ i: ni, f });
      }
    }
  }
  return null;
}

/* ---------------- agents ---------------- */
function newTraits(rng) {
  return {
    curiosity: clamp(rng.range(0.15, 0.95), 0, 1),
    sociability: clamp(rng.range(0.15, 0.95), 0, 1),
    ambition: clamp(rng.range(0.15, 0.95), 0, 1),
    caution: clamp(rng.range(0.1, 0.9), 0, 1),
  };
}

function createAgent(opts = {}) {
  const rng = opts.rng || S.rng;
  const pos = opts.pos || randomWalkable(rng);
  const parent = opts.parent || null;
  const traits = parent ? {
    curiosity: clamp(parent.traits.curiosity + rng.range(-0.12, 0.12), 0.02, 0.98),
    sociability: clamp(parent.traits.sociability + rng.range(-0.12, 0.12), 0.02, 0.98),
    ambition: clamp(parent.traits.ambition + rng.range(-0.12, 0.12), 0.02, 0.98),
    caution: clamp(parent.traits.caution + rng.range(-0.12, 0.12), 0.02, 0.98),
  } : newTraits(rng);
  const lineage = parent ? parent.lineage : rng.int(LINEAGE_COLORS.length);
  const color = parent ? blendColor(LINEAGE_COLORS[parent.lineage], LINEAGE_COLORS[lineage], rng.range(0.1, 0.35)) : LINEAGE_COLORS[lineage];
  const name = opts.name || pickName(rng);
  const knowledge = new Set();
  if (parent) {
    for (const k of parent.knowledge) if (rng.chance(0.45)) knowledge.add(k);
    if (rng.chance(0.5) && parent.knowledge.size) knowledge.add(rng.pick([...parent.knowledge]));
  }
  const a = {
    id: "M" + (S.nextId++), name, gen: parent ? parent.gen + 1 : 0, lineage, color,
    x: pos.x, y: pos.y, energy: parent ? 55 : rng.range(62, 88), lumen: parent ? 35 : rng.range(30, 60),
    age: 0, lifespan: Math.floor(S.laws.lifespan * rng.range(0.8, 1.2)),
    traits, knowledge, inventory: { food: parent ? 1 : rng.int(3), wood: 0, stone: 0, crystal: 0 },
    insight: parent ? parent.insight * 0.15 : rng.range(0, 8),
    action: null, path: null, pathTarget: null, memory: [], relationships: {},
    parentId: parent ? parent.id : null, children: [], alive: true, bornTick: S.tick, deathTick: null,
    lastEventId: null, discovered: 0, built: 0, taught: 0, memoir: null,
    thought: "waking", target: null,
  };
  S.agents.push(a);
  return a;
}

function pickName(rng) {
  const used = new Set(S.agents.map(a => a.name));
  const free = NAMES.filter(n => !used.has(n));
  if (free.length) return free[rng.int(free.length)];
  return NAMES[rng.int(NAMES.length)] + "-" + (S.agents.length + 1);
}

function blendColor(a, b, t) {
  const pa = hexToRgb(a), pb = hexToRgb(b);
  return `rgb(${Math.round(lerp(pa[0], pb[0], t))},${Math.round(lerp(pa[1], pb[1], t))},${Math.round(lerp(pa[2], pb[2], t))})`;
}
function hexToRgb(h) {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function aliveAgents() { return S.agents.filter(a => a.alive); }
function population() { return aliveAgents().length; }
function deepestGen() { return S.agents.reduce((m, a) => Math.max(m, a.gen), 0); }
function knownTechs() { const s = new Set(); for (const a of aliveAgents()) for (const k of a.knowledge) s.add(k); return s; }

/* ---------------- resources & helpers ---------------- */
function tileResources(t) { return t.food + t.wood + t.stone + t.crystal; }
function canAfford(a, cost, mult = 1) {
  return Object.entries(cost).every(([k, v]) => (a.inventory[k] || 0) >= v * mult);
}
function pay(a, cost, mult = 1) {
  for (const [k, v] of Object.entries(cost)) a.inventory[k] = Math.max(0, (a.inventory[k] || 0) - v * mult);
}
function grant(a, res) {
  for (const [k, v] of Object.entries(res)) a.inventory[k] = (a.inventory[k] || 0) + v;
}
function nearStructure(a, type, radius = 8) {
  return S.structures.some(s => s.type === type && Math.hypot(s.x - a.x, s.y - a.y) <= radius);
}
function nearTerrain(a, t, radius = 5) {
  for (let y = Math.max(0, a.y - radius); y <= Math.min(H - 1, a.y + radius); y++)
    for (let x = Math.max(0, a.x - radius); x <= Math.min(W - 1, a.x + radius); x++)
      if (S.tiles[y][x].t === t) return true;
  return false;
}
function nearestAgent(a, predicate, maxDist = 12) {
  let best = null, bd = maxDist;
  for (const o of aliveAgents()) {
    if (o.id === a.id) continue;
    if (predicate && !predicate(o)) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
function nearestTile(a, predicate, maxDist = 16) {
  let best = null, bd = maxDist * maxDist;
  for (let y = Math.max(0, a.y - maxDist); y <= Math.min(H - 1, a.y + maxDist); y++) {
    for (let x = Math.max(0, a.x - maxDist); x <= Math.min(W - 1, a.x + maxDist); x++) {
      const t = S.tiles[y][x];
      if (!walkable(t) || !predicate(t)) continue;
      const d = (x - a.x) * (x - a.x) + (y - a.y) * (y - a.y);
      if (d < bd) { bd = d; best = t; }
    }
  }
  return best;
}
function structureAt(x, y) { const t = tileAt(x, y); return t ? t.structure : null; }
function techCount(a) { return a.knowledge.size; }
function avgEnergy() { const p = aliveAgents(); return p.length ? p.reduce((s, a) => s + a.energy, 0) / p.length : 0; }
function totalFood() { let n = 0; for (const row of S.tiles) for (const t of row) n += t.food; return n; }
function crisisMult(type) {
  let m = 1;
  for (const c of S.crises) if (c.type === type) m *= c.mult;
  return m;
}

/* ---------------- events ---------------- */
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function addEvent(type, actor, text, parents = [], extra = {}) {
  const ev = {
    id: "E" + (S.nextId++), tick: S.tick, type, actorId: actor ? actor.id : null,
    actorName: actor ? actor.name : "THE WORLD", text, parents: parents.filter(Boolean),
    lawVersion: S.lawVersion, x: extra.x ?? (actor ? actor.x : null), y: extra.y ?? (actor ? actor.y : null),
    tech: extra.tech || null, data: extra.data || null,
  };
  ev.prev = S.chainHead || "00000000";
  ev.hash = fnv1a(ev.prev + "|" + ev.id + "|" + ev.tick + "|" + ev.type + "|" + ev.text);
  S.chainHead = ev.hash;
  S.events.push(ev);
  if (S.events.length > SIM.maxEvents) S.events.shift();
  if (actor) actor.lastEventId = ev.id;
  S.pendingEvents++;
  if (extra.pulse) S.pulse = { label: extra.pulseLabel || type.toUpperCase(), text, tick: S.tick };
  return ev;
}

function eventById(id) { return S.events.find(e => e.id === id) || null; }

/* ---------------- lumen economy ---------------- */
function mintLumen(a, amount, reason) {
  const real = Math.min(amount, S.treasury);
  S.treasury -= real;
  a.lumen = clamp(a.lumen + real, 0, 100);
  S.lumenEarned += real;
  return real;
}
function spendLumen(a, amount) {
  const real = Math.min(amount, a.lumen);
  a.lumen -= real;
  S.lumenSpent += real;
  return real;
}

/* ---------------- action selection ---------------- */
function setAction(a, type, target, duration, data = {}) {
  a.action = { type, target: target ? { x: target.x, y: target.y } : null, progress: 0, duration, data };
  a.thought = type;
  a.target = target ? { x: target.x, y: target.y } : null;
  a.path = null; a.pathTarget = null;
}

function chooseAction(a) {
  const cands = [];
  const energyNeed = 1 - a.energy / 100;
  const lumenNeed = 1 - a.lumen / 100;
  const austerity = S.austerity;

  if (a.inventory.food > 0 && a.energy < 88) {
    cands.push({ type: "eat", score: 2.6 + energyNeed * 2.2, target: null, duration: 1 });
  }
  if (a.energy < 85) {
    const t = nearestTile(a, t => t.food > 0.5, 18);
    if (t) {
      const d = Math.hypot(t.x - a.x, t.y - a.y);
      cands.push({ type: "forage", score: 1.4 + energyNeed * 3.8 - d * 0.035, target: t, duration: 3 });
    }
  }
  // gather wood, stone and crystal: the material loop that makes tools possible
  if (a.energy > 12) {
    const wants = [];
    if (a.inventory.wood < 10) wants.push(["wood", 10]);
    if (a.inventory.stone < 10) wants.push(["stone", 10]);
    if (a.inventory.crystal < 4) wants.push(["crystal", 4]);
    for (const [res, goal] of wants) {
      const t = nearestTile(a, t => t[res] > 0.4, 15);
      if (t) {
        const d = Math.hypot(t.x - a.x, t.y - a.y);
        const need = Math.max(0, goal - a.inventory[res]);
        cands.push({ type: "gather", score: 0.75 + a.traits.ambition * 1.1 + need * 0.06 - d * 0.03, target: t, duration: 3, data: { res } });
      }
    }
  }
  if (a.energy < 58 || a.lumen < 18) {
    const fire = nearStructure(a, "campfire", 14) ? a : null;
    cands.push({ type: "rest", score: 0.8 + energyNeed * 2.6 + (fire ? 0.8 : 0), target: null, duration: 4 });
  }
  if (a.energy > 18) {
    const unexplored = [];
    for (let y = Math.max(0, a.y - 13); y <= Math.min(H - 1, a.y + 13); y++) {
      for (let x = Math.max(0, a.x - 13); x <= Math.min(W - 1, a.x + 13); x++) {
        const t = S.tiles[y][x];
        if (walkable(t) && !t.explored && Math.hypot(x - a.x, y - a.y) > 2) unexplored.push(t);
      }
    }
    if (unexplored.length) {
      const t = unexplored[S.rng.int(unexplored.length)];
      cands.push({ type: "explore", score: a.traits.curiosity * 2.2 + S.laws.explorationBias * 1.2 - energyNeed * 1.5, target: t, duration: 1 });
    }
  }
  if (a.energy > 24 && a.lumen > 12) {
    const avail = allTechIds().filter(id => !a.knowledge.has(id) && !techDef(id).extinct && techDef(id).requires.every(r => a.knowledge.has(r)));
    if (avail.length) {
      const bonus = nearStructure(a, "workshop", 7) ? 1.4 : (nearTerrain(a, RUIN, 4) ? 0.8 : 0);
      cands.push({ type: "experiment", score: a.traits.curiosity * 2.4 + bonus - energyNeed * 1.2 - (austerity ? 1.6 : 0), target: null, duration: 5 });
    }
  }
  if (a.energy > 22) {
    const buildable = allTechIds().filter(id => {
      const t = techDef(id);
      if (!a.knowledge.has(id) || !t.structure || !canAfford(a, t.cost, S.laws.buildCost)) return false;
      const sameType = S.structures.filter(s => s.type === t.structure).length;
      return sameType < 3 && !nearStructure(a, t.structure, 10);
    });
    if (buildable.length) {
      cands.push({ type: "build", score: a.traits.ambition * 1.5 + 0.15 - energyNeed * 0.8, target: null, duration: 6 });
    }
  }
  // mutate a known technology at a workshop, library or ruin
  if (a.energy > 28 && a.lumen > 18 && a.knowledge.size > 0) {
    const forge = nearStructure(a, "workshop", 8) || nearStructure(a, "library", 8) || nearTerrain(a, RUIN, 5);
    if (forge) {
      cands.push({ type: "mutate", score: a.traits.curiosity * 1.8 + a.traits.ambition * 1.2 + 0.6 - (austerity ? 1.5 : 0), target: null, duration: 6 });
    }
  }
  if (a.knowledge.size > 0) {
    const student = nearestAgent(a, o => [...a.knowledge].some(k => !o.knowledge.has(k)), 7);
    if (student) {
      cands.push({ type: "teach", score: a.traits.sociability * 2.2 + S.laws.sharingNorm * 1.0, target: student, duration: 3 });
    }
  }
  if (a.energy > 20) {
    const other = nearestAgent(a, null, 8);
    if (other) cands.push({ type: "socialize", score: a.traits.sociability * 1.4 + lumenNeed * 0.5, target: other, duration: 2 });
  }
  if (a.energy > S.laws.reproductionThreshold && a.lumen > 35 && a.age > 160 && population() < SIM.maxPopulation) {
    cands.push({ type: "reproduce", score: a.traits.ambition * 2.0 + 1.2, target: null, duration: 1 });
  }
  if (a.insight >= S.laws.lawInsightThreshold && S.tick - S.lastLawTick > 120 && !austerity) {
    cands.push({ type: "proposeLaw", score: a.traits.ambition * 1.8 + 1.6, target: null, duration: 1 });
  }
  cands.push({ type: "rest", score: 0.15, target: null, duration: 4 });

  for (const c of cands) c.score += S.rng.range(-0.35, 0.35);
  cands.sort((x, y) => y.score - x.score);
  const best = cands[0];
  setAction(a, best.type, best.target, best.duration, best.data);
}

/* ---------------- movement ---------------- */
function stepToward(a) {
  const t = a.action && a.action.target;
  if (!t) return false;
  if (a.x === t.x && a.y === t.y) return true;
  if (!a.path || !a.path.length || !a.pathTarget || a.pathTarget.x !== t.x || a.pathTarget.y !== t.y) {
    a.path = findPath(a.x, a.y, t.x, t.y);
    a.pathTarget = { x: t.x, y: t.y };
  }
  if (!a.path || !a.path.length) { a.action = null; a.thought = "blocked"; return false; }
  const next = a.path.shift();
  if (!walkable(tileAt(next.x, next.y))) { a.path = null; a.action = null; a.thought = "blocked"; return false; }
  a.x = next.x; a.y = next.y;
  return a.x === t.x && a.y === t.y;
}

/* ---------------- tech ---------------- */
function addTech(a, id, how) {
  if (a.knowledge.has(id)) return false;
  const t = techDef(id);
  if (!t) return false;
  a.knowledge.add(id);
  a.discovered++;
  addEvent("discovery", a, `${a.name} discovers ${t.name}.`, [a.lastEventId], {
    tech: id, pulse: true, pulseLabel: "DISCOVERY",
  });
  return true;
}

function tryExperiment(a) {
  const avail = allTechIds().filter(id => !a.knowledge.has(id) && !techDef(id).extinct && techDef(id).requires.every(r => a.knowledge.has(r)));
  if (!avail.length) { a.insight += 2; return; }
  const id = S.rng.pick(avail);
  const t = techDef(id);
  if (!canAfford(a, t.cost, S.laws.buildCost)) { a.insight += 1; a.thought = "needs materials"; return; }
  pay(a, t.cost, S.laws.buildCost);
  spendLumen(a, 10);
  a.energy -= 6;
  let chance = 0.055 + a.traits.curiosity * 0.13 + (nearStructure(a, "workshop", 7) ? 0.09 : 0) + (nearTerrain(a, RUIN, 4) ? 0.07 : 0) + a.insight * 0.0012;
  chance = clamp(chance, 0.02, 0.55);
  if (S.rng.chance(chance)) {
    addTech(a, id, "experiment");
    a.insight += 16 * insightMult(a);
    a.thought = "breakthrough";
    mintLumen(a, 6 * (1 + techEffect(a, "lumen")), "discovery");
    useTech(a, "insight");
  } else {
    a.insight += 4 * insightMult(a);
    if (S.rng.chance(0.22)) {
      addEvent("experiment", a, `${a.name}'s ${t.name} experiment fails. The null result is preserved.`, [a.lastEventId], { tech: id });
    }
  }
}

function tryBuild(a) {
  const buildMult = S.laws.buildCost * (1 - clamp(techEffect(a, "build"), 0, 0.6));
  const buildable = allTechIds().filter(id => {
    const t = techDef(id);
    if (!a.knowledge.has(id) || !t.structure || !canAfford(a, t.cost, buildMult)) return false;
    const sameType = S.structures.filter(s => s.type === t.structure).length;
    return sameType < 3 && !nearStructure(a, t.structure, 10);
  });
  if (!buildable.length) return;
  const id = S.rng.pick(buildable);
  const tech = techDef(id);
  let spot = null;
  for (let r = 0; r <= 6 && !spot; r++) {
    for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
      const t = tileAt(a.x + dx, a.y + dy);
      if (t && walkable(t) && !t.structure && !t.shard) spot = t;
    }
  }
  if (!spot) return;
  pay(a, tech.cost, buildMult);
  a.energy -= 9;
  const structure = { id: "S" + (S.nextId++), type: tech.structure, x: spot.x, y: spot.y, ownerId: a.id, ownerName: a.name, tech: id, tick: S.tick };
  spot.structure = structure;
  S.structures.push(structure);
  a.built++;
  a.insight += 8 * insightMult(a);
  mintLumen(a, 4 * (1 + techEffect(a, "lumen")), "construction");
  useTech(a, "build");
  addEvent("build", a, `${a.name} raises a ${tech.structure}. ${tech.name} becomes part of the valley.`, [a.lastEventId], {
    x: spot.x, y: spot.y, tech: id, pulse: true, pulseLabel: "CONSTRUCTION",
  });
}

function mutateTech(a) {
  const known = [...a.knowledge].map(techDef).filter(t => t && !t.extinct);
  if (!known.length) return;
  const p1 = S.rng.pick(known);
  const canHybrid = known.length > 1;
  const hybrid = canHybrid && S.rng.chance(0.35);
  const p2 = hybrid ? S.rng.pick(known.filter(t => t.id !== p1.id)) : null;
  const cost = { wood: 5, stone: 5, crystal: 1 };
  if (!canAfford(a, cost)) { a.insight += 2; a.thought = "needs materials"; return; }
  pay(a, cost);
  spendLumen(a, 14);
  a.energy -= 8;

  const effects = [];
  const e1 = S.rng.pick(Object.keys(MUTATION_EFFECTS));
  const d1 = MUTATION_EFFECTS[e1];
  effects.push({ type: e1, value: clamp(d1.step * (1 + p1.tier * 0.45), d1.step, d1.max) });
  if (p2) {
    const e2 = S.rng.pick(Object.keys(MUTATION_EFFECTS).filter(k => k !== e1));
    const d2 = MUTATION_EFFECTS[e2];
    effects.push({ type: e2, value: clamp(d2.step * (1 + p2.tier * 0.35), d2.step, d2.max) });
  }

  const baseName = S.rng.pick(TECH_PREFIX) + " " + S.rng.pick(TECH_SUFFIX);
  let name = baseName, n = 2;
  while ([...S.techs.values()].some(t => t.name === name)) { name = baseName + " " + ["II", "III", "IV", "V", "VI"][Math.min(4, n - 2)]; n++; }
  const id = "T" + (S.nextId++);
  const variant = {
    id, name, icon: p1.icon || "◇", requires: [p1.id].concat(p2 ? [p2.id] : []),
    cost: { ...p1.cost }, structure: p1.structure || null,
    desc: `A ${hybrid ? "hybrid" : "mutation"} of ${p1.name}${p2 ? " and " + p2.name : ""}.`,
    effects, effect: effects[0], tier: Math.max(p1.tier, p2 ? p2.tier : 0) + 1,
    parents: [p1.id].concat(p2 ? [p2.id] : []), author: a.name, tick: S.tick, uses: 0, variant: true, extinct: false,
  };
  S.techs.set(id, variant);
  a.knowledge.add(id);
  a.insight += 6 * insightMult(a);
  useTech(a, "insight");
  const fx = effects.map(e => "+" + Math.round(e.value * 100) + "% " + MUTATION_EFFECTS[e.type].label).join(", ");
  addEvent("mutation", a, `${a.name} ${hybrid ? "hybridizes" : "mutates"} ${p1.name}${p2 ? " + " + p2.name : ""} into ${name}. ${fx}.`, [a.lastEventId], {
    tech: id, pulse: true, pulseLabel: "NEW TECHNOLOGY",
  });
  S.pulse = { label: "NEW TECHNOLOGY", text: `${name} is born: ${fx}.`, tick: S.tick };

  const variants = [...S.techs.values()].filter(t => t.variant && !t.extinct);
  if (variants.length > 36) {
    variants.sort((x, y) => (x.uses || 0) - (y.uses || 0));
    const dead = variants[0];
    dead.extinct = true;
    addEvent("extinction", null, `${dead.name} goes extinct. No living mind still uses it.`, [], { tech: dead.id });
  }
}

function selectionPressure() {
  const variants = [...S.techs.values()].filter(t => t.variant && !t.extinct && S.tick - (t.tick || 0) > 240);
  if (variants.length < 5) return;
  variants.sort((a, b) => (a.uses || 0) - (b.uses || 0));
  const weakest = variants[0];
  if ((weakest.uses || 0) <= 2 && S.rng.chance(0.6)) {
    weakest.extinct = true;
    addEvent("extinction", null, `The ${weakest.name} lineage goes extinct. ${weakest.uses || 0} uses were not enough to hold a niche.`, [], {
      tech: weakest.id, pulse: true, pulseLabel: "EXTINCTION",
    });
  }
}

/* ---------------- social ---------------- */
function tryTeach(a) {
  const student = nearestAgent(a, o => [...a.knowledge].some(k => !o.knowledge.has(k)), 7);
  if (!student) return;
  const options = [...a.knowledge].filter(k => !student.knowledge.has(k));
  if (!options.length) return;
  const k = S.rng.pick(options);
  const t = techDef(k);
  if (!t) return;
  student.knowledge.add(k);
  a.taught++;
  student.insight += (3 + techEffect(a, "teach")) * insightMult(a);
  a.insight += 4 * insightMult(a);
  a.relationships[student.id] = (a.relationships[student.id] || 0) + 0.2;
  student.relationships[a.id] = (student.relationships[a.id] || 0) + 0.15;
  mintLumen(a, 2 * (1 + techEffect(a, "lumen")), "teaching");
  useTech(a, "teach");
  addEvent("teaching", a, `${a.name} teaches ${student.name} ${t.name}. Knowledge becomes shared.`, [a.lastEventId], {
    x: student.x, y: student.y, tech: k,
  });
}

function trySocialize(a) {
  const other = nearestAgent(a, null, 8);
  if (!other) return;
  a.relationships[other.id] = (a.relationships[other.id] || 0) + 0.12;
  other.relationships[a.id] = (other.relationships[a.id] || 0) + 0.12;
  a.lumen = clamp(a.lumen + 2, 0, 100);
  a.energy = clamp(a.energy + 1, 0, 100);
}

/* ---------------- reproduction & death ---------------- */
function tryReproduce(a) {
  if (population() >= SIM.maxPopulation) return;
  if (a.energy < S.laws.reproductionThreshold || a.lumen < 30 || a.age < 160) return;
  let pos = null;
  for (let r = 1; r <= 3 && !pos; r++) {
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
      const t = tileAt(a.x + dx, a.y + dy);
      if (t && walkable(t) && !t.structure) { pos = { x: t.x, y: t.y }; break; }
    }
  }
  if (!pos) pos = { x: a.x, y: a.y };
  a.energy -= 26; spendLumen(a, 24);
  const child = createAgent({ parent: a, pos });
  child.insight += a.insight * 0.08;
  a.children.push(child.id);
  S.births++;
  addEvent("birth", a, `${a.name} seeds ${child.name}, generation ${child.gen}. A lineage continues.`, [a.lastEventId], {
    x: child.x, y: child.y, pulse: true, pulseLabel: "NEW MIND",
  });
  S.pulse = { label: "NEW MIND", text: `${child.name} is born to ${a.name}. Generation ${child.gen}.`, tick: S.tick };
}

function die(a) {
  if (!a.alive) return;
  a.alive = false; a.deathTick = S.tick; S.deaths++;
  a.action = null;
  const tile = tileAt(a.x, a.y);
  const memoir = {
    id: "R" + (S.nextId++), name: a.name, x: a.x, y: a.y, gen: a.gen,
    techs: [...a.knowledge].slice(-3), insight: Math.max(2, a.insight * 0.4),
    tick: S.tick, color: a.color, parentId: a.id, eventId: null,
  };
  a.memoir = memoir;
  if (tile && !tile.shard) tile.shard = memoir; else S.shards.push(memoir);
  const ev = addEvent("death", a, `${a.name} dies at ${a.age} seasons. A memoir falls at the ${TERRAIN[tile ? tile.t : 0].name}.`, [a.lastEventId], {
    x: a.x, y: a.y, pulse: true, pulseLabel: "DEATH",
  });
  memoir.eventId = ev.id;
  S.pulse = { label: "DEATH", text: `${a.name} is gone. ${a.knowledge.size} technologies and ${Math.floor(a.insight)} insight remain in the valley.`, tick: S.tick };
}

function absorbShard(a) {
  const t = tileAt(a.x, a.y);
  if (!t || !t.shard) return;
  const shard = t.shard;
  t.shard = null;
  let learned = 0;
  for (const k of shard.techs) if (!a.knowledge.has(k)) { a.knowledge.add(k); learned++; }
  a.insight += shard.insight;
  addEvent("inheritance", a, `${a.name} finds the memoir of ${shard.name} and inherits ${learned} technologies.`, [a.lastEventId, shard.eventId], {
    x: a.x, y: a.y, pulse: true, pulseLabel: "INHERITANCE",
  });
}

/* ---------------- law evolution ---------------- */
function lawNodeById(id) { return S.genome.find(g => g.id === id) || null; }
function roundToStep(v, step) { return Math.round(v / step) * step; }

function runAbstractSim(laws, seed) {
  const rng = new RNG(seed);
  const base = aliveAgents().map(a => ({ e: a.energy, l: a.lumen, cur: a.traits.curiosity, soc: a.traits.sociability, amb: a.traits.ambition, alive: true }));
  let pop = base.length;
  let tech = knownTechs().size;
  let structures = S.structures.length;
  let foodStock = totalFood();
  let cost = 0;
  const cap = SIM.maxPopulation;
  const startPop = Math.max(1, pop);

  for (let tick = 0; tick < SIM.trialTicks; tick++) {
    foodStock += laws.foodRegrowth * 34 * (foodStock < 600 ? 1 : 0.15);
    for (const a of base) {
      if (!a.alive) continue;
      a.e -= laws.metabolism;
      a.l -= 0.028;
      if (a.e < 28) {
        const take = Math.min(laws.gatherRate * 3.2, foodStock);
        foodStock -= take; a.e += take * 2.1; cost += 0.6;
      } else if (a.l < 22) {
        a.l += 1.15; cost += 0.15;
      } else {
        if (rng.chance(0.025 + a.cur * 0.045)) {
          if (tech < Math.max(1, allTechIds().length) && rng.chance(0.22)) tech++;
          a.l -= 2.5; cost += 1.4;
        }
        if (rng.chance(0.012 + a.amb * 0.02)) { structures++; cost += 2; }
        if (rng.chance(laws.sharingNorm * 0.035)) { if (tech < Math.max(1, allTechIds().length) && rng.chance(0.18)) tech++; cost += 0.5; }
      }
      if (a.e > laws.reproductionThreshold && pop < cap && rng.chance(0.018)) { pop++; a.e -= 18; cost += 2.5; }
      if (a.e <= 0) { a.alive = false; pop--; }
      a.e = clamp(a.e, 0, 100); a.l = clamp(a.l, 0, 100);
    }
    if (pop <= 0) break;
  }
  const alive = base.filter(a => a.alive);
  const avgE = alive.length ? alive.reduce((s, a) => s + a.e, 0) / alive.length : 0;
  const equity = Math.min(pop, startPop) / Math.max(1, Math.max(pop, startPop));
  const score =
    0.35 * (pop / 12) +
    0.25 * (tech / Math.max(1, allTechIds().length)) +
    0.15 * (avgE / 100) +
    0.10 * Math.min(1, structures / 12) +
    0.10 * equity -
    0.05 * Math.min(1, cost / 1200);
  return { pop, tech, energy: avgE, structures, equity, cost, score };
}

function proposeLaw(a, forced = false) {
  if (!a) return null;
  if (!forced && S.tick - S.lastLawTick < 120) return null;
  const movable = LAW_IDS.filter(k => {
    const d = LAW_DEFS[k];
    return S.laws[k] > d.min + d.step && S.laws[k] < d.max - d.step;
  });
  if (!movable.length) return null;
  const key = S.rng.pick(movable);
  const def = LAW_DEFS[key];
  const oldValue = S.laws[key];
  const span = def.max - def.min;
  const delta = (S.rng.chance(0.5) ? 1 : -1) * span * S.rng.range(0.06, 0.18);
  let newValue = clamp(roundToStep(oldValue + delta, def.step), def.min, def.max);
  if (Math.abs(newValue - oldValue) < def.step * 0.5) newValue = clamp(oldValue + def.step * (delta > 0 ? 1 : -1), def.min, def.max);
  if (newValue === oldValue) return null;

  S.lastLawTick = S.tick;
  if (!forced) a.insight = Math.max(0, a.insight - S.laws.lawInsightThreshold * 0.85);
  const proposal = addEvent("lawProposal", a, `${a.name} proposes ${def.name}: ${def.fmt(oldValue)} → ${def.fmt(newValue)}. A shadow trial begins.`, [a.lastEventId], {
    x: a.x, y: a.y, data: { key, oldValue, newValue }, pulse: true, pulseLabel: "LAW PROPOSAL",
  });

  const seed = hash32(`${S.seed}:${S.tick}:${key}:${newValue}`);
  const baseline = runAbstractSim(S.laws, seed);
  const variantLaws = { ...S.laws, [key]: newValue };
  const variant = runAbstractSim(variantLaws, seed);
  variant.score += techEffect(a, "law");
  const adopted = variant.score > baseline.score + 0.006;

  const node = {
    id: "G" + (S.genome.length + 1), parent: S.lawNodeId || "G0", version: S.lawVersion + (adopted ? 1 : 0),
    law: key, lawName: def.name, oldValue, newValue, author: a.name, authorId: a.id, tick: S.tick,
    status: adopted ? "adopted" : "rejected", baseline, variant, rationale: forced ? "A direct test by the founder." : `${a.name}'s proposal, tested against the same seed.`,
  };
  S.genome.push(node);

  if (adopted) {
    S.laws[key] = newValue;
    S.lawVersion++;
    S.lawNodeId = node.id;
    addEvent("lawAdopted", a, `${def.name} is ratified at ${def.fmt(newValue)}. The world's law is now v${S.lawVersion}.`, [proposal.id], {
      data: { key, oldValue, newValue, node: node.id }, pulse: true, pulseLabel: "LAW RATIFIED",
    });
    S.pulse = { label: "LAW RATIFIED", text: `${def.name} becomes ${def.fmt(newValue)}. The world itself has changed.`, tick: S.tick };
  } else {
    addEvent("lawRejected", a, `${def.name} at ${def.fmt(newValue)} is rejected. Baseline ${fmt(baseline.score, 3)} vs variant ${fmt(variant.score, 3)}.`, [proposal.id], {
      data: { key, oldValue, newValue, node: node.id }, pulse: true, pulseLabel: "LAW REJECTED",
    });
    S.pulse = { label: "LAW REJECTED", text: `${a.name}'s ${def.name} proposal fails the shadow trial. The null result is kept.`, tick: S.tick };
  }
  a.thought = adopted ? "law ratified" : "law rejected";
  return { node, adopted, baseline, variant };
}

/* ---------------- steward ---------------- */
function steward() {
  const pop = population();
  if (pop < 3 && S.treasury >= 100) {
    const a = createAgent({ pos: randomWalkable(S.rng) });
    S.treasury -= 100;
    addEvent("steward", null, `The Steward seeds ${a.name} to prevent extinction. Cost: 100 Lumen.`, [], { pulse: true, pulseLabel: "STEWARD" });
  }
  if (pop > 0 && avgEnergy() < 24 && S.treasury >= 40) {
    S.treasury -= 40;
    for (const a of aliveAgents()) a.energy = clamp(a.energy + 10, 0, 100);
    addEvent("steward", null, "The Steward releases an energy reserve. Average energy restored by 10.", [], { pulse: true, pulseLabel: "STEWARD" });
  }
  if (S.treasury < 140 && !S.austerity) {
    S.austerity = true;
    addEvent("steward", null, "Treasury low. The world enters austerity; optional experiments are paused.", [], { pulse: true, pulseLabel: "STEWARD" });
  } else if (S.treasury > 420 && S.austerity) {
    S.austerity = false;
    addEvent("steward", null, "Treasury recovered. The world leaves austerity.", [], { pulse: true, pulseLabel: "STEWARD" });
  }
  if (S.absenceMode && S.tick % (SIM.dayTicks * 7) < 60) {
    addEvent("digest", null, `Absence digest: ${pop} minds, ${knownTechs().size} technologies, ${S.structures.length} structures, ${fmt(S.treasury, 0)} Lumen remaining.`, [], { pulse: true, pulseLabel: "ABSENCE DIGEST" });
  }
}

/* ---------------- the tick ---------------- */
function resolveAction(a) {
  const act = a.action;
  if (!act) return;
  switch (act.type) {
    case "eat": {
      if (a.inventory.food > 0) { a.inventory.food--; a.energy = clamp(a.energy + 14, 0, 100); }
      break;
    }
    case "forage": {
      const t = tileAt(a.x, a.y);
      if (t && t.food > 0.2) {
        const amount = Math.min(5.5, t.food) * S.laws.gatherRate * (1 + techEffect(a, "gather"));
        t.food -= amount; a.inventory.food += amount;
        a.energy = clamp(a.energy + 3.2, 0, 100);
        a.insight += 0.6 * insightMult(a);
        mintLumen(a, 1.2 * (1 + techEffect(a, "lumen")), "forage");
        useTech(a, "gather");
      }
      break;
    }
    case "gather": {
      const t = tileAt(a.x, a.y);
      const res = act.data && act.data.res;
      if (t && res && t[res] > 0.2) {
        const amount = Math.min(5, t[res]) * S.laws.gatherRate * (1 + techEffect(a, "gather"));
        t[res] -= amount;
        a.inventory[res] = (a.inventory[res] || 0) + amount;
        a.energy = clamp(a.energy + 1.5, 0, 100);
        a.insight += 0.4 * insightMult(a);
        mintLumen(a, 1 * (1 + techEffect(a, "lumen")), "gather");
        useTech(a, "gather");
      }
      break;
    }
    case "rest": {
      const fire = nearStructure(a, "campfire", 2);
      a.energy = clamp(a.energy + (fire ? 3.2 : 1.5), 0, 100);
      a.lumen = clamp(a.lumen + 1.1, 0, 100);
      a.insight += (fire ? 0.35 : 0.15) * insightMult(a);
      break;
    }
    case "explore": {
      const t = tileAt(a.x, a.y);
      if (t) {
        t.explored = true;
        a.insight += 1.1 * insightMult(a);
        spendLumen(a, 0.8);
        if (S.rng.chance(0.07 + techEffect(a, "explore"))) { t.crystal = Math.min(8, t.crystal + 2); t.maxCrystal = Math.max(t.maxCrystal, t.crystal); }
        if (S.rng.chance(0.04) && t.t === HILL) { t.t = RUIN; t.maxCrystal = Math.max(t.maxCrystal, 2); }
        useTech(a, "explore");
      }
      break;
    }
    case "experiment": tryExperiment(a); break;
    case "build": tryBuild(a); break;
    case "mutate": mutateTech(a); break;
    case "teach": tryTeach(a); break;
    case "socialize": trySocialize(a); break;
    case "reproduce": tryReproduce(a); break;
    case "proposeLaw": proposeLaw(a); break;
  }
  a.action = null;
  a.target = null;
}

function updateAgent(a) {
  a.age++;
  a.energy -= S.laws.metabolism * crisisMult("metabolism");
  a.lumen -= 0.018;
  if (a.energy <= 0 || a.age > a.lifespan) { die(a); return; }

  if (a.energy < 24 && a.inventory.food >= 1) {
    a.inventory.food--; a.energy = clamp(a.energy + 12, 0, 100);
  }
  const tile = tileAt(a.x, a.y);
  if (tile && tile.shard && tile.shard.parentId !== a.id && S.rng.chance(0.35)) absorbShard(a);

  if (!a.action) chooseAction(a);
  if (!a.action) return;

  const act = a.action;
  if (act.target && (a.x !== act.target.x || a.y !== act.target.y)) {
    const arrived = stepToward(a);
    if (!arrived) return;
  }
  act.progress++;
  if (act.progress >= act.duration) resolveAction(a);
}

function simTick() {
  S.tick++;
  if (S.tick % SIM.dayTicks === 0) S.day++;
  if (S.tick % 480 === 0) selectionPressure();
  S.treasury += 0.05 * population() + 0.01 * S.structures.length;

  for (const c of S.crises) c.remaining--;
  S.crises = S.crises.filter(c => c.remaining > 0);

  const drought = crisisMult("foodRegrowth");
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = S.tiles[y][x];
      if (t.food < t.maxFood && S.rng.chance(S.laws.foodRegrowth * drought * 0.55)) t.food = Math.min(t.maxFood, t.food + 0.6);
      if (t.wood < t.maxWood && S.rng.chance(0.006)) t.wood = Math.min(t.maxWood, t.wood + 0.4);
      if (t.stone < t.maxStone && S.rng.chance(0.003)) t.stone = Math.min(t.maxStone, t.stone + 0.3);
      if (t.crystal < t.maxCrystal && S.rng.chance(0.002)) t.crystal = Math.min(t.maxCrystal, t.crystal + 0.2);
    }
  }
  for (const s of S.structures) {
    if (s.type === "farm" && S.tick % 18 === 0) {
      const t = tileAt(s.x, s.y);
      const owner = S.agents.find(x => x.id === s.ownerId);
      const bonus = owner ? 1 + techEffect(owner, "yield") : 1;
      if (t) { t.food = Math.min(14, t.food + 1.2 * bonus); t.maxFood = Math.max(t.maxFood, 14); }
    }
  }

  for (const a of S.agents) if (a.alive) updateAgent(a);

  if (S.tick - S.lastSteward >= 60) { S.lastSteward = S.tick; steward(); }
  if (S.tick % SIM.statsEvery === 0) sampleStats();

  if (S.tick % 120 === 0) S.agents = S.agents.filter(a => a.alive || (a.deathTick !== null && S.tick - a.deathTick < 120));
}

function sampleStats() {
  S.stats.push({
    tick: S.tick, pop: population(), tech: knownTechs().size, energy: avgEnergy(),
    treasury: S.treasury, births: S.births, deaths: S.deaths, laws: S.lawVersion,
    gen: deepestGen(), structures: S.structures.length,
    species: S.techs ? S.techs.size : 0,
    variants: S.techs ? [...S.techs.values()].filter(t => t.variant && !t.extinct).length : 0,
  });
  if (S.stats.length > 360) S.stats.shift();
}

/* ---------------- reset & genesis ---------------- */
function resetWorld(seed) {
  S.seed = (seed >>> 0) || 1;
  S.rng = new RNG(S.seed);
  S.tick = 0; S.day = 0; S.running = true; S.speed = 1;
  S.absenceMode = false; S.absenceStart = 0;
  S.tiles = generateWorld(S.seed);
  S.agents = []; S.structures = []; S.events = []; S.shards = [];
  S.laws = { ...GENESIS_LAWS }; S.lawVersion = 1; S.lawNodeId = "G0";
  S.genome = [{
    id: "G0", parent: null, version: 1, law: null, lawName: "Genesis", oldValue: null, newValue: null,
    author: "THE FOUNDING", authorId: null, tick: 0, status: "root", baseline: null, variant: null,
    rationale: "The founding law set. Every later version descends from this node.",
  }];
  S.techs = new Map();
  for (const id of BASE_TECH_IDS) {
    const b = BASE_TECHS[id];
    S.techs.set(id, { ...b, id, tier: 0, parents: [], author: "THE FOUNDING", tick: 0, uses: 0, variant: false, extinct: false, effect: null });
  }
  S.treasury = 1200; S.lumenSpent = 0; S.lumenEarned = 0;
  S.interventions = 0; S.births = 0; S.deaths = 0; S.lastLawTick = -999;
  S.stats = []; S.selectedAgent = null; S.selectedTile = null; S.selectedEvent = null;
  S.selectedGenome = null; S.hover = null; S.nextId = 1; S.pulse = null;
  S.crises = []; S.austerity = false; S.lastSteward = 0; S.notices = []; S.pendingEvents = 0;
  S.lensEvent = null; S.lastTickerId = null;
  S.chainHead = "00000000";
  S.worldId = fnv1a("world:" + S.seed);
  S.parentWorld = null; S.forkedAt = 0;
  S.independent = false; S.consentMode = false; S.founderPower = 100;
  S.referendums = 0; S.refusals = 0; S.diaspora = [];
  S.chainStart = "00000000";

  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const r = 2.2 + (i % 3) * 0.7;
    let x = clamp(Math.round(cx + Math.cos(angle) * r), 1, W - 2);
    let y = clamp(Math.round(cy + Math.sin(angle) * r), 1, H - 2);
    let guard = 0;
    while (!walkable(tileAt(x, y)) && guard++ < 30) { x = clamp(x + S.rng.int(3) - 1, 1, W - 2); y = clamp(y + S.rng.int(3) - 1, 1, H - 2); }
    createAgent({ pos: { x, y }, rng: S.rng });
  }
  // the founding generation carries a few seeds of knowledge
  const starters = ["fire", "tools", "farming", "writing"];
  for (const a of S.agents) {
    if (S.rng.chance(0.5)) a.knowledge.add(S.rng.pick(starters));
    a.inventory.wood += 3; a.inventory.stone += 3;
  }
  if (S.agents[0]) S.agents[0].knowledge.add("tools");
  if (S.agents[1]) S.agents[1].knowledge.add("fire");
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.hypot(x - cx, y - cy) < 6) S.tiles[y][x].explored = true;
  }
  S.pulse = { label: "GENESIS", text: "Eight minds wake in a valley with no script. The world begins to keep its own history.", tick: 0 };
  addEvent("genesis", null, "The seed wakes. Eight minds open their eyes in the valley. No path is written.", [], { pulse: true, pulseLabel: "GENESIS" });
  sampleStats();
  renderAll();
  drawWorld();
}

/* ---------------- rendering ---------------- */
const canvas = document.getElementById("world");
const ctx = canvas.getContext("2d");
canvas.width = W * TILE; canvas.height = H * TILE;

const TERRAIN_TINT = ["#0a2233", "#2b2820", "#11251e", "#0e2a20", "#222a33", "#2a2233"];

function drawWorld() {
  const t = S.tick;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const tile = S.tiles[y][x];
      const px = x * TILE, py = y * TILE;
      const n = ((x * 7 + y * 13 + tile.t * 3) % 7) / 7;
      ctx.fillStyle = shade(TERRAIN_TINT[tile.t], 1 + (n - 0.5) * 0.13);
      ctx.fillRect(px, py, TILE, TILE);

      if (tile.t === WATER) {
        const a = 0.04 + 0.025 * Math.sin(t * 0.03 + x * 0.6 + y * 0.3);
        ctx.fillStyle = `rgba(94,234,212,${a})`;
        ctx.fillRect(px, py + TILE * 0.55, TILE, 1);
      }

      if (tile.explored) {
        drawRes(px, py, tile.food, tile.maxFood, "#5eead4", 2, 3);
        drawRes(px, py, tile.wood, tile.maxWood, "#d6a36a", 7, 3);
        drawRes(px, py, tile.stone, tile.maxStone, "#9aa8b8", 4, 8);
        drawRes(px, py, tile.crystal, tile.maxCrystal, "#a78bfa", 9, 8);
      }

      if (tile.structure) {
        const s = tile.structure;
        const owner = S.agents.find(a => a.id === s.ownerId);
        const col = owner ? owner.color : "#5eead4";
        ctx.save();
        ctx.shadowColor = col; ctx.shadowBlur = 7;
        ctx.fillStyle = "rgba(8,13,21,.85)";
        ctx.fillRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
        ctx.strokeStyle = col; ctx.lineWidth = 1;
        ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
        ctx.fillStyle = col; ctx.font = "7px 'SF Mono',monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const icon = { campfire: "△", workshop: "⚒", farm: "❖", monument: "▣", library: "≡", beacon: "✦" }[s.type] || "•";
        ctx.fillText(icon, px + TILE / 2, py + TILE / 2 + 0.5);
        ctx.restore();
      }
      if (tile.shard) {
        ctx.save();
        ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 8;
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 1.7 + Math.sin(t * 0.08) * 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  if (S.selectedTile) {
    const { x, y } = S.selectedTile;
    ctx.strokeStyle = "rgba(94,234,212,.7)"; ctx.lineWidth = 1.2;
    ctx.strokeRect(x * TILE + 0.5, y * TILE + 0.5, TILE - 1, TILE - 1);
  }

  if (S.lensEvent) drawLensThreads(S.lensEvent);

  for (const a of S.agents) {
    if (!a.alive) continue;
    const px = a.x * TILE + TILE / 2, py = a.y * TILE + TILE / 2;
    const selected = S.selectedAgent && S.selectedAgent.id === a.id;
    ctx.beginPath(); ctx.arc(px, py, 5.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (a.energy / 100));
    ctx.strokeStyle = a.energy < 25 ? "#fb7185" : a.color; ctx.lineWidth = 1; ctx.globalAlpha = 0.75; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.save();
    ctx.shadowColor = a.color; ctx.shadowBlur = selected ? 14 : 6;
    ctx.fillStyle = a.color;
    ctx.beginPath(); ctx.arc(px, py, selected ? 3.8 : 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (a.lumen > 60) { ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fillRect(px - 0.5, py - 0.5, 1, 1); }
    if (selected) {
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#dce8f7"; ctx.font = "6px 'SF Mono',monospace"; ctx.textAlign = "center";
      ctx.fillText(a.name, px, py - 9);
    }
  }

  const darkness = 0.12 + 0.10 * Math.sin(t * 0.018);
  ctx.fillStyle = `rgba(3,6,12,${clamp(darkness, 0, 0.3)})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawRes(px, py, amount, max, color, ox, oy) {
  if (amount <= 0.1) return;
  const n = Math.min(3, Math.ceil((amount / Math.max(1, max)) * 3));
  ctx.fillStyle = color; ctx.globalAlpha = 0.35 + 0.45 * (amount / Math.max(1, max));
  for (let i = 0; i < n; i++) {
    ctx.fillRect(px + ox + (i % 2) * 2, py + oy + Math.floor(i / 2) * 2, 1, 1);
  }
  ctx.globalAlpha = 1;
}

function shade(hex, f) {
  const c = hexToRgb(hex);
  return `rgb(${clamp(Math.round(c[0] * f), 0, 255)},${clamp(Math.round(c[1] * f), 0, 255)},${clamp(Math.round(c[2] * f), 0, 255)})`;
}

function drawLensThreads(ev) {
  const related = [ev, ...ev.parents.map(eventById).filter(Boolean)];
  ctx.save();
  for (const e of related) {
    if (e.x == null || e.y == null) continue;
    const px = e.x * TILE + TILE / 2, py = e.y * TILE + TILE / 2;
    const pulse = 1 + Math.sin(S.tick * 0.1) * 0.25;
    ctx.strokeStyle = "rgba(94,234,212,.55)"; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(px, py, 9 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(94,234,212,.12)";
    ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 1; i < related.length; i++) {
    const a = related[i - 1], b = related[i];
    if (a.x == null || b.x == null) continue;
    ctx.strokeStyle = "rgba(94,234,212,.3)"; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(a.x * TILE + TILE / 2, a.y * TILE + TILE / 2); ctx.lineTo(b.x * TILE + TILE / 2, b.y * TILE + TILE / 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/* ---------------- charts ---------------- */
function drawChart(id, series, colors, opts = {}) {
  const c = document.getElementById(id);
  if (!c) return;
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || 280, h = c.clientHeight || 64;
  if (c.width !== Math.floor(w * dpr) || c.height !== Math.floor(h * dpr)) { c.width = Math.floor(w * dpr); c.height = Math.floor(h * dpr); }
  const g = c.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const data = series[0] || [];
  if (data.length < 2) return;
  let min = Infinity, max = -Infinity;
  for (const arr of series) for (const v of arr) { if (v < min) min = v; if (v > max) max = v; }
  if (opts.min != null) min = opts.min;
  if (opts.max != null) max = opts.max;
  if (max - min < 1e-6) { max += 1; min -= 1; }
  const pad = (max - min) * 0.12; min -= pad; max += pad;
  const X = i => (i / Math.max(1, data.length - 1)) * (w - 4) + 2;
  const Y = v => h - 2 - ((v - min) / (max - min)) * (h - 6);
  series.forEach((arr, si) => {
    if (!arr.length) return;
    g.beginPath();
    arr.forEach((v, i) => { const x = X(i), y = Y(v); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.strokeStyle = colors[si]; g.lineWidth = 1.1; g.stroke();
    g.lineTo(X(arr.length - 1), h); g.lineTo(X(0), h); g.closePath();
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, colors[si] + "33"); grad.addColorStop(1, colors[si] + "00");
    g.fillStyle = grad; g.fill();
  });
  g.strokeStyle = "rgba(126,160,196,.12)"; g.lineWidth = 0.5;
  g.beginPath(); g.moveTo(0, h - 0.5); g.lineTo(w, h - 0.5); g.stroke();
}

function renderCharts() {
  const s = S.stats;
  drawChart("chartPop", [s.map(x => x.pop)], ["#5eead4"], { min: 0 });
  drawChart("chartTech", [s.map(x => x.tech)], ["#a78bfa"], { min: 0 });
  drawChart("chartEnergy", [s.map(x => x.energy)], ["#fbbf24"], { min: 0, max: 100 });
  drawChart("chartLumen", [s.map(x => x.treasury)], ["#60a5fa"], { min: 0 });
  drawChart("chartBD", [s.map(x => x.births), s.map(x => x.deaths)], ["#86efac", "#fb7185"], { min: 0 });
  const last = s[s.length - 1] || {};
  document.getElementById("chartPopV").textContent = last.pop ?? "—";
  document.getElementById("chartTechV").textContent = last.tech ?? "—";
  document.getElementById("chartEnergyV").textContent = last.energy != null ? fmt(last.energy, 0) : "—";
  document.getElementById("chartLumenV").textContent = last.treasury != null ? fmt(last.treasury, 0) : "—";
}

/* ---------------- UI rendering ---------------- */
function techEffectLabel(t) {
  const fx = t.effects || (t.effect ? [t.effect] : []);
  if (!fx.length) return "structural";
  return fx.map(e => "+" + Math.round(e.value * 100) + "% " + MUTATION_EFFECTS[e.type].label).join(" · ");
}

function renderTech() {
  if (!S.techs) return;
  const all = [...S.techs.values()];
  const variants = all.filter(t => t.variant && !t.extinct);
  const extinct = all.filter(t => t.extinct);
  const latest = variants.slice().sort((a, b) => (b.tick || 0) - (a.tick || 0))[0];
  document.getElementById("techSpecies").textContent = all.length;
  document.getElementById("techVariants").textContent = variants.length;
  document.getElementById("techExtinct").textContent = extinct.length;
  document.getElementById("techTier").textContent = Math.max(0, ...all.map(t => t.tier || 0));
  document.getElementById("techUses").textContent = all.reduce((s, t) => s + (t.uses || 0), 0);
  document.getElementById("techLatest").textContent = latest ? latest.name.split(" ")[0] : "—";
  if (latest) {
    document.getElementById("techPulseLabel").textContent = "LATEST MUTATION";
    document.getElementById("techPulseText").textContent = `${latest.name} — ${techEffectLabel(latest)}. Born from ${(latest.parents || []).map(p => (techDef(p) || {}).name || p).join(" + ")}.`;
  }
  drawChart("chartSpecies", [S.stats.map(x => x.species || 0), S.stats.map(x => x.variants || 0)], ["#5eead4", "#a78bfa"], { min: 0 });
  document.getElementById("chartSpeciesV").textContent = `${all.length} / ${variants.length}`;
  document.getElementById("techCountLabel").textContent = `${all.length} SPECIES`;
  const sorted = all.slice().sort((a, b) => (b.tier || 0) - (a.tier || 0) || (b.uses || 0) - (a.uses || 0));
  const list = document.getElementById("techList");
  list.innerHTML = sorted.map(t => `<div class="techrow ${t.variant ? "variant" : ""} ${t.extinct ? "extinct" : ""}" data-tech="${t.id}">
    <span class="ic">${t.icon || "◇"}</span>
    <span><span class="nm">${t.name}</span><br><span class="meta">TIER ${t.tier || 0} · ${t.variant ? "MUTANT" : "FOUNDING"} · ${t.uses || 0} USES</span></span>
    <span class="fx">${techEffectLabel(t)}</span>
  </div>`).join("");
  list.querySelectorAll("[data-tech]").forEach(el => el.addEventListener("click", () => renderTechCard(S.techs.get(el.getAttribute("data-tech")))));
  renderTechCard(latest || S.techs.get("fire"));
}

function renderTechCard(t) {
  const card = document.getElementById("techCard");
  if (!card) return;
  if (!t) { card.innerHTML = ""; return; }
  const parents = (t.parents || []).map(p => (techDef(p) || {}).name || p).join(" + ") || "the founding";
  card.innerHTML = `<div class="hd"><b>${t.icon || "◇"} ${t.name}</b><span class="badge ${t.extinct ? "no" : t.variant ? "ok" : "pending"}">${t.extinct ? "EXTINCT" : t.variant ? "MUTANT" : "FOUNDING"}</span></div>
    <div style="color:var(--muted);font-size:10.5px;line-height:1.5">${t.desc || ""}</div>
    <div style="font-family:var(--mono);font-size:8.5px;color:var(--faint);margin-top:5px">TIER ${t.tier || 0} · PARENTS: ${parents} · AUTHOR: ${t.author || "THE FOUNDING"} · ${t.uses || 0} USES</div>`;
}

function renderAll() {
  renderStats(); renderGenome(); renderTech(); renderLineage(); renderEventList(); renderLog(); renderTicker(); renderCharts();
}

function renderStats() {
  const pop = population();
  document.getElementById("dayLabel").textContent = S.day;
  document.getElementById("tickLabel").textContent = S.tick;
  document.getElementById("popLabel").textContent = pop;
  document.getElementById("statPop").textContent = pop;
  document.getElementById("statGen").textContent = deepestGen();
  document.getElementById("statTech").textContent = knownTechs().size;
  document.getElementById("statStruct").textContent = S.structures.length;
  document.getElementById("statLaw").textContent = "v" + S.lawVersion;
  document.getElementById("statLumen").textContent = fmt(S.lumenSpent, 0);
  document.getElementById("lawVersionLabel").textContent = "v" + S.lawVersion;
  document.getElementById("lineageGenV").textContent = deepestGen();
  document.getElementById("lineageBDV").textContent = S.births + " / " + S.deaths;

  if (S.pulse) {
    document.getElementById("pulseLabel").textContent = S.pulse.label;
    document.getElementById("pulseText").textContent = S.pulse.text;
  }
  const ad = S.absenceMode ? (S.tick - S.absenceStart) / SIM.dayTicks : 0;
  document.getElementById("absenceDays").textContent = fmt(ad, 1);
  document.getElementById("absenceDot").style.display = S.absenceMode ? "inline-block" : "none";
  document.getElementById("playBtn").textContent = S.running ? "❚❚" : "▶";
  document.getElementById("playBtn").title = S.running ? "Pause" : "Play";

  const ll = document.getElementById("lawList");
  ll.innerHTML = LAW_IDS.map(k => {
    const d = LAW_DEFS[k];
    const changed = Math.abs(S.laws[k] - GENESIS_LAWS[k]) > 1e-9;
    return `<div class="law ${changed ? "changed" : ""}"><span class="n">${d.name}</span><span class="val">${d.fmt(S.laws[k])}</span></div>`;
  }).join("");

  renderCharts();
  if (S.selectedAgent) inspectAgent(S.selectedAgent, true);
}

function renderGenome() {
  const tree = document.getElementById("genomeTree");
  if (!tree) return;
  const width = tree.clientWidth || 340, height = tree.clientHeight || 220;
  const depth = new Map();
  const byId = new Map(S.genome.map(g => [g.id, g]));
  function d(id) {
    if (depth.has(id)) return depth.get(id);
    const n = byId.get(id);
    const v = n && n.parent ? d(n.parent) + 1 : 0;
    depth.set(id, v); return v;
  }
  const maxDepth = Math.max(1, ...S.genome.map(g => d(g.id)));
  const cols = new Map();
  for (const g of S.genome) { const dd = d(g.id); if (!cols.has(dd)) cols.set(dd, []); cols.get(dd).push(g); }
  const xFor = dd => 18 + (dd / maxDepth) * (width - 42);
  const yFor = (dd, i) => 16 + (i + 0.5) * ((height - 32) / Math.max(1, cols.get(dd).length));

  let svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block">`;
  for (const g of S.genome) {
    if (!g.parent || !byId.has(g.parent)) continue;
    const dd = d(g.id), pd = d(g.parent);
    const pIndex = cols.get(pd).indexOf(byId.get(g.parent));
    const x1 = xFor(pd) + 7, y1 = yFor(pd, pIndex);
    const x2 = xFor(dd) - 7, y2 = yFor(dd, cols.get(dd).indexOf(g));
    const mid = (x1 + x2) / 2;
    svg += `<path d="M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}" fill="none" stroke="${g.status === "adopted" ? "rgba(134,239,172,.45)" : "rgba(251,113,133,.28)"}" stroke-width="1" ${g.status === "rejected" ? 'stroke-dasharray="2,2"' : ""}/>`;
  }
  for (const g of S.genome) {
    const dd = d(g.id), i = cols.get(dd).indexOf(g);
    const x = xFor(dd), y = yFor(dd, i);
    const col = g.status === "root" ? "#5eead4" : g.status === "adopted" ? "#86efac" : "#fb7185";
    svg += `<g data-node="${g.id}" style="cursor:pointer">`;
    svg += `<circle cx="${x}" cy="${y}" r="${S.selectedGenome && S.selectedGenome.id === g.id ? 6 : 4.2}" fill="${col}" opacity="${g.status === "rejected" ? .65 : .95}"/>`;
    svg += `<circle cx="${x}" cy="${y}" r="8" fill="none" stroke="${col}" stroke-opacity=".25" stroke-width="1"/>`;
    svg += `<text x="${x + 10}" y="${y + 3}" fill="#7d91aa" font-family="monospace" font-size="8">v${g.version}</text>`;
    svg += `</g>`;
  }
  svg += `</svg>`;
  tree.innerHTML = svg;
  tree.querySelectorAll("[data-node]").forEach(el => {
    el.addEventListener("click", () => { S.selectedGenome = byId.get(el.getAttribute("data-node")); renderGenomeCard(S.selectedGenome); });
  });

  const node = S.selectedGenome || S.genome[S.genome.length - 1];
  renderGenomeCard(node);
}

function renderGenomeCard(g) {
  const card = document.getElementById("genomeCard");
  if (!g) { card.innerHTML = `<div style="color:var(--muted)">No law versions yet.</div>`; return; }
  const badge = g.status === "root" ? `<span class="badge ok">ROOT</span>` : g.status === "adopted" ? `<span class="badge ok">ADOPTED</span>` : `<span class="badge no">REJECTED</span>`;
  const diff = g.law ? `${LAW_DEFS[g.law].name}: <span style="color:var(--cyan)">${LAW_DEFS[g.law].fmt(g.oldValue)}</span> → <span style="color:var(--violet)">${LAW_DEFS[g.law].fmt(g.newValue)}</span>` : "The founding law set.";
  const scores = g.baseline ? `<div style="display:flex;justify-content:space-between;font-size:10px;color:var(--muted);margin-top:6px"><span>baseline <b style="color:var(--ink)">${fmt(g.baseline.score, 3)}</b></span><span>variant <b style="color:var(--ink)">${fmt(g.variant.score, 3)}</b></span></div>` : "";
  card.innerHTML = `<div class="hd"><b>${g.lawName}</b>${badge}</div>
    <div style="margin-bottom:4px">${diff}</div>
    <div style="font-family:var(--mono);font-size:9px;color:var(--faint);letter-spacing:.04em">proposed by ${g.author} · tick ${g.tick}</div>
    ${scores}
    <div style="margin-top:6px;font-size:10.5px;color:var(--muted);line-height:1.5">${g.rationale}</div>`;
}

function renderLineage() {
  const list = document.getElementById("lineageList");
  if (!list) return;
  const alive = aliveAgents().sort((a, b) => b.gen - a.gen || b.energy - a.energy);
  if (!alive.length) { list.innerHTML = `<div style="color:var(--muted);font-size:11px">No minds remain. The Steward is watching.</div>`; return; }
  list.innerHTML = alive.map(a => `
    <div class="linrow" data-agent="${a.id}" style="cursor:pointer">
      <span class="sw" style="background:${a.color};color:${a.color}"></span>
      <span class="nm">${a.name}</span>
      <span class="gen">G${a.gen} · ${techCount(a)}t</span>
      <span class="bar"><i style="width:${clamp(a.energy, 0, 100)}%;background:${a.energy < 25 ? "#fb7185" : a.color}"></i></span>
      <span class="en">${fmt(a.energy, 0)}</span>
    </div>`).join("");
  list.querySelectorAll("[data-agent]").forEach(el => {
    el.addEventListener("click", () => {
      const a = S.agents.find(x => x.id === el.getAttribute("data-agent"));
      if (a) { inspectAgent(a); switchTab("observatory"); }
    });
  });
}

const TAG_LABEL = {
  genesis: "GENESIS", birth: "LIFE", death: "DEATH", discovery: "KNOW", experiment: "NULL",
  teaching: "TEACH", inheritance: "INHERIT", build: "BUILD", lawProposal: "LAW", lawAdopted: "LAW", lawRejected: "LAW",
  mutation: "TECH", extinction: "EXTINCT", steward: "STEWARD", digest: "DIGEST", crisis: "CRISIS", intervention: "HUMAN", spark: "SPARK",
};
const TAG_CLASS = {
  birth: "life", death: "death", discovery: "know", experiment: "know", teaching: "know", inheritance: "know",
  mutation: "know", extinction: "death", lawProposal: "law", lawAdopted: "law", lawRejected: "law", crisis: "crisis",
};

function renderEventList() {
  const list = document.getElementById("eventList");
  if (!list) return;
  const q = (document.getElementById("causalSearch").value || "").toLowerCase();
  const evs = S.events.filter(e => !q || e.text.toLowerCase().includes(q) || (e.actorName || "").toLowerCase().includes(q) || e.type.toLowerCase().includes(q)).slice(-80).reverse();
  list.innerHTML = evs.map(e => `<div class="ev ${TAG_CLASS[e.type] || ""}" data-ev="${e.id}">
    <div class="t">T${e.tick} · ${TAG_LABEL[e.type] || e.type.toUpperCase()} · ${e.actorName}</div>
    <div class="d"><b>${escapeHtml(e.text)}</b></div>
  </div>`).join("") || `<div style="font-size:10.5px;color:var(--faint)">No events match.</div>`;
  list.querySelectorAll("[data-ev]").forEach(el => {
    el.addEventListener("click", () => { const e = eventById(el.getAttribute("data-ev")); if (e) selectEvent(e); });
  });
}

function selectEvent(ev) {
  S.selectedEvent = ev; S.lensEvent = ev;
  const chain = document.getElementById("causalChain");
  const parents = ev.parents.map(eventById).filter(Boolean);
  const children = S.events.filter(e => e.parents.includes(ev.id)).slice(-8);
  let html = `<div style="font-family:var(--mono);font-size:8px;letter-spacing:.16em;color:var(--faint);margin-bottom:6px">SELECTED EVENT · ${ev.id}</div>`;
  html += `<div style="font-size:12px;line-height:1.5;margin-bottom:10px">${escapeHtml(ev.text)}</div>`;
  if (parents.length) {
    html += `<div style="font-family:var(--mono);font-size:8px;letter-spacing:.16em;color:var(--cyan);margin:8px 0 4px">CAUSED BY</div>`;
    for (const p of parents) html += `<div class="chainnode"><small>T${p.tick} · ${TAG_LABEL[p.type] || p.type}</small>${escapeHtml(p.text)}</div>`;
  } else {
    html += `<div style="font-family:var(--mono);font-size:8px;letter-spacing:.16em;color:var(--faint);margin:8px 0 4px">NO RECORDED PARENT — A ROOT EVENT</div>`;
  }
  if (children.length) {
    html += `<div style="font-family:var(--mono);font-size:8px;letter-spacing:.16em;color:var(--amber);margin:10px 0 4px">LED TO</div>`;
    for (const c of children) html += `<div class="chainnode"><small>T${c.tick} · ${TAG_LABEL[c.type] || c.type}</small>${escapeHtml(c.text)}</div>`;
  }
  chain.innerHTML = html;
  drawWorld();
}

function renderLog() {
  const list = document.getElementById("logList");
  if (!list) return;
  list.innerHTML = S.events.slice(-110).reverse().map(e => `<div class="logline ${TAG_CLASS[e.type] || ""}">
    <span class="tt">T${e.tick}</span><span class="tag">${TAG_LABEL[e.type] || e.type.toUpperCase()}</span><span>${escapeHtml(e.text)}</span>
  </div>`).join("");
}

function renderTicker() {
  const ticker = document.getElementById("ticker");
  if (!ticker) return;
  const evs = S.events.slice(-3).reverse();
  if (!evs.length) return;
  if (S.lastTickerId === evs[0].id) return;
  S.lastTickerId = evs[0].id;
  ticker.innerHTML = evs.map((e, i) => `<div class="tickline ${TAG_CLASS[e.type] || ""}" style="animation-delay:${i * 0.08}s"><span class="tag">${TAG_LABEL[e.type] || e.type.toUpperCase()}</span> <b>${escapeHtml(e.text)}</b></div>`).join("");
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------------- inspector ---------------- */
function inspectAgent(a, silent = false) {
  if (!a) return;
  S.selectedAgent = a; S.selectedTile = null;
  const ins = document.getElementById("inspector");
  ins.classList.add("on");
  document.getElementById("insName").textContent = a.name;
  document.getElementById("insMeta").textContent = `GEN ${a.gen} · LINEAGE ${a.lineage + 1} · ${a.alive ? "ALIVE" : "DEAD"} · ${a.age}/${a.lifespan} SEASONS`;
  const techs = [...a.knowledge].map(k => { const t = techDef(k); return t ? t.icon + " " + t.name : null; }).filter(Boolean).join(" · ") || "none yet";
  const action = a.action ? a.action.type : (a.alive ? "thinking" : "—");
  document.getElementById("insBody").innerHTML = `
    <div class="row"><span>Energy</span><span>${fmt(a.energy, 0)} / 100</span></div>
    <div class="row"><span>Lumen</span><span>${fmt(a.lumen, 0)} / 100</span></div>
    <div class="row"><span>Insight</span><span>${fmt(a.insight, 0)}</span></div>
    <div class="row"><span>Doing</span><span>${action}</span></div>
    <div class="row"><span>Knowledge</span><span>${techs}</span></div>
    <div class="row"><span>Stores</span><span>${fmt(a.inventory.food, 0)} food · ${fmt(a.inventory.wood, 0)} wood · ${fmt(a.inventory.stone, 0)} stone · ${fmt(a.inventory.crystal, 0)} crystal</span></div>
    <div class="row"><span>Children</span><span>${a.children.length}</span></div>
    <div class="row"><span>Traits</span><span>cur ${fmt(a.traits.curiosity, 1)} · soc ${fmt(a.traits.sociability, 1)} · amb ${fmt(a.traits.ambition, 1)}</span></div>`;
  const hist = S.events.filter(e => e.actorId === a.id).slice(-6).reverse();
  document.getElementById("insHist").innerHTML = hist.map(e => `<div><b>T${e.tick}</b> ${escapeHtml(e.text)}</div>`).join("") || `<div style="color:var(--faint)">No recorded events yet.</div>`;
}

function inspectTile(t) {
  if (!t) return;
  S.selectedTile = { x: t.x, y: t.y }; S.selectedAgent = null;
  const ins = document.getElementById("inspector");
  ins.classList.add("on");
  document.getElementById("insName").textContent = TERRAIN[t.t].name;
  document.getElementById("insMeta").textContent = `TILE ${t.x},${t.y} · ${t.explored ? "EXPLORED" : "UNSEEN"}`;
  document.getElementById("insBody").innerHTML = `
    <div class="row"><span>Food</span><span>${fmt(t.food, 1)} / ${fmt(t.maxFood, 0)}</span></div>
    <div class="row"><span>Wood</span><span>${fmt(t.wood, 1)} / ${fmt(t.maxWood, 0)}</span></div>
    <div class="row"><span>Stone</span><span>${fmt(t.stone, 1)} / ${fmt(t.maxStone, 0)}</span></div>
    <div class="row"><span>Crystal</span><span>${fmt(t.crystal, 1)} / ${fmt(t.maxCrystal, 0)}</span></div>
    <div class="row"><span>Structure</span><span>${t.structure ? t.structure.type + " by " + t.structure.ownerName : "—"}</span></div>
    <div class="row"><span>Memoir</span><span>${t.shard ? t.shard.name + " (G" + t.shard.gen + ")" : "—"}</span></div>`;
  const hist = S.events.filter(e => e.x === t.x && e.y === t.y).slice(-6).reverse();
  document.getElementById("insHist").innerHTML = hist.map(e => `<div><b>T${e.tick}</b> ${escapeHtml(e.text)}</div>`).join("") || `<div style="color:var(--faint)">No recorded events on this tile.</div>`;
}

function closeInspector() {
  S.selectedAgent = null; S.selectedTile = null; S.lensEvent = null;
  document.getElementById("inspector").classList.remove("on");
  drawWorld();
}

/* ---------------- interactions ---------------- */
function switchTab(name) {
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.panel === name));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === "panel-" + name));
  if (name === "genome") renderGenome();
  if (name === "tech") renderTech();
  if (name === "lineage") renderLineage();
  if (name === "causal") renderEventList();
  if (name === "log") renderLog();
}

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("on"), 2400);
}

function toggleAbsence() {
  S.absenceMode = !S.absenceMode;
  if (S.absenceMode) {
    S.absenceStart = S.tick;
    addEvent("intervention", null, "Absence mode begins. The world will run without human touch.", [], { pulse: true, pulseLabel: "ABSENCE MODE" });
    showToast("Absence mode: the world runs without you.");
  } else {
    addEvent("intervention", null, "Absence mode ends. A human has returned.", [], { pulse: true, pulseLabel: "HUMAN RETURN" });
    showToast("Absence mode off.");
  }
  document.getElementById("absenceBtn").classList.toggle("primary", S.absenceMode);
  document.getElementById("sparkBtn").style.display = S.absenceMode ? "none" : "";
  document.getElementById("crisisBtn").style.display = S.absenceMode ? "none" : "";
  renderStats();
}

function addAgentIntervention() {
  if (S.treasury < 100) { showToast("Not enough Lumen in the treasury."); return; }
  S.treasury -= 100; S.interventions++; S.absenceStart = S.tick;
  const a = createAgent({ pos: randomWalkable(S.rng) });
  addEvent("spark", a, `${a.name} is seeded by a human hand. Cost: 100 Lumen.`, [], { pulse: true, pulseLabel: "SPARK" });
  showToast(`${a.name} enters the valley.`);
  renderStats();
}

function sendCrisis(type) {
  S.interventions++; S.absenceStart = S.tick;
  if (type === "drought") {
    S.crises.push({ type: "foodRegrowth", mult: 0.25, remaining: 300, label: "Drought" });
    addEvent("crisis", null, "A drought settles over the valley. Food regrowth falls to a quarter for 300 ticks.", [], { pulse: true, pulseLabel: "CRISIS" });
  } else if (type === "plague") {
    S.crises.push({ type: "metabolism", mult: 1.6, remaining: 240, label: "Plague" });
    addEvent("crisis", null, "A plague moves through the valley. Metabolism rises by 60% for 240 ticks.", [], { pulse: true, pulseLabel: "CRISIS" });
  } else if (type === "meteor") {
    const destroyed = [];
    for (let i = 0; i < Math.min(2, S.structures.length); i++) {
      const idx = S.rng.int(S.structures.length);
      const s = S.structures[idx];
      const t = tileAt(s.x, s.y);
      if (t) t.structure = null;
      destroyed.push(s.type);
      S.structures.splice(idx, 1);
    }
    const impact = randomWalkable(S.rng);
    const t = tileAt(impact.x, impact.y);
    if (t) { t.crystal += 4; t.maxCrystal = Math.max(t.maxCrystal, t.crystal); t.food = Math.max(0, t.food - 3); }
    addEvent("crisis", null, `A meteor strikes. ${destroyed.length ? "Destroyed: " + destroyed.join(", ") + "." : "No structures were hit."} Crystal is exposed at ${impact.x},${impact.y}.`, [], { x: impact.x, y: impact.y, pulse: true, pulseLabel: "CRISIS" });
  }
  showToast("The world feels it.");
  renderStats();
}

function exportData() {
  const data = {
    project: "INFINITY Seed Lab", exportedAt: new Date().toISOString(), seed: S.seed, tick: S.tick, day: S.day,
    laws: S.laws, lawVersion: S.lawVersion, genome: S.genome, stats: S.stats,
    agents: S.agents.map(a => ({ id: a.id, name: a.name, gen: a.gen, lineage: a.lineage, parentId: a.parentId, children: a.children, alive: a.alive, age: a.age, lifespan: a.lifespan, energy: a.energy, lumen: a.lumen, insight: a.insight, knowledge: [...a.knowledge], traits: a.traits, discovered: a.discovered, built: a.built, taught: a.taught })),
    structures: S.structures, events: S.events.slice(-800),
    totals: { births: S.births, deaths: S.deaths, lumenSpent: S.lumenSpent, interventions: S.interventions },
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `infinity-seed-${S.seed}-t${S.tick}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Ledger exported.");
}

/* ---------------- init & loop ---------------- */
function initUI() {
  document.querySelectorAll("#tabs button").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.panel)));
  document.getElementById("playBtn").addEventListener("click", () => { S.running = !S.running; renderStats(); });
  document.querySelectorAll("#speedGroup button").forEach(b => b.addEventListener("click", () => {
    S.speed = Number(b.dataset.speed);
    document.querySelectorAll("#speedGroup button").forEach(x => x.classList.toggle("on", x === b));
  }));
  document.getElementById("absenceBtn").addEventListener("click", toggleAbsence);
  document.getElementById("resetBtn").addEventListener("click", () => { resetWorld((Date.now() & 0x7fffffff) >>> 0); showToast("A new seed. The valley begins again."); });
  document.getElementById("sparkBtn").addEventListener("click", addAgentIntervention);
  document.getElementById("exportBtn").addEventListener("click", exportData);
  document.getElementById("forceMutation").addEventListener("click", () => {
    const a = aliveAgents().find(x => x.knowledge.size > 0) || aliveAgents()[0];
    if (!a) { showToast("No minds are available to mutate."); return; }
    mutateTech(a);
    renderTech();
    showToast("A mutation enters the ecology.");
  });
  document.getElementById("inspectorClose").addEventListener("click", closeInspector);
  document.getElementById("causalSearch").addEventListener("input", renderEventList);

  const menu = document.createElement("div");
  menu.id = "crisisMenu";
  menu.innerHTML = `<button data-crisis="drought">DROUGHT</button><button data-crisis="plague">PLAGUE</button><button data-crisis="meteor">METEOR</button>`;
  document.body.appendChild(menu);
  document.getElementById("crisisBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(window.innerWidth - 150, r.left)) + "px";
    menu.style.top = Math.max(8, r.top - 122) + "px";
    menu.style.display = menu.style.display === "flex" ? "none" : "flex";
  });
  menu.querySelectorAll("[data-crisis]").forEach(b => b.addEventListener("click", () => { sendCrisis(b.dataset.crisis); menu.style.display = "none"; }));
  document.addEventListener("click", (e) => { if (!menu.contains(e.target) && e.target.id !== "crisisBtn") menu.style.display = "none"; });

  canvas.addEventListener("click", (e) => {
    const r = canvas.getBoundingClientRect();
    const scale = Math.min(r.width / canvas.width, r.height / canvas.height);
    const ox = (r.width - canvas.width * scale) / 2;
    const oy = (r.height - canvas.height * scale) / 2;
    const x = (e.clientX - r.left - ox) / scale;
    const y = (e.clientY - r.top - oy) / scale;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const a = aliveAgents().find(a => Math.hypot(a.x - tx, a.y - ty) < 1.6);
    if (a) { inspectAgent(a); drawWorld(); return; }
    const t = tileAt(tx, ty);
    if (t) { inspectTile(t); drawWorld(); }
  });

  document.getElementById("enterBtn").addEventListener("click", () => {
    document.getElementById("intro").classList.add("gone");
    S.running = true;
    showToast("The seed is awake. Watch, or interfere.");
  });

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.code === "Space") { e.preventDefault(); S.running = !S.running; renderStats(); }
    if (e.key === "Escape") closeInspector();
  });
}

let lastFrame = 0, acc = 0;
function loop(t) {
  if (!lastFrame) lastFrame = t;
  const dt = Math.min(120, t - lastFrame); lastFrame = t;
  if (S.running) {
    acc += dt;
    const tickMs = 210 / S.speed;
    let guard = 0;
    while (acc > tickMs && guard++ < 24) { acc -= tickMs; simTick(); }
  }
  drawWorld();
  requestAnimationFrame(loop);
}

function boot() {
  initUI();
  const params = new URLSearchParams(location.search);
  const seed = params.get("seed") ? Number(params.get("seed")) : 20261213;
  resetWorld(seed);
  setInterval(() => { renderStats(); renderTicker(); }, 420);
  setInterval(() => {
    const active = document.querySelector("#tabs button.on");
    if (active) {
      const p = active.dataset.panel;
      if (p === "lineage") renderLineage();
      if (p === "log") renderLog();
      if (p === "causal") renderEventList();
      if (p === "genome") renderGenome();
      if (p === "tech") renderTech();
    }
  }, 1200);
  requestAnimationFrame(loop);
}

window.INFINITY = {
  state: S,
  step: (n = 1) => { for (let i = 0; i < n; i++) simTick(); renderStats(); drawWorld(); },
  reset: resetWorld,
  summary: () => ({ tick: S.tick, day: S.day, population: population(), techs: knownTechs().size, structures: S.structures.length, lawVersion: S.lawVersion, genome: S.genome.length, events: S.events.length, births: S.births, deaths: S.deaths, treasury: fmt(S.treasury, 1), lumenSpent: fmt(S.lumenSpent, 1), deepestGen: deepestGen(), alive: aliveAgents().map(a => a.name) }),
  proposeLaw: (name) => { const a = aliveAgents().find(x => x.name === name) || aliveAgents()[0]; return a ? proposeLaw(a, true) : null; },
  addAgent: addAgentIntervention,
  exportData,
};

boot();
