import { currentsDestination, currentsSite, CURRENTS_EVIDENCE } from '../infinity-core/currents.ts';
import { foundryState } from '../infinity-core/foundry.ts';
import { frontierReachable, generateFrontier } from '../infinity-core/frontier.ts';
import { pairedRefuge, refugeClock, refugeSite } from '../infinity-core/refuge.ts';

const interests = ['astronomy', 'engineering', 'archaeology', 'ecology', 'mathematics', 'programming',
  'philosophy', 'art', 'history', 'biology', 'physics', 'economics', 'music', 'design'];
const playStyles = ['exploration', 'combat', 'engineering', 'strategy', 'archaeology', 'creation', 'puzzles', 'story'];
export const IMPRINT_OPTIONS = Object.freeze({
  interests: Object.freeze(interests),
  playStyles: Object.freeze(playStyles),
  genres: Object.freeze(['science-fiction', 'fantasy', 'mystery', 'adventure', 'strategy']),
  environments: Object.freeze(['celestial', 'ocean', 'forest', 'desert', 'ruins', 'city', 'ice', 'volcanic']),
  accessibility: Object.freeze(['reduced-motion', 'visual-audio-cues', 'high-contrast', 'large-text']),
  challenge: Object.freeze(['relaxed', 'balanced', 'advanced']),
  atmosphere: Object.freeze(['wonder', 'mystery', 'cosmic-horror']),
});
const profileLists = ['interests', 'playStyles', 'genres', 'environments', 'accessibility'];

function inputError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export function validateImprint(input) {
  if (!input || typeof input !== 'object' || Object.getPrototypeOf(input) !== Object.prototype ||
      !Object.hasOwn(input, 'version') || input.version !== 1 ||
      !Object.hasOwn(input, 'consent') || input.consent !== true ||
      Object.keys(input).some(key => key !== 'version' && key !== 'consent' && !Object.hasOwn(IMPRINT_OPTIONS, key))) {
    throw inputError('Use an approved IMPRINT v1 with explicit consent.');
  }
  const profile = { version: 1, consent: true };
  for (const key of profileLists) {
    if (!Object.hasOwn(input, key)) continue;
    const values = input[key];
    if (!Array.isArray(values) || values.length > 6 || new Set(values).size !== values.length ||
        !Array.from(values).every(value => IMPRINT_OPTIONS[key].includes(value))) {
      throw inputError(`Unsupported IMPRINT ${key} selection.`);
    }
    profile[key] = Object.freeze([...values]);
  }
  for (const key of ['challenge', 'atmosphere']) {
    if (!Object.hasOwn(input, key)) continue;
    if (!IMPRINT_OPTIONS[key].includes(input[key])) throw inputError(`Unsupported IMPRINT ${key} selection.`);
    profile[key] = input[key];
  }
  return Object.freeze(profile);
}

const evidenceCopy = {
  halt: 'The ferry log confirms that the ferry was stopped.',
  ledger: 'The transfer ledger dates the coolant fault before the ferry stop.',
  cargo: 'The reserve seal confirms that the food reached the lower bay intact.',
};
const interventionCopy = {
  stores: 'Equilibrium funded a storehouse.',
  grid: 'Equilibrium funded a power grid expansion.',
  welcome: 'Four Stillwater residents joined Equilibrium.',
  archive: 'Equilibrium received a copy of Stillwater’s historical archive.',
  cargo: 'The reserve cargo was sent to Equilibrium.',
};
const memoryKinds = Object.freeze({
  covenant: 'episodic',
  restoration: 'historical',
  intervention: 'historical',
  survey: 'episodic',
  awakening: 'episodic',
  refuge: 'relational',
  evidence: 'semantic',
  trace: 'semantic',
  dispatch: 'historical',
  discovery: 'semantic',
  research: 'prospective',
});

export function projectMemory(snapshot, history) {
  const imported = history.find(event => event.kind === 'journey_imported' && event.revision === 0);
  const { covenant, journal } = snapshot;
  const records = [];
  function add(type, address, crossing, summary, source = imported, evidence = type, context = {}) {
    if (!source?.id) return;
    const provenance = source === imported ? 'imported' : 'authoritative';
    records.push({
      id: `${type}/${address}/${crossing}/${evidence}`,
      kind: memoryKinds[type],
      type,
      address,
      crossing,
      summary,
      sourceEventIds: [source.id],
      recordedAt: source.recordedAt,
      visibility: 'traveler',
      provenance,
      certainty: 'recorded',
      relevance: type === 'discovery' || type === 'refuge' || type === 'dispatch' ? 3 : 2,
      ...context,
    });
  }

  add('covenant', covenant.origin, 0, covenant.choice === 'promise'
    ? 'The traveler began at Origin and made the promise to return.'
    : 'The traveler began at Origin and continued without a promise.');
  for (const address of journal.attuned) {
    add('trace', address, null, 'The traveler attuned to a frontier resonance trace.');
  }
  for (const site of journal.foundries) {
    add('restoration', site.address, site.crossing, 'The traveler restored the foundry at Equilibrium.');
  }
  for (const event of journal.interventions) {
    if (event.action === 'stores' || event.action === 'grid') {
      add('intervention', event.address, event.crossing, interventionCopy[event.action], imported, event.action);
    }
  }
  for (const refuge of journal.refuges) {
    const site = refugeSite(refuge.address, journal.foundries, refuge.surveyedAt);
    if (!site) continue;
    const clock = refugeClock(site.settlement, refuge.surveyedAt);
    add('survey', refuge.address, refuge.surveyedAt,
      `Stillwater’s clocks recorded ${clock.chamberHours} hours inside and ${clock.outsideYears} years outside.`,
      imported, 'clocks', { settlement: site.settlement.address });
    if (refuge.awakenedAt !== null) {
      add('awakening', refuge.address, refuge.awakenedAt, 'The traveler awakened four residents in Stillwater.',
        imported, 'residents', { settlement: site.settlement.address });
    }
    if (refuge.outcome && journal.interventions.some(event => event.address === site.settlement.address &&
        event.crossing === refuge.outcomeAt && event.action === refuge.outcome)) {
      add('refuge', refuge.address, refuge.outcomeAt, interventionCopy[refuge.outcome], imported, refuge.outcome,
        { settlement: site.settlement.address });
    }
  }
  for (const currents of journal.currents) {
    const site = currentsSite(currents.address, journal.refuges, journal.crossings);
    if (!site) continue;
    for (const evidence of currents.evidence) {
      if (Object.hasOwn(evidenceCopy, evidence.id)) {
        add('evidence', currents.address, evidence.crossing, evidenceCopy[evidence.id], imported, evidence.id);
      }
    }
    if (currents.dispatchedAt !== null &&
        CURRENTS_EVIDENCE.every(rule => currents.evidence.some(item => item.id === rule.id)) &&
        journal.interventions.some(event => event.address === site.settlement &&
          event.crossing === currents.dispatchedAt && event.action === 'cargo')) {
      add('dispatch', currents.address, currents.dispatchedAt, interventionCopy.cargo, imported, 'cargo',
        { settlement: site.settlement });
    }
  }

  const discoveries = new Set((snapshot.discoveries ?? []).map(discovery => discovery.id));
  const projects = new Set((snapshot.projects ?? []).map(project => project.id));
  for (const event of history) {
    const detail = event.detail ?? {};
    if (event.kind === 'complete_survey' && detail.kind === 'stillwater_survey' && discoveries.has(detail.id) &&
        typeof detail.settlement === 'string' && detail.address === pairedRefuge(detail.settlement)) {
      add('discovery', detail.address, detail.crossing,
        `The new Stillwater survey recorded ${detail.chamberHours} hours inside and ${detail.outsideYears} years outside.`,
        event, detail.id, { settlement: detail.settlement });
    }
    if (event.kind === 'start_research' && projects.has(detail.id)) {
      add('research', event.address ?? detail.address, null,
        'Equilibrium commissioned a survey of Stillwater.', event, detail.id);
    }
  }

  return records.sort((a, b) => b.relevance - a.relevance || (b.crossing ?? 0) - (a.crossing ?? 0) ||
    (a.id < b.id ? -1 : Number(a.id !== b.id)));
}

function makeCallback(records) {
  for (const discovery of records.filter(record => record.type === 'discovery')) {
    const first = records.find(record => record.type === 'survey' && record.address === discovery.address &&
      record.settlement === discovery.settlement && record.crossing <= discovery.crossing);
    if (first) return {
      text: 'I remember your first reading of those two clocks. Now there’s a second entry for the same chamber.',
      sourceEventIds: [...new Set([...first.sourceEventIds, ...discovery.sourceEventIds])],
      memoryIds: [first.id, discovery.id],
    };
  }
  const dispatch = records.find(record => record.type === 'dispatch');
  const refuge = dispatch && records.find(record => record.type === 'refuge' && record.settlement === dispatch.settlement &&
    currentsDestination(record.address) === dispatch.address && record.crossing <= dispatch.crossing);
  if (refuge) return {
    text: 'The route you opened through Stillwater is the same route that carried the reserve to Equilibrium.',
    sourceEventIds: [...new Set([...refuge.sourceEventIds, ...dispatch.sourceEventIds])],
    memoryIds: [refuge.id, dispatch.id],
  };
  return null;
}

export function lumen(snapshot, history, { assistance = true } = {}) {
  const records = projectMemory(snapshot, history);
  const latest = (...types) => records.find(record => types.includes(record.type));
  const recollections = [latest('intervention', 'restoration'), latest('refuge', 'awakening', 'survey'),
    latest('dispatch', 'evidence'), latest('discovery')].filter(Boolean);
  const pendingEvidence = records.filter(record => record.type === 'evidence');
  const needsCheck = pendingEvidence.some(record => !CURRENTS_EVIDENCE.every(rule =>
    pendingEvidence.some(other => other.address === record.address && other.id.endsWith(`/${rule.id}`))));
  return {
    message: recollections.length ? recollections.map(record => record.summary).join(' ') :
      'I don’t have any confirmed expedition memories for this journey yet.',
    recollections,
    callback: makeCallback(records),
    hint: assistance && needsCheck ? 'One entry can change the meaning of another. Check the ferry’s records together.' : null,
  };
}

const expeditionFocus = {
  astronomy: 'sky', physics: 'sky', mathematics: 'sky', art: 'sky', music: 'sky', exploration: 'sky',
  engineering: 'machines', programming: 'machines', design: 'machines', creation: 'machines',
  archaeology: 'archive', history: 'archive', philosophy: 'archive', story: 'archive', puzzles: 'archive',
  ecology: 'settlement', biology: 'settlement', economics: 'settlement', strategy: 'settlement',
};

export function planExpedition(snapshot, imprint = null, options = {}) {
  if (!options || Object.getPrototypeOf(options) !== Object.prototype ||
      Object.keys(options).some(key => key !== 'minutes')) throw inputError('Provide optional expedition minutes.');
  const { minutes = 5 } = options;
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 10) throw inputError('Choose 1 to 10 minutes.');
  const profile = imprint === null ? null : validateImprint(imprint);
  const interest = profile?.interests?.[0] ?? null;
  const focus = expeditionFocus[interest ?? profile?.playStyles?.[0]] ?? 'frontier';
  const { journal } = snapshot;
  if (journal.checkpoint !== 'frontier' || !journal.address) return null;

  const { address, generatorVersion, crossings, foundries, refuges } = journal;
  const region = generateFrontier(address, generatorVersion);
  const active = foundries.find(site => site.address === address);
  const refuge = refugeSite(address, foundries, crossings);
  const currents = currentsSite(address, refuges, crossings);
  const restored = active && foundryState(foundries, address, crossings).stage === 'settlement';
  const adjacent = kind => region.portals.find(portal => portal.kind === kind)?.destination;
  let destination = address;
  let title = 'A frontier signal';
  let objective = 'Follow the visible trail to the resonance trace and listen.';
  if (focus === 'sky') {
    const west = adjacent('Descend west');
    destination = west ?? address;
    title = 'Signals in the dark';
    objective = west ? 'Follow the west-branch trace and compare its tone with your archive.' :
      'Find the local trace and compare its tone with your archive.';
  } else if (focus === 'machines') {
    const east = adjacent('Descend east');
    destination = restored ? address : east ?? address;
    title = restored ? 'The Equilibrium workshop' : 'A frontier resonator';
    objective = restored ? 'Review the foundry ledger and check how the grid changes a harvest.' :
      east ? 'Find the east-branch resonator and record its signal.' : 'Find the local resonator and record its signal.';
  } else if (focus === 'archive') {
    destination = restored ? pairedRefuge(address) : refuge || currents ? address : adjacent('Cross Veil');
    title = restored || refuge ? 'The two clocks of Stillwater' : 'An older record';
    objective = restored || refuge ? 'Read the exchange plate and compare the chamber time with the outside ledger.' :
      currents ? 'Compare the ferry log with another recorded clue.' : 'Cross the Veil and record the trace on the other side.';
  } else if (focus === 'settlement') {
    if (restored || journal.refuges.some(record => record.address === address && record.outcome !== null)) {
      destination = restored ? address : refuge.settlement.address;
      title = 'The next harvest';
      objective = 'Review the Equilibrium ledger and see how the council’s choices affected the food stores.';
    } else if (currents) {
      title = 'The reserve cargo';
      objective = 'Look for evidence that the reserve food survived the ferry stop.';
    }
  }

  if (!frontierReachable(generateFrontier(destination, generatorVersion))) return null;
  return { title, address: destination, origin: address, objective, minutes, interest, optional: true, generatorVersion };
}
