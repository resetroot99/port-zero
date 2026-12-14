import { createCombat, DASH_RECHARGE, HEIGHT, PULSE_RECHARGE, TICK_MS, tickCombat, unit, WIDTH, type Point } from './combat.ts';
import { attune, ORIGIN_ADDRESS, restoreFoundry, type Choice } from '../infinity-core/covenant.ts';
import { foundryCell, FOUNDRY_LIMIT, foundryState } from '../infinity-core/foundry.ts';
import { FORGE_PALETTES, FRONTIER_ROOT, frontierAnchor, type ForgePalette, type FrontierRegion } from '../infinity-core/frontier.ts';
import { envoyDestination, programBeacon, signAccord } from '../infinity-core/accord.ts';
import { forgePreview } from '../infinity-core/forge.ts';
import { unseenSite } from '../infinity-core/eclipse.ts';
import { refugeClock, refugeSite } from '../infinity-core/refuge.ts';
import { currentsSite } from '../infinity-core/currents.ts';
import { beaconMotif, RESONANCE_NOTES } from '../infinity-core/resonance.ts';
import { archiveManifest, NOTE_NAMES, RECORD } from './archive.ts';
import { createArchiveBackdrop } from './archive-draw.ts';
import { canvasRenderer, drawBackdrop, type Renderer } from './draw.ts';
import { createInteriorBackdrop } from './interior-draw.ts';
import { createHorizonBackdrop } from './horizon-draw.ts';
import { createFrontierBackdrop } from './frontier-draw.ts';
import { createEclipsePanel } from './eclipse-panel.ts';
import { createCivilizationPanel } from './civilization-panel.ts';
import { createRefugePanel } from './refuge-panel.ts';
import { createCurrentsPanel } from './currents-panel.ts';
import { enterFrontier, frontierInteraction, moveFrontier } from './frontier-play.ts';
import { localProfile } from './local-profile.ts';
import { createJourneyOverlay } from './journey-draw.ts';
import { createJourney, currentNote, EVOLUTION_ENERGY, interiorManifest, journeySignal, manifest, MOTIF_PITCHES, ORIGIN_RELAY, restoreJourney, retryGuardian, tickJourney, type Journey, type JourneyAction } from './journey.ts';
import { createRelayBackdrop } from './relay-draw.ts';
import { BEARINGS, canRotate, gatePowered, receiverPowered, relayManifest, ROUTE } from './relay.ts';
import { canTune, horizonDestination, horizonManifest } from './origin-secret.ts';
import { connectJourney, type ArchitectTrial, type ConnectedSnapshot } from './connected.ts';

function select<T extends Element>(selector: string) {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

const arena = select<HTMLDivElement>('#arena');
const game = select<HTMLElement>('#game');
const covenantScreen = select<HTMLElement>('#covenant');
const promise = select<HTMLButtonElement>('#promise');
const withoutPromise = select<HTMLButtonElement>('#without-promise');
const frontierControls = select<HTMLElement>('#frontier-controls');
const frontierUse = select<HTMLButtonElement>('#frontier-use');
const foundryStatus = select<HTMLParagraphElement>('#foundry-status');
const shelterLink = select<HTMLButtonElement>('#shelter-link');
const beaconForm = select<HTMLFormElement>('#beacon-program');
const beaconMotifLabel = select<HTMLParagraphElement>('#beacon-motif');
const beaconResult = select<HTMLParagraphElement>('#beacon-result');
const beaconFields = ['#beacon-first', '#beacon-second', '#beacon-third'].map(id => select<HTMLSelectElement>(id));
for (const field of beaconFields) {
  RESONANCE_NOTES.forEach((value, index) => field.add(new Option(NOTE_NAMES[index], value)));
}
const accordButton = select<HTMLButtonElement>('#sign-accord');
const envoyLink = select<HTMLButtonElement>('#envoy-link');
const forgeForm = select<HTMLFormElement>('#forge-form');
const forgePalette = select<HTMLSelectElement>('#forge-palette');
const forgeSubmit = select<HTMLButtonElement>('#forge-submit');
const forgeResult = select<HTMLParagraphElement>('#forge-result');
const leaveForge = select<HTMLButtonElement>('#leave-forge');
const frontierJournal = select<HTMLParagraphElement>('#frontier-journal');
const equipment = select<HTMLSelectElement>('#frontier-equipment');
const storageStatus = select<HTMLParagraphElement>('#storage-status');
let canvas = select<HTMLCanvasElement>('canvas');
const modal = select<HTMLDivElement>('#modal');
const title = select<HTMLHeadingElement>('#modal-title');
const copy = select<HTMLParagraphElement>('#modal-copy');
const start = select<HTMLButtonElement>('#start');
const pulse = select<HTMLButtonElement>('#pulse');
const dash = select<HTMLButtonElement>('#dash');
const warning = select<HTMLParagraphElement>('#combat-alert');
const shieldMeter = select<HTMLProgressElement>('#shield');
const guardianMeter = select<HTMLProgressElement>('#guardian');
const shieldValue = select<HTMLOutputElement>('#shield-value');
const guardianValue = select<HTMLOutputElement>('#guardian-value');
const guardianPanel = select<HTMLDivElement>('#guardian-panel');
const secondMeterLabel = select<HTMLSpanElement>('#second-meter-label');
const objective = select<HTMLParagraphElement>('#objective');
const signalCaption = select<HTMLParagraphElement>('#signal-caption');
const sound = select<HTMLButtonElement>('#sound');
const chapter = select<HTMLParagraphElement>('#chapter');
const relayControls = select<HTMLElement>('#relay-controls');
const rotateSource = select<HTMLButtonElement>('#rotate-source');
const rotateReceiver = select<HTMLButtonElement>('#rotate-receiver');
const sourceBearing = select<HTMLSpanElement>('#source-bearing');
const receiverBearing = select<HTMLSpanElement>('#receiver-bearing');
const relayStatus = select<HTMLParagraphElement>('#relay-status');
const relayInspect = select<HTMLDetailsElement>('#relay-inspect');
const archiveControls = select<HTMLElement>('#archive-controls');
const replayRecord = select<HTMLButtonElement>('#replay-record');
const recordOrder = select<HTMLOListElement>('#record-order');
const tuneControls = select<HTMLDivElement>('#tune-controls');
const tuneButtons = select<HTMLDivElement>('#tune-buttons');
const alignmentStatus = select<HTMLParagraphElement>('#alignment-status');
select('#record-heading').textContent = `Record ${RECORD.id}`;
const orderedNotes = RECORD.pulseOrder.map((note, index) => {
  const item = document.createElement('li');
  item.textContent = `${index + 1}. ${NOTE_NAMES[note]}`;
  recordOrder.append(item);
  return { note, item };
});
const nodeButtons = NOTE_NAMES.map((name, note) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.setAttribute('aria-label', `Tune ${name}`);
  button.addEventListener('click', () => {
    enableSound();
    journeyAction = { type: 'tune-node', note };
  });
  tuneButtons.append(button);
  return button;
});
select('#relay-route').textContent = `Point the source ${BEARINGS[ROUTE.source]} toward the receiver. Then point the receiver ${BEARINGS[ROUTE.receiver]} toward the gate.`;
select('#relay-detail').textContent = `Location ${relayManifest.address}. The Interpreter can rotate both outputs here. The gate requires a signal from the receiver.`;
const practice = new URLSearchParams(location.search).get('mode') === 'trial';
const profile = practice ? null : localProfile();
if (manifest.address !== ORIGIN_ADDRESS || horizonDestination !== FRONTIER_ROOT) throw new Error('Opening addresses are inconsistent');
const paintJourney = practice ? null : createJourneyOverlay(arena);
if (practice) {
  modal.hidden = false;
  chapter.textContent = 'Relay Trial';
  document.title = 'INFINITY • Relay Trial';
  title.textContent = 'Sector Relay';
  copy.textContent = 'Get close enough to hit the guardian with a pulse. Move out of its marked blast before it lands.';
  start.textContent = 'Begin trial';
  sound.hidden = true;
} else {
  arena.dataset.region = manifest.address;
}

let journey: Journey | null = null;
let frontier: FrontierRegion | null = null;
let connected: ConnectedSnapshot | null = null;
let changeEmbodiment: (() => void) | undefined;
let enterArchitectTrial: ((trial: ArchitectTrial | null) => void) | undefined;
let frontierMessage = '';
let audio: AudioContext | null = null;
let previousNote: number | null = null;
let soundOn = true;
function enableSound() {
  if (!soundOn || practice || typeof AudioContext !== 'function') return;
  audio ??= new AudioContext();
  if (audio.state !== 'running') void audio.resume().catch(() => undefined);
}
sound.addEventListener('click', () => {
  soundOn = !soundOn;
  sound.textContent = soundOn ? 'Sound on' : 'Sound off';
  sound.setAttribute('aria-pressed', String(soundOn));
  if (soundOn) enableSound();
  else if (audio) void audio.suspend().catch(() => undefined);
});

function playSignal(note: number, delay = 0) {
  if (!soundOn || audio?.state !== 'running') return;
  const tone = audio.createOscillator();
  const envelope = audio.createGain();
  const now = audio.currentTime + delay;
  tone.type = 'sine';
  tone.frequency.value = MOTIF_PITCHES[note];
  envelope.gain.setValueAtTime(.001, now);
  envelope.gain.exponentialRampToValueAtTime(.09, now + .035);
  envelope.gain.exponentialRampToValueAtTime(.001, now + .23);
  tone.connect(envelope).connect(audio.destination);
  tone.start();
  tone.stop(now + .24);
}

function paintStory() {
  if (!journey) return;
  paintJourney?.(journey);
  const signal = journeySignal(journey);
  const note = signal ? currentNote(signal) : null;
  const tuning = journey.stage === 'origin-return' &&
    canTune(journey.alignment, journey.combat.player, ORIGIN_RELAY.console, journey.archive.recordFound);
  const recordVisible = (journey.stage === 'archive' && journey.archive.recordFound) || tuning;
  const archiveNote = recordVisible ? note : null;
  if (note !== null && note !== previousNote) playSignal(note);
  previousNote = note;
  const caption = signal && note !== null
    ? `${signal.sender} · Pulse ${signal.sequence.indexOf(note) + 1} of ${signal.sequence.length}`
    : '';
  signalCaption.hidden = !caption;
  if (signalCaption.textContent !== caption) signalCaption.textContent = caption;
  if (!recordVisible && !archiveControls.hidden && archiveControls.contains(document.activeElement)) {
    canvas.focus({ preventScroll: true });
  }
  archiveControls.hidden = !recordVisible;
  tuneControls.hidden = !tuning;
  archiveControls.dataset.tuning = String(tuning);
  if (tuning) {
    const { progress, mismatch } = journey.alignment;
    const status = mismatch ? 'Sequence reset. Start again with the first glyph.' : `${progress} of 7 nodes aligned.`;
    if (alignmentStatus.textContent !== status) alignmentStatus.textContent = status;
    nodeButtons.forEach((button, index) => {
      button.dataset.aligned = String(RECORD.pulseOrder.indexOf(index) < progress);
    });
  }
  if (recordVisible) {
    for (const item of orderedNotes) {
      if (item.note === archiveNote && !item.item.hasAttribute('aria-current')) item.item.setAttribute('aria-current', 'step');
      else if (item.note !== archiveNote && item.item.hasAttribute('aria-current')) item.item.removeAttribute('aria-current');
    }
  }
  let instruction = '';
  switch (journey.stage) {
    case 'awakening':
      instruction = journey.lumenMet
        ? journey.evolved ? 'Lumen · Your pulse is stronger now. Listen to the artifact.' : 'Lumen · I’m Lumen. The sparks leave energy behind.'
        : 'Follow the spark.';
      break;
    case 'chain':
      instruction = journey.litNodes ? 'Lumen · The charge is passing from ring to ring.' : 'Lumen · Send a pulse into the nearest relay.';
      break;
    case 'guardian':
      instruction = 'Lumen · Stay in pulse range. Dash clear when it marks the floor.';
      break;
    case 'echo':
      instruction = journey.note === 'guardian'
        ? 'Lumen · The guardian is repeating three of the artifact’s pulses.'
        : 'Lumen · I can repeat the other four. We’ll need their order later.';
      break;
    case 'escape':
      instruction = journey.fall ? 'Lumen · We’re back at the entrance. Follow the outer markers.' : 'Lumen · Follow the markers around the pull and reach the far gate.';
      break;
    case 'interior':
      if (!journey.interior.observed) instruction = 'Lumen · There’s a star inside this machine. Move to the gold marker.';
      else if (!journey.interior.sawPresence) instruction = journey.interior.secondLook
        ? 'Lumen · Those worlds only look close from here. Now follow the bent light.'
        : 'Lumen · The starlight is bending. Follow it to see what’s there.';
      else instruction = 'Lumen · Something moved through the light. The gold marker leads somewhere safe.';
      break;
    case 'relay':
      if (!journey.relay.hasInterpreter) instruction = 'Lumen · We’re safe here. Move to the gold instrument to pick up the Interpreter.';
      else if (gatePowered(journey.relay)) instruction = 'Lumen · The gate is lit. Follow the signal to the far marker.';
      else if (canRotate(journey.relay, journey.combat.player)) instruction = 'Lumen · Turn the two rings to carry the signal to the gate.';
      else instruction = 'Lumen · Interpreter acquired. Approach the source ring to use it.';
      break;
    case 'archive':
      instruction = recordVisible
        ? 'Lumen · That’s our signal. The record puts it in order. The lit passage leads back to Origin.'
        : 'Lumen · Take a closer look at the record on the central stand.';
      break;
    case 'origin-return':
      if (journey.alignment.progress === RECORD.pulseOrder.length) instruction = 'Lumen · The hidden passage is open. Follow the gold marker.';
      else if (tuning) instruction = 'Lumen · Tune the nodes in the order shown on Record 019.';
      else instruction = 'Lumen · We’re back at the first sector. Approach the gold console to tune the seven nodes.';
      break;
    case 'horizon':
      instruction = journey.sawHorizon ? 'Lumen · That’s the first horizon. The gold beacon marks a safe place to stop.' :
        'Lumen · Come to the edge. There’s a world beyond the passage.';
      break;
    case 'checkpoint':
      instruction = 'Lumen · Take a moment. The next world will still be there.';
      break;
  }
  if (objective.textContent !== instruction) objective.textContent = instruction;
}

let state = createCombat();
let target: Point | null = null;
let activePointer: number | null = null;
let pulseQueued = false;
let dashQueued = false;
let journeyAction: JourneyAction | null = null;
const keys = new Set<string>();
const moveKeys = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's']);

function resetInputs() {
  if (activePointer !== null && arena.hasPointerCapture(activePointer)) arena.releasePointerCapture(activePointer);
  activePointer = null;
  target = null;
  keys.clear();
  pulseQueued = false;
  dashQueued = false;
  journeyAction = null;
}

function aim(event: PointerEvent) {
  const bounds = canvas.getBoundingClientRect();
  target = { x: (event.clientX - bounds.left) / bounds.width * WIDTH, y: (event.clientY - bounds.top) / bounds.height * HEIGHT };
}

arena.addEventListener('pointerdown', event => {
  if (state.status !== 'running' || activePointer !== null || event.button !== 0) return;
  if (event.target instanceof Node && (relayControls.contains(event.target) || archiveControls.contains(event.target))) return;
  enableSound();
  activePointer = event.pointerId;
  arena.setPointerCapture(event.pointerId);
  aim(event);
});
arena.addEventListener('pointermove', event => {
  if (activePointer === event.pointerId) aim(event);
});
arena.addEventListener('lostpointercapture', event => {
  if (activePointer === event.pointerId) activePointer = null;
});
arena.addEventListener('pointercancel', event => {
  if (activePointer === event.pointerId) target = null;
});

pulse.addEventListener('click', () => { pulseQueued = true; });
dash.addEventListener('click', () => { dashQueued = true; });
rotateSource.addEventListener('click', () => { journeyAction = 'source'; });
rotateReceiver.addEventListener('click', () => { journeyAction = 'receiver'; });
replayRecord.addEventListener('click', () => {
  enableSound();
  journeyAction = 'replay-record';
});
window.addEventListener('keydown', event => {
  if (state.status !== 'running') return;
  if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
  const key = event.key.toLowerCase();
  if (moveKeys.has(key)) {
    event.preventDefault();
    enableSound();
    keys.add(key);
    target = null;
  } else if ((key === ' ' || key === 'shift') && !(event.target instanceof Element &&
      event.target.closest('button, summary'))) {
    event.preventDefault();
    if (!event.repeat) {
      if (key === ' ') pulseQueued = true;
      else dashQueued = true;
    }
  }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', resetInputs);
document.addEventListener('visibilitychange', resetInputs);

function inputDirection(): Point {
  const pressed = (first: string, second: string) => Number(keys.has(first) || keys.has(second));
  const direction = {
    x: pressed('arrowright', 'd') - pressed('arrowleft', 'a'),
    y: pressed('arrowdown', 's') - pressed('arrowup', 'w'),
  };
  if (direction.x || direction.y || !target) return direction;
  const delta = { x: target.x - state.player.x, y: target.y - state.player.y };
  return Math.hypot(delta.x, delta.y) > 3 ? unit(delta) : { x: 0, y: 0 };
}

function paintHud() {
  const playing = state.status === 'running';
  shieldMeter.value = state.health;
  const opening = journey?.stage === 'awakening' ? journey : null;
  guardianMeter.max = opening ? EVOLUTION_ENERGY : 120;
  guardianMeter.value = opening ? opening.energy : state.guardianHealth;
  secondMeterLabel.textContent = opening ? 'Energy' : 'Guardian';
  shieldValue.value = String(state.health);
  guardianValue.value = opening ? opening.evolved ? 'Evolved' : String(opening.energy) : String(state.guardianHealth);
  pulse.style.setProperty('--recharge', `${100 * (1 - state.pulseCooldown / PULSE_RECHARGE)}%`);
  dash.style.setProperty('--recharge', `${100 * (1 - state.dashCooldown / DASH_RECHARGE)}%`);
  const showGuardian = practice || journey?.stage === 'guardian';
  guardianPanel.classList.toggle('concealed', !showGuardian && !opening);
  arena.dataset.evolved = String(Boolean(journey?.evolved));
  pulse.disabled = !playing || state.pulseCooldown > 0 || Boolean(journey && journey.stage !== 'guardian' && journey.stage !== 'chain');
  dash.disabled = !playing || state.dashCooldown > 0 || Boolean(journey && journey.stage !== 'guardian' && journey.stage !== 'escape');
  const revealPulse = practice || journey?.stage === 'guardian';
  const revealDash = revealPulse || journey?.stage === 'escape';
  pulse.hidden = !revealPulse;
  dash.hidden = !revealDash;
  select('.actions').classList.toggle('concealed', !revealPulse && !revealDash);
  if (journey) arena.dataset.stage = journey.stage;
  if (journey?.interior.observed || journey?.stage === 'interior') {
    const observation = journey.interior;
    arena.dataset.observation = observation.sawPresence ? 'presence' : observation.observed ? 'orbit' : 'entry';
    arena.dataset.secondLook = String(observation.secondLook);
  }
  const relay = journey?.stage === 'relay' ? journey.relay : null;
  const showControls = Boolean(relay && canRotate(relay, state.player));
  if (!showControls && !relayControls.hidden) {
    if (relayControls.contains(document.activeElement)) canvas.focus({ preventScroll: true });
    relayInspect.open = false;
  }
  relayControls.hidden = !showControls;
  if (relay) {
    const powered = gatePowered(relay);
    arena.dataset.relay = powered ? 'powered' : relay.hasInterpreter ? 'scanned' : 'entry';
    if (showControls) {
      const source = BEARINGS[relay.source];
      const receiver = BEARINGS[relay.receiver];
      if (sourceBearing.textContent !== source) {
        sourceBearing.textContent = source;
        rotateSource.setAttribute('aria-label', `Rotate source, points ${source}`);
      }
      if (receiverBearing.textContent !== receiver) {
        receiverBearing.textContent = receiver;
        rotateReceiver.setAttribute('aria-label', `Rotate receiver, points ${receiver}`);
      }
      const status = receiverPowered(relay) ? 'Signal reaches the receiver.' : 'Signal hasn’t reached the receiver.';
      if (relayStatus.textContent !== status) relayStatus.textContent = status;
    }
  }
  if (journey?.archive.recordFound || journey?.stage === 'archive') {
    arena.dataset.record = journey.archive.recordFound ? RECORD.id : '';
  }
  if (journey?.stage === 'origin-return' || journey?.sawHorizon) arena.dataset.alignment = String(journey.alignment.progress);
  if (journey?.stage === 'horizon' || journey?.sawHorizon) arena.dataset.horizon = journey.sawHorizon ? 'revealed' : 'arrival';
  const message = state.warning ? 'Blast incoming' : state.hurt ? 'Shield hit' : '';
  if (warning.textContent !== message) warning.textContent = message;
  arena.dataset.state = state.status;
  const storageMessage = profile?.status ?? '';
  storageStatus.hidden = !storageMessage;
  if (storageStatus.textContent !== storageMessage) storageStatus.textContent = storageMessage;
}

async function chooseRenderer(): Promise<Renderer> {
  if (import.meta.env.MODE !== 'standalone' && document.createElement('canvas').getContext('webgl2')) {
    try {
      const { babylonRenderer } = await import('./render3d.ts');
      const renderer = babylonRenderer(canvas);
      renderer(state);
      arena.dataset.renderer = 'webgl2';
      return renderer;
    } catch (error) {
      console.warn('Using the canvas renderer', error);
      const replacement = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(replacement);
      canvas = replacement;
    }
  }
  arena.dataset.renderer = 'canvas2d';
  return canvasRenderer(canvas);
}

start.disabled = true;

async function initialize() {
  const render = await chooseRenderer();
  const backdrop = document.createElement('canvas');
  backdrop.className = 'arena-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.width = WIDTH;
  backdrop.height = HEIGHT;
  const context = backdrop.getContext('2d');
  if (!context) throw new Error('Canvas unavailable for arena backdrop');
  const background = context;
  canvas.before(backdrop);
  drawBackdrop(background);
  const paintInterior = practice ? null : createInteriorBackdrop(background);
  const paintRelay = practice ? null : createRelayBackdrop(background);
  const paintArchive = practice ? null : createArchiveBackdrop(background);
  const paintHorizon = practice ? null : createHorizonBackdrop(background);
  const paintFrontier = practice ? null : createFrontierBackdrop(background);
  let scenery = 'origin';
  let privatePreview: { region: FrontierRegion; returnState: typeof state } | null = null;
  const paintEclipse = createEclipsePanel(() => {
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview) return null;
    const kind = frontierInteraction(frontier, state.player, journal)?.kind;
    return { journal, region: frontier, place: kind === 'lens' || kind === 'chart' ? kind : null };
  }, () => {
    profile?.save();
    resetInputs();
    canvas.focus({ preventScroll: true });
  }, address => launchFrontier(address, true));
  function saveLocalDecision() {
    profile?.save();
    resetInputs();
    canvas.focus({ preventScroll: true });
  }
  const paintCivilization = createCivilizationPanel(() => {
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview || frontierInteraction(frontier, state.player, journal)?.kind !== 'foundry') return null;
    const site = journal.foundries.find(item => item.address === frontier!.address && journal.crossings - item.crossing >= 4);
    return site ? { journal, site } : null;
  }, saveLocalDecision, address => launchFrontier(address, true));
  const paintRefuge = createRefugePanel(() => {
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview) return null;
    const kind = frontierInteraction(frontier, state.player, journal)?.kind;
    return { journal, region: frontier, place: kind === 'refuge-marker' || kind === 'refuge-chamber' ? kind : null };
  }, saveLocalDecision, address => launchFrontier(address, true));
  const paintCurrents = createCurrentsPanel(() => {
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview) return null;
    const kind = frontierInteraction(frontier, state.player, journal)?.kind;
    return { journal, region: frontier, place: kind === 'halt' || kind === 'ledger' || kind === 'cargo' ? kind : null };
  }, saveLocalDecision, address => launchFrontier(address, true));
  let last = performance.now();
  let carried = 0;
  let connectedRegion: FrontierRegion | null = null;
  let architectTrial: ArchitectTrial | null = null;
  let trialStage = 0;
  let savedTravelState: typeof state | null = null;

  function draw() {
    const previousScenery = scenery;
    switch (journey?.stage) {
      case 'archive': scenery = 'archive'; break;
      case 'relay': scenery = 'relay'; break;
      case 'interior': scenery = 'interior'; break;
      case 'horizon':
      case 'checkpoint': scenery = 'horizon'; break;
      default: scenery = 'origin';
    }
    const journal = profile?.journal;
    frontierControls.hidden = !frontier || !!privatePreview || !!connected;
    leaveForge.hidden = !privatePreview || !!connected;
    if (architectTrial) {
      scenery = 'frontier';
      const marker = architectTrial.objectives[trialStage];
      const point = frontierAnchor(marker.cell);
      paintFrontier?.(architectTrial.region, false, 'dormant');
      background.strokeStyle = '#ffc17c';
      background.lineWidth = 3;
      background.beginPath();
      background.arc(point.x, point.z, 20, 0, Math.PI * 2);
      background.stroke();
      const message = marker.action === 'survey' ? 'Survey the first ring.' : marker.action === 'attune' ?
        'Approach the ring to attune its signal.' : 'Follow the return ring to finish the trial.';
      if (objective.textContent !== message) objective.textContent = message;
      arena.dataset.stage = 'architect-trial';
      arena.dataset.position = `${Math.round(state.player.x)},${Math.round(state.player.y)}`;
    } else if (connected && connectedRegion) {
      scenery = 'frontier';
      const current = connectedRegion;
      const saved = connected.journal;
      const project = connected.projects.find(item => item.address === current.address || item.target === current.address) ?? null;
      const site = project && project.target === current.address ? refugeSite(current.address, saved.foundries, saved.crossings) : null;
      const cell = site ? site.chamber : project ? foundryCell(current) : null;
      const point = cell === null ? null : frontierAnchor(cell);
      const nearby = !!point && Math.hypot(state.player.x - point.x, state.player.y - point.z) <= 30;
      const foundry = foundryState(saved.foundries, current.address, saved.crossings);
      paintFrontier?.(current, saved.attuned.includes(current.address), foundry.stage);
      if (point && project) {
        background.strokeStyle = project.status === 'completed' ? '#b0ffdc' : '#ffc17c';
        background.lineWidth = 3;
        background.beginPath();
        background.arc(point.x, point.z, 19, 0, Math.PI * 2);
        background.stroke();
        background.fillStyle = background.strokeStyle;
        background.fillRect(point.x - 2, point.z - 2, 4, 4);
      }
      const portal = current.portals.find(exit => {
        const anchor = frontierAnchor(exit.cell);
        return exit.destination && Math.hypot(state.player.x - anchor.x, state.player.y - anchor.z) <= 24;
      });
      const link = site && nearby && project ? { address: project.address, label: 'Return to Equilibrium' } :
        portal?.destination ? { address: portal.destination, label: portal.kind } : null;
      const clock = site && refugeClock(site.settlement, saved.crossings);
      const clue = clock ? `Outside ledger · ${clock.outsideYears} years. Chamber clock · ${clock.chamberHours} hours. Which recorded more elapsed time?` : '';
      continuity?.paintField(project, project ? site ? 'refuge' : 'foundry' : null, nearby, clue, link);
      arena.dataset.stage = 'connected-frontier';
      arena.dataset.generator = String(current.generatorVersion);
      arena.dataset.position = `${Math.round(state.player.x)},${Math.round(state.player.y)}`;
      const message = project && !nearby ? 'Move toward the marked ring.' : '';
      if (objective.textContent !== message) objective.textContent = message;
    } else if (connected) {
      const message = 'This account has a checkpoint before the frontier. Continue the local journey to reach the connected expedition.';
      if (objective.textContent !== message) objective.textContent = message;
    } else if (privatePreview) {
      scenery = 'frontier';
      paintFrontier?.(privatePreview.region, false, 'dormant');
      arena.dataset.stage = 'forge';
      arena.dataset.position = `${Math.round(state.player.x)},${Math.round(state.player.y)}`;
      const message = 'Explore the preview. Leave Forge to return to your expedition.';
      if (objective.textContent !== message) objective.textContent = message;
    } else if (frontier && journal) {
      scenery = 'frontier';
      const discovered = journal.attuned.includes(frontier.address);
      const foundry = foundryState(journal.foundries, frontier.address, journal.crossings);
      paintFrontier?.(frontier, discovered, foundry.stage);
      const interaction = frontierInteraction(frontier, state.player, journal);
      const place = interaction?.kind === 'lens' || interaction?.kind === 'chart' ? interaction.kind : null;
      const refugePlace = interaction?.kind === 'refuge-marker' || interaction?.kind === 'refuge-chamber' ? interaction.kind : null;
      const currentsPlace = interaction?.kind === 'halt' || interaction?.kind === 'ledger' || interaction?.kind === 'cargo' ? interaction.kind : null;
      paintEclipse(background, journal, frontier, place);
      const nearby = interaction?.kind === 'foundry';
      paintCivilization(background, frontier, journal, nearby);
      paintRefuge(background, frontier, journal, refugePlace);
      paintCurrents(background, frontier, journal, currentsPlace);
      const canRestore = nearby && foundry.stage === 'dormant' && journal.foundries.length < FOUNDRY_LIMIT;
      frontierUse.hidden = !interaction || !!place || !!refugePlace || !!currentsPlace || (nearby && !canRestore);
      const action = nearby ? 'Reactivate foundry' : interaction?.kind === 'trace' ? 'Attune echo' :
        interaction?.kind === 'portal' ? interaction.portal.kind : '';
      if (frontierUse.textContent !== action) frontierUse.textContent = action;
      foundryStatus.hidden = !nearby;
      shelterLink.hidden = !nearby || foundry.stage !== 'settlement';
      const established = nearby && foundry.stage === 'settlement';
      const beacon = journal.beacons.includes(frontier.address);
      const envoy = established ? envoyDestination(journal, frontier) : null;
      beaconForm.hidden = !established || beacon;
      accordButton.hidden = !established || !beacon || !!envoy;
      envoyLink.hidden = !envoy;
      if (!established && beaconResult.textContent) beaconResult.textContent = '';
      if (!beaconForm.hidden) {
        const pattern = beaconMotif(frontier.trace.note).map(note => NOTE_NAMES[RESONANCE_NOTES.indexOf(note)]).join(' · ');
        const clue = `The beacon plate reads ${pattern}. Set the three pulses to match.`;
        if (beaconMotifLabel.textContent !== clue) beaconMotifLabel.textContent = clue;
      }
      if (nearby) {
        const detail = {
          dormant: canRestore ? 'Dormant foundry. Restore it or leave it undisturbed.' : 'Dormant foundry. The local history has reached its limit.',
          collecting: `Collecting alloy. ${foundry.gathered} of 2 recovered for a workshop. It develops as you cross frontier portals.`,
          workshop: `Workshop online. ${foundry.stock} of 2 alloy recovered for a shelter link.`,
          settlement: envoy ? 'Relay accord recorded. The envoy signal leads to Veil 5.' : beacon ?
            'Beacon lit. The settlement offers a relay accord.' : 'Settlement established. “We remember who woke the foundry.” The shelter link is open.',
        }[foundry.stage];
        if (foundryStatus.textContent !== detail) foundryStatus.textContent = detail;
      }
      const count = journal.attuned.length;
      const notes = `${count} traces · ${20 + count * 5} XP. ${count ? 'Stride Drive quickens movement. Echo Lens listens from farther away.' : 'Attune a trace to recover the Stride Drive.'}`;
      if (frontierJournal.textContent !== notes) frontierJournal.textContent = notes;
      equipment.disabled = count === 0;
      equipment.value = journal.equipment;
      arena.dataset.stage = 'frontier';
      arena.dataset.generator = String(frontier.generatorVersion);
      arena.dataset.attuned = String(discovered);
      if (foundryCell(frontier) === null) delete arena.dataset.foundry;
      else arena.dataset.foundry = foundry.stage;
      arena.dataset.position = `${Math.round(state.player.x)},${Math.round(state.player.y)}`;
      const unseen = unseenSite(frontier, journal.accords);
      const refuge = frontier.veil === 4 && refugeSite(frontier.address, journal.foundries, journal.crossings);
      const currents = frontier.veil === 6 && currentsSite(frontier.address, journal.refuges, journal.crossings);
      const message = frontierMessage || (currents ? (currentsPlace ? '' : 'Lumen · Start at the halted ferry near the entrance.') :
        refuge ? (refugePlace ? '' : 'Lumen · Stillwater’s exchange plate and sealed chamber are near the entrance.') :
        unseen ? (place ? '' : 'Lumen · That bent light looks familiar. Approach the ripples or the archive plate near the entrance.') :
        foundryCell(frontier) === null ? 'Follow the marked portals or approach a trace to attune it.' :
          'Lumen · There’s a foundry on this side of Equilibrium. Look for the square structure near the entrance.');
      if (objective.textContent !== message) objective.textContent = message;
    } else if (journey && scenery === 'interior') paintInterior?.(journey);
    else if (journey && scenery === 'relay') paintRelay?.(journey.relay);
    else if (journey && scenery === 'archive') {
      const signal = journeySignal(journey);
      paintArchive?.(journey.archive.recordFound, signal ? currentNote(signal) : null);
    } else if (journey && scenery === 'horizon') paintHorizon?.(journey.sawHorizon);
    else if (previousScenery !== 'origin') drawBackdrop(background);
    render(state, practice || journey?.stage === 'guardian' || journey?.stage === 'echo');
    paintHud();
    paintStory();
  }

  function identifyStage(stage: Journey['stage']) {
    const detail = {
      interior: [interiorManifest.address, 'Inside the Artifact', 'Miniature universe inside the Artifact'],
      relay: [relayManifest.address, 'Measure Relay', 'Measure Relay chamber'],
      archive: [archiveManifest.address, 'Signal Archive', 'Signal Archive chamber'],
      'origin-return': [manifest.address, 'Return to Origin', 'Origin seven-node relay'],
      horizon: [horizonManifest.address, 'First Horizon', 'First Horizon lookout and shelter'],
    } as const;
    const scene = stage === 'checkpoint' ? detail.horizon : Object.hasOwn(detail, stage) ? detail[stage as keyof typeof detail] : null;
    if (!scene) return;
    arena.dataset.region = scene[0];
    chapter.textContent = scene[1];
    canvas.setAttribute('aria-label', scene[2]);
  }

  function showFinish() {
    resetInputs();
    modal.hidden = false;
    const won = state.status === 'won';
    title.textContent = won ? journey ? 'Horizon shelter reached' : 'Relay secured' : 'Shield depleted';
    copy.textContent = won
      ? journey ? 'You and Lumen recovered the Echo Lens. Take it through the gate to listen for traces in new regions.' : 'The guardian is offline. The sector relay is yours.'
      : 'Try closing in before you pulse, then dash clear when the blast is marked.';
    start.textContent = journey ? won ? 'Explore frontier' : 'Retry guardian' : 'Play again';
    if (journey && won) arena.dataset.destination = horizonDestination;
    start.focus({ preventScroll: true });
  }

  function launchFrontier(address: string, crossesPortal = false) {
    const journal = profile?.journal;
    if (!journal) return;
    const next = enterFrontier(address, journal.generatorVersion);
    frontier = next.region;
    state = next.state;
    journey = null;
    frontierMessage = '';
    beaconResult.textContent = '';
    beaconFields.forEach(field => { field.selectedIndex = 0; });
    journal.checkpoint = 'frontier';
    journal.address = address;
    if (crossesPortal && journal.crossings < Number.MAX_SAFE_INTEGER) journal.crossings++;
    profile?.save();
    resetInputs();
    modal.hidden = true;
    archiveControls.hidden = true;
    arena.dataset.region = address;
    delete arena.dataset.destination;
    chapter.textContent = `Veil ${frontier.veil} · Frontier`;
    canvas.setAttribute('aria-label', 'Generated frontier region');
    canvas.tabIndex = 0;
    canvas.focus({ preventScroll: true });
    draw();
  }

  function returnToShelter() {
    const journal = profile?.journal;
    if (!journal) return;
    journal.checkpoint = 'shelter';
    journal.address = null;
    profile?.save();
    frontier = null;
    delete arena.dataset.foundry;
    begin(false);
  }

  frontierUse.addEventListener('click', () => {
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview) return;
    const interaction = frontierInteraction(frontier, state.player, journal);
    if (interaction?.kind === 'trace' && attune(journal, frontier.address)) {
      profile?.save();
      enableSound();
      playSignal(frontier.trace.note);
      frontierMessage = journal.attuned.length === 1
        ? 'Lumen · You’ve heard this tone before. Stride Drive recovered.'
        : 'Lumen · Another part of the signal. The journal remembers this trace.';
      resetInputs();
      if (document.activeElement === frontierUse) canvas.focus({ preventScroll: true });
    } else if (interaction?.kind === 'foundry' && restoreFoundry(journal, frontier.address)) {
      profile?.save();
      resetInputs();
      frontierMessage = 'Lumen · It’s gathering alloy. We can come back after exploring.';
      if (document.activeElement === frontierUse) canvas.focus({ preventScroll: true });
    } else if (interaction?.kind === 'portal') {
      if (interaction.portal.destination) launchFrontier(interaction.portal.destination, true);
      else returnToShelter();
    }
  });

  shelterLink.addEventListener('click', () => {
    const journal = profile?.journal;
    if (frontier && journal && !privatePreview && frontierInteraction(frontier, state.player, journal)?.kind === 'foundry' &&
        foundryState(journal.foundries, frontier.address, journal.crossings).stage === 'settlement') returnToShelter();
  });

  beaconForm.addEventListener('submit', event => {
    event.preventDefault();
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview || frontierInteraction(frontier, state.player, journal)?.kind !== 'foundry') return;
    try {
      const program = beaconFields.map(field => `EMIT ${field.value}`).join('\n');
      if (!programBeacon(journal, frontier, program)) {
        beaconResult.textContent = 'The beacon stayed dark. Compare each pulse with the plate.';
        return;
      }
      profile?.save();
      resetInputs();
      canvas.focus({ preventScroll: true });
    } catch {
      beaconResult.textContent = 'Choose three notes from the beacon plate.';
    }
  });

  accordButton.addEventListener('click', () => {
    const journal = profile?.journal;
    if (frontier && journal && !privatePreview && frontierInteraction(frontier, state.player, journal)?.kind === 'foundry' &&
        signAccord(journal, frontier)) {
      profile?.save();
      resetInputs();
      canvas.focus({ preventScroll: true });
    }
  });

  envoyLink.addEventListener('click', () => {
    const journal = profile?.journal;
    if (!frontier || !journal || privatePreview || frontierInteraction(frontier, state.player, journal)?.kind !== 'foundry') return;
    const destination = envoyDestination(journal, frontier);
    if (destination) launchFrontier(destination, true);
  });

  forgeForm.addEventListener('submit', async event => {
    event.preventDefault();
    const source = frontier;
    const journal = profile?.journal;
    const palette = forgePalette.value as ForgePalette;
    if (!source || !journal || privatePreview || forgeSubmit.disabled || !FORGE_PALETTES.includes(palette)) return;
    forgeSubmit.disabled = true;
    forgeResult.textContent = '';
    try {
      const preview = await forgePreview(source.address, palette, journal.generatorVersion);
      if (source !== frontier) return;
      const next = enterFrontier(source.address, journal.generatorVersion, preview.region);
      privatePreview = { region: next.region, returnState: state };
      state = next.state;
      chapter.textContent = 'Private Forge';
      canvas.setAttribute('aria-label', 'Private Forge preview');
      resetInputs();
      draw();
      canvas.focus({ preventScroll: true });
    } catch {
      forgeResult.textContent = 'This preview could not be generated.';
    } finally {
      forgeSubmit.disabled = false;
    }
  });

  leaveForge.addEventListener('click', () => {
    if (!privatePreview || !frontier) return;
    state = privatePreview.returnState;
    privatePreview = null;
    chapter.textContent = `Veil ${frontier.veil} · Frontier`;
    canvas.setAttribute('aria-label', 'Generated frontier region');
    resetInputs();
    draw();
    canvas.focus({ preventScroll: true });
  });

  equipment.addEventListener('change', () => {
    const journal = profile?.journal;
    if (frontier && !privatePreview && journal?.attuned.length && (equipment.value === 'drive' || equipment.value === 'lens')) {
      journal.equipment = equipment.value;
      profile?.save();
    }
  });

  function begin(focus: boolean) {
    resetInputs();
    if (focus) enableSound();
    if (practice) {
      state = createCombat();
      state.status = 'running';
    } else {
      const journal = profile?.journal;
      if (focus && journey?.stage === 'checkpoint') return launchFrontier(FRONTIER_ROOT);
      if (journal?.checkpoint === 'frontier' && journal.address) return launchFrontier(journal.address);
      if (journey?.combat.status === 'lost') retryGuardian(journey);
      else journey = journal?.checkpoint === 'archive' || journal?.checkpoint === 'shelter'
        ? restoreJourney(journal.checkpoint) : createJourney();
      state = journey.combat;
      previousNote = null;
      delete arena.dataset.destination;
      delete arena.dataset.observation;
      delete arena.dataset.secondLook;
      delete arena.dataset.relay;
      delete arena.dataset.record;
      delete arena.dataset.alignment;
      delete arena.dataset.horizon;
      arena.dataset.region = manifest.address;
      chapter.textContent = 'Awakening';
      canvas.setAttribute('aria-label', 'Origin arena');
      identifyStage(journey.stage);
    }
    modal.hidden = true;
    canvas.tabIndex = 0;
    if (focus) canvas.focus({ preventScroll: true });
    last = performance.now();
    carried = 0;
    draw();
    if (state.status === 'won') showFinish();
  }
  start.addEventListener('click', () => begin(true));
  start.disabled = false;
  enterArchitectTrial = trial => {
    resetInputs();
    if (trial) {
      savedTravelState ??= state;
      architectTrial = trial;
      trialStage = 0;
      state = enterFrontier(trial.region.address, trial.region.generatorVersion, trial.region).state;
      chapter.textContent = 'Private Forge · Generated trial';
      continuity?.paintField(null, null, false);
      const surveyControls = select<HTMLElement>('#survey-controls');
      surveyControls.hidden = true;
      canvas.scrollIntoView({ block: 'nearest' });
    } else {
      architectTrial = null;
      if (savedTravelState) state = savedTravelState;
      savedTravelState = null;
      changeEmbodiment?.();
    }
    draw();
  };
  changeEmbodiment = () => {
    resetInputs();
    if (architectTrial && savedTravelState) state = savedTravelState;
    architectTrial = null;
    savedTravelState = null;
    if (!connected) {
      connectedRegion = null;
      frontier = null;
      privatePreview = null;
      if (profile?.covenant) begin(false);
      else {
        game.hidden = true;
        covenantScreen.hidden = false;
      }
      return;
    }
    const { journal } = connected;
    journey = null;
    frontier = null;
    privatePreview = null;
    archiveControls.hidden = true;
    signalCaption.hidden = true;
    modal.hidden = true;
    if (journal.address) {
      if (connectedRegion?.address !== journal.address || connectedRegion.generatorVersion !== journal.generatorVersion) {
        const next = enterFrontier(journal.address, journal.generatorVersion);
        connectedRegion = next.region;
        state = next.state;
        arena.dataset.region = journal.address;
        canvas.setAttribute('aria-label', 'Connected frontier expedition');
      }
      chapter.textContent = connectedRegion.veil === 3 ? 'Equilibrium' :
        connectedRegion.veil === 4 ? 'Stillwater Refuge' : `Veil ${connectedRegion.veil} · Frontier`;
    } else {
      connectedRegion = null;
      state = createCombat();
      chapter.textContent = 'Covenant account';
    }
    draw();
  };
  if (connected) changeEmbodiment();
  else if (practice) draw();
  else begin(false);

  function frame(now: number) {
    if ((state.status === 'running' || journey?.stage === 'echo') && !document.hidden) {
      carried = Math.min(carried + now - last, TICK_MS * 5);
      while (carried >= TICK_MS && (state.status === 'running' || journey?.stage === 'echo')) {
        const nearGuardian = journey?.stage === 'guardian' &&
          Math.hypot(state.player.x - state.guardian.x, state.player.y - state.guardian.y) < 118;
        const input = { direction: inputDirection(), pulse: pulseQueued || nearGuardian, dash: dashQueued };
        if (architectTrial) {
          moveFrontier(architectTrial.region, state, input.direction, 'lens');
          const marker = architectTrial.objectives[trialStage];
          const point = frontierAnchor(marker.cell);
          if (Math.hypot(state.player.x - point.x, state.player.y - point.z) <= 17) {
            if (marker.action === 'attune') playSignal(architectTrial.region.trace.note);
            trialStage++;
            if (trialStage === architectTrial.objectives.length) continuity?.exitForge(true);
          }
        } else if (connected && connectedRegion) moveFrontier(connectedRegion, state, input.direction, connected.journal.equipment);
        else if (privatePreview) moveFrontier(privatePreview.region, state, input.direction, 'lens');
        else if (frontier && profile?.journal) {
          moveFrontier(frontier, state, input.direction, profile.journal.equipment);
          if (input.direction.x || input.direction.y) frontierMessage = '';
        } else if (journey) {
          const previousStage = journey.stage;
          const previousTune = journey.alignment.tunedAt;
          tickJourney(journey, input, journeyAction);
          if (journeyAction && typeof journeyAction === 'object' && journey.alignment.tunedAt !== previousTune) {
            playSignal(journeyAction.note);
          }
          state = journey.combat;
          if (journey.archive.recordFound && profile?.journal?.checkpoint === 'awakening') {
            profile.journal.checkpoint = 'archive';
            profile.save();
          }
          if (journey.stage !== previousStage) {
            resetInputs();
            identifyStage(journey.stage);
            if (journey.stage === 'checkpoint' && profile?.journal) {
              profile.journal.checkpoint = 'shelter';
              profile.save();
            }
          }
        } else {
          tickCombat(state, input);
        }
        pulseQueued = false;
        dashQueued = false;
        journeyAction = null;
        carried -= TICK_MS;
      }
      draw();
      continuity?.refreshAvailability();
      if (state.status !== 'running' && journey?.stage !== 'echo') showFinish();
    }
    last = now;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

let initializationStarted = false;
function openGame() {
  covenantScreen.hidden = true;
  game.hidden = false;
  if (initializationStarted) return;
  initializationStarted = true;
  void initialize().catch(error => {
  console.error(error);
  modal.hidden = false;
  title.textContent = 'Arena unavailable';
  copy.textContent = 'This browser could not initialize a canvas for the trial.';
  start.hidden = true;
  });
}

const continuity = practice ? null : connectJourney(
  () => ({ covenant: profile?.covenant ?? null, journal: profile?.journal ?? null }),
  snapshot => {
    connected = snapshot;
    if (snapshot) openGame();
    changeEmbodiment?.();
  },
  trial => enterArchitectTrial?.(trial),
);

function depart(choice: Choice) {
  profile?.choose(choice);
  promise.disabled = true;
  withoutPromise.disabled = true;
  covenantScreen.classList.add('departing');
  enableSound();
  if (audio) void audio.resume().then(() => MOTIF_PITCHES.forEach((_, note) => playSignal(note, note * .125))).catch(() => undefined);
  window.setTimeout(() => {
    openGame();
    if (!connected && !journey) changeEmbodiment?.();
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 980);
}

if (practice || profile?.covenant) openGame();
else {
  covenantScreen.hidden = false;
  promise.addEventListener('click', () => depart('promise'), { once: true });
  withoutPromise.addEventListener('click', () => depart('continue'), { once: true });
}
