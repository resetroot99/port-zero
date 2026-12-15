import type { Covenant, Journal } from '../infinity-core/covenant.ts';
import type { FrontierRegion } from '../infinity-core/frontier.ts';

export type Project = { id: string; address: string; target: string; status: 'active' | 'completed' };
export type ConnectedSnapshot = {
  covenant: Covenant; journal: Journal; revision: number; projects: Project[];
  discoveries: { id: string; address: string; kind: string }[];
};
type Command =
  | { kind: 'start_research' | 'visit_region'; address: string }
  | { kind: 'complete_survey'; projectId: string; answer: 'outside' | 'chamber' };
type Preview = { revision: number; command: Command; effect: unknown };
type Pending = { proposal: Preview; key: string };
export type ArchitectTrial = { region: FrontierRegion; objectives: { cell: number; action: string }[] };

function element<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

function commandKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function connectJourney(
  local: () => { covenant: Covenant | null; journal: Journal | null },
  changed: (snapshot: ConnectedSnapshot | null) => void,
  tryForge: (trial: ArchitectTrial | null) => void,
) {
  const panel = element<HTMLDetailsElement>('continuity');
  const signIn = element<HTMLFormElement>('continuity-signin');
  const importJourney = element<HTMLButtonElement>('continuity-import');
  const keyInput = element<HTMLInputElement>('continuity-key');
  const generated = element<HTMLElement>('continuity-generated');
  const generatedKey = element<HTMLInputElement>('continuity-recovery');
  const revealKey = element<HTMLButtonElement>('continuity-reveal');
  const output = element<HTMLElement>('continuity-status');
  const tools = element<HTMLElement>('continuity-tools');
  const asks = element<HTMLFormElement>('interpreter-form');
  const question = element<HTMLInputElement>('interpreter-question');
  const report = element<HTMLElement>('interpreter-report');
  const approve = element<HTMLButtonElement>('interpreter-approve');
  const field = element<HTMLElement>('survey-controls');
  const fieldCopy = element<HTMLElement>('survey-status');
  const travel = element<HTMLButtonElement>('survey-travel');
  const portal = element<HTMLButtonElement>('connected-portal');
  const answers = element<HTMLElement>('survey-answers');
  const imprint = element<HTMLFormElement>('imprint-form');
  const interest = element<HTMLSelectElement>('imprint-interest');
  const consent = element<HTMLInputElement>('imprint-consent');
  const imprintStatus = element<HTMLElement>('imprint-status');
  const forgeStatus = element<HTMLElement>('architect-status');
  const leaveForge = element<HTMLButtonElement>('architect-leave');
  const portZeroPanel = element<HTMLDetailsElement>('port-zero-archive');
  const portZeroStatus = element<HTMLElement>('port-zero-status');
  const portZeroRecord = element<HTMLElement>('port-zero-record');
  const contactPanel = element<HTMLDetailsElement>('port-zero-contact');
  const contactStatus = element<HTMLElement>('port-zero-contact-status');
  const contactThread = element<HTMLElement>('port-zero-thread');
  const contactProjects = element<HTMLElement>('port-zero-projects');
  const contactText = element<HTMLInputElement>('port-zero-text');

  let token = '';
  let snapshot: ConnectedSnapshot | null = null;
  let pending: Pending | null = null;
  let busy = false;
  let requestId = 0;
  let mcpVersion: string | null = null;
  let available = false;
  let portZeroAvailable = false;
  let contactAvailable = false;
  let contactRequest: { requestId: string; text: string } | null = null;
  const contactKey = () => `infinity.contact.${snapshot?.covenant.id}`;

  async function request<T>(path: string, method = 'GET', payload?: unknown) {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    if (path === '/mcp') {
      headers.Accept = 'application/json, text/event-stream';
      if (mcpVersion) headers['MCP-Protocol-Version'] = mcpVersion;
    }
    const response = await fetch(path, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
    if (response.status === 202) return undefined as T;
    const value = await response.json();
    if (!response.ok) throw new Error(value.error ?? 'Connection interrupted.');
    return value as T;
  }

  async function mcp(name: string, args: object = {}) {
    if (!mcpVersion) {
      const handshake = await request<{ result?: { protocolVersion: string } }>('/mcp', 'POST', {
        jsonrpc: '2.0', id: ++requestId, method: 'initialize', params: {
          protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'infinity-field-interpreter', version: '1.0.0' },
        },
      });
      if (!handshake.result?.protocolVersion) throw new Error('Interpreter connection failed.');
      mcpVersion = handshake.result.protocolVersion;
      await request('/mcp', 'POST', { jsonrpc: '2.0', method: 'notifications/initialized' });
    }
    const result = await request<{
      result?: { structuredContent?: unknown; content?: { text: string }[]; isError?: boolean };
      error?: { message: string };
    }>('/mcp', 'POST', { jsonrpc: '2.0', id: ++requestId, method: 'tools/call', params: { name, arguments: args } });
    if (result.error || result.result?.isError) throw new Error(result.error?.message ?? result.result?.content?.[0]?.text ?? 'Action unavailable.');
    return result.result?.structuredContent ?? JSON.parse(result.result?.content?.[0]?.text ?? 'null');
  }

  function update(next: ConnectedSnapshot | null) {
    leaveForge.hidden = true;
    forgeStatus.textContent = '';
    snapshot = next;
    signIn.hidden = !!next;
    tools.hidden = !next;
    portZeroPanel.hidden = !next || !portZeroAvailable;
    contactPanel.hidden = !next || !contactAvailable;
    if (!next) {
      portZeroPanel.open = false;
      portZeroStatus.textContent = '';
      portZeroRecord.replaceChildren();
      contactPanel.open = false;
      contactStatus.textContent = '';
      contactThread.replaceChildren();
      contactProjects.replaceChildren();
      contactText.value = '';
      contactRequest = null;
    } else {
      try {
        contactRequest = JSON.parse(sessionStorage.getItem(contactKey()) ?? 'null');
        if (contactRequest) contactText.value = contactRequest.text;
      } catch { contactRequest = null; }
    }
    field.hidden = !next?.journal.address;
    importJourney.hidden = !!next || local().journal?.checkpoint !== 'frontier';
    approve.hidden = !pending;
    changed(next);
  }

  async function checkContact() {
    const result = await request<{
      status: 'live' | 'stale' | 'offline'; syncedAt: string | null;
      relationship: { inhabitantId: string; name: string } | null;
      messages: { from: string; at: string; body: string; causalEventId: string }[];
      projects: { id: string; status: string; objective?: string }[];
      events: { id: string; projectId: string; step?: number; status?: string; type: string }[];
    }>(
      '/api/infinity/port-zero/contact',
    );
    const entries = result.messages.map(message => {
      const entry = document.createElement('li');
      const author = message.from === result.relationship?.inhabitantId ? result.relationship.name : 'You';
      entry.textContent = `${author} · ${new Date(message.at).toLocaleString()}\n${message.body}\n${message.causalEventId}`;
      return entry;
    });
    contactThread.replaceChildren(...entries);
    contactProjects.replaceChildren(...[
      ...result.projects.map(project => `${project.objective || project.id} · ${project.status}`),
      ...result.events.map(event => `${event.projectId} · ${event.type === 'project.completed' ? 'completed' : 'step ' + event.step} · ${event.id}`),
    ].map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    const when = result.syncedAt && new Date(result.syncedAt).toLocaleString();
    contactStatus.textContent = `Port Zero ${result.status}.${when ? ' Last sync ' + when + '.' : ''}`;
  }
  element('port-zero-refresh').addEventListener('click', () => void perform(checkContact, contactStatus));
  for (const state of ['entered', 'left'] as const) {
    element(state === 'entered' ? 'port-zero-enter' : 'port-zero-leave').addEventListener('click', () => void perform(async () => {
      const key = `infinity.presence.${snapshot?.covenant.id}.${state}`;
      let requestId: string;
      try { requestId = sessionStorage.getItem(key) ?? crypto.randomUUID(); sessionStorage.setItem(key, requestId); }
      catch { requestId = crypto.randomUUID(); }
      await request('/api/infinity/port-zero/presence', 'POST', { requestId, state });
      try { sessionStorage.removeItem(key); } catch { /* optional storage */ }
      contactStatus.textContent = state === 'entered' ? 'Entry recorded.' : 'Departure recorded.';
    }, contactStatus));
  }
  element('port-zero-message').addEventListener('submit', event => {
    event.preventDefault();
    void perform(async () => {
      const text = contactText.value.trim();
      if (!text) throw new Error('Enter a message.');
      if (contactRequest?.text !== text) contactRequest = { requestId: crypto.randomUUID(), text };
      try { sessionStorage.setItem(contactKey(), JSON.stringify(contactRequest)); } catch { /* optional storage */ }
      await request('/api/infinity/port-zero/contact', 'POST', contactRequest);
      contactRequest = null;
      contactText.value = '';
      try { sessionStorage.removeItem(contactKey()); } catch { /* optional storage */ }
      await checkContact();
      contactStatus.textContent = 'Message delivered. ' + contactStatus.textContent;
    }, contactStatus);
  });

  element('port-zero-read').addEventListener('click', () => void perform(async () => {
    const archive = await request<{
      identity: { id: string; name: string; worldAddress: string };
      source: { exportedAt: string; checksum: string };
      memories: { text: string }[];
      objectives: { text: string; status: string }[];
      events: { id: string; summary: string }[];
      artifacts: { name: string; status: string }[];
    }>('/api/infinity/port-zero/archive');
    portZeroStatus.textContent = `Historical export · ${archive.source.exportedAt}`;
    const rows = [
      ['Inhabitant', [`${archive.identity.name} · ${archive.identity.id}`, archive.identity.worldAddress]],
      ['Memories', archive.memories.map(item => item.text)],
      ['Objectives', archive.objectives.map(item => `${item.text} · ${item.status}`)],
      ['Causal events', archive.events.map(item => `${item.id} · ${item.summary}`)],
      ['Artifacts', archive.artifacts.map(item => `${item.name} · ${item.status}`)],
      ['Export checksum', [archive.source.checksum]],
    ] as const;
    portZeroRecord.replaceChildren();
    for (const [label, values] of rows) {
      const heading = document.createElement('dt');
      heading.textContent = label;
      portZeroRecord.append(heading);
      for (const value of values) {
        const detail = document.createElement('dd');
        detail.textContent = value;
        portZeroRecord.append(detail);
      }
    }
  }, portZeroStatus));

  element('architect-preview').addEventListener('click', () => void perform(async () => {
    const preview = await request<{
      manifest: ArchitectTrial; validation: { simulation: { travelSteps: number } };
    }>('/api/infinity/forge/preview', 'POST', { useProvider: false });
    tryForge(preview.manifest);
    leaveForge.hidden = false;
    forgeStatus.textContent = `A private trial with ${preview.validation.simulation.travelSteps} verified steps. Follow each marked ring.`;
  }, forgeStatus));
  function exitForge(complete = false) {
    tryForge(null);
    leaveForge.hidden = true;
    forgeStatus.textContent = complete ? 'Trial completed. You’re back in the frontier.' : 'Returned to the frontier.';
  }
  leaveForge.addEventListener('click', () => exitForge());

  async function perform(action: () => Promise<void>, status = output) {
    if (busy) return;
    busy = true;
    status.textContent = '';
    try { await action(); }
    catch (error) { status.textContent = error instanceof Error ? error.message : 'Connection interrupted.'; }
    finally { busy = false; }
  }

  async function persistSignIn() {
    const next = await request<ConnectedSnapshot>('/api/infinity/state');
    try { sessionStorage.setItem('infinity.recovery.session', token); } catch { /* current page still works */ }
    update(next);
    output.textContent = 'Covenant connected.';
  }

  signIn.addEventListener('submit', event => {
    event.preventDefault();
    void perform(async () => {
      token = keyInput.value.trim();
      try { await persistSignIn(); }
      catch (error) { token = ''; throw error; }
      keyInput.value = '';
    });
  });
  importJourney.addEventListener('click', () => void perform(async () => {
    const browser = local();
    if (!browser.covenant || !browser.journal || browser.journal.checkpoint !== 'frontier') return;
    const result = await request<{ token: string; snapshot: ConnectedSnapshot }>('/api/infinity/accounts', 'POST', { ...browser, consent: true });
    token = result.token;
    generatedKey.value = token;
    generated.hidden = false;
    await persistSignIn();
  }));
  revealKey.addEventListener('click', () => {
    const show = generatedKey.type === 'password';
    generatedKey.type = show ? 'text' : 'password';
    revealKey.textContent = show ? 'Hide key' : 'Show key';
    revealKey.setAttribute('aria-pressed', String(show));
  });
  element('continuity-copy').addEventListener('click', () => void perform(async () => {
    await navigator.clipboard.writeText(generatedKey.value);
    output.textContent = 'Recovery key copied.';
  }));
  element('continuity-refresh').addEventListener('click', () => void perform(async () => {
    update(await request<ConnectedSnapshot>('/api/infinity/state'));
    output.textContent = 'Universe refreshed.';
  }));
  element('continuity-signout').addEventListener('click', () => {
    if (busy) return;
    token = '';
    mcpVersion = null;
    pending = null;
    generatedKey.value = '';
    generatedKey.type = 'password';
    revealKey.textContent = 'Show key';
    revealKey.setAttribute('aria-pressed', 'false');
    generated.hidden = true;
    report.textContent = '';
    imprintStatus.textContent = '';
    consent.checked = false;
    try { sessionStorage.removeItem('infinity.recovery.session'); } catch { /* no persisted key */ }
    update(null);
    output.textContent = 'Signed out.';
  });

  function settlementAddress() {
    const journal = snapshot?.journal;
    const site = journal?.foundries.find(item => journal.crossings - item.crossing >= 4 && item.address === journal.address) ??
      journal?.foundries.find(item => journal.crossings - item.crossing >= 4);
    if (!site) throw new Error('Restore an Equilibrium settlement before proposing research.');
    return site.address;
  }

  asks.addEventListener('submit', event => {
    event.preventDefault();
    void perform(async () => {
      pending = null;
      approve.hidden = true;
      const text = question.value.toLowerCase().trim();
      if (/research|survey/.test(text)) {
        const command = { kind: 'start_research', address: settlementAddress() } as const;
        const proposal = await mcp('preview_action', { command }) as Preview;
        pending = { proposal, key: commandKey() };
        approve.hidden = false;
        report.textContent = 'Proposed action. Open a survey at the Equilibrium foundry. Approve to install its signal in the world.';
      } else if (/lumen|companion/.test(text)) {
        const data = await mcp('speak_to_companion');
        report.textContent = [data.message, data.callback?.text].filter(Boolean).join('\n');
      } else if (/archive|discover|remember|history/.test(text)) {
        const data = await mcp('get_journey_memory');
        const rows = Array.isArray(data) ? data : data.records ?? data.memories;
        report.textContent = rows?.map((item: { summary: string }) => item.summary).join('\n') || JSON.stringify(data);
      } else if (/equilibrium|civilization/.test(text)) {
        const data = await mcp('get_civilization', { address: settlementAddress() });
        report.textContent = typeof data.population === 'number' ?
          `Equilibrium · ${data.population} residents · cycle ${data.epoch ?? data.cycle ?? '—'}. ${data.address}.` :
          data.found ? `Equilibrium · ${data.stage} · ${data.address}.` : 'No restored Equilibrium foundry is recorded.';
      } else if (/expedition/.test(text)) {
        const data = await mcp('plan_expedition', { minutes: 5 });
        const plan = data?.expedition ?? data;
        report.textContent = plan?.title ? `${plan.title} · ${plan.minutes} min. ${plan.objective}` : 'Reach the frontier to plan an expedition.';
      } else {
        report.textContent = 'Ask about Equilibrium, speak to Lumen, open the archive, propose a survey, or plan an expedition.';
      }
    }, report);
  });

  async function applyCommand(command: Command) {
    const proposal = await request<Preview>('/api/infinity/preview', 'POST', command);
    const result = await request<{ snapshot: ConnectedSnapshot }>('/api/infinity/commit', 'POST', {
      command, expectedRevision: proposal.revision, idempotencyKey: commandKey(), confirmed: true,
    });
    update(result.snapshot);
  }

  approve.addEventListener('click', () => void perform(async () => {
    if (!pending) return;
    const { proposal, key } = pending;
    const result = await mcp('commit_action', {
      command: proposal.command, expectedRevision: proposal.revision, idempotencyKey: key, confirmed: true,
    });
    pending = null;
    approve.hidden = true;
    update(result.snapshot ?? await request<ConnectedSnapshot>('/api/infinity/state'));
    report.textContent = 'Survey approved. The foundry signal is now live.';
  }, report));

  let activeProject: Project | null = null;
  let destination: string | null = null;
  function paintField(project: Project | null, location: 'foundry' | 'refuge' | null, nearby: boolean, clue = '',
    link: { address: string; label: string } | null = null) {
    activeProject = project;
    destination = link?.address ?? null;
    portal.hidden = !link;
    if (link && portal.textContent !== link.label) portal.textContent = link.label;
    field.hidden = !snapshot?.journal.address;
    travel.hidden = !project || location !== 'foundry' || !nearby || project.status === 'completed';
    answers.hidden = !project || location !== 'refuge' || !nearby || project.status === 'completed';
    const status = !project ? 'Ask the Interpreter to propose an Equilibrium survey.' :
      project.status === 'completed' ? 'Clock divergence verified. The discovery is in your archive.' :
      location === 'foundry' ? nearby ? 'The research signal links to Stillwater Refuge.' : 'Approach the ring at the foundry to follow the survey signal.' :
      nearby ? clue : 'Approach the marked chamber to inspect both clocks.';
    if (fieldCopy.textContent !== status) fieldCopy.textContent = status;
  }

  portal.addEventListener('click', () => void perform(async () => {
    if (destination && !portal.hidden) await applyCommand({ kind: 'visit_region', address: destination });
  }, element('survey-result')));
  travel.addEventListener('click', () => void perform(async () => {
    if (!activeProject || travel.hidden) return;
    await applyCommand({ kind: 'visit_region', address: activeProject.target });
  }, element('survey-result')));
  for (const button of answers.querySelectorAll<HTMLButtonElement>('button')) {
    button.addEventListener('click', () => void perform(async () => {
      if (!activeProject || answers.hidden) return;
      const answer = button.value === 'outside' ? 'outside' : 'chamber';
      await applyCommand({ kind: 'complete_survey', projectId: activeProject.id, answer });
      element('survey-result').textContent = 'Research complete. Clock divergence archived.';
    }, element('survey-result')));
  }

  imprint.addEventListener('submit', event => {
    event.preventDefault();
    void perform(async () => {
      if (!consent.checked) throw new Error('Select the approval checkbox to save this interest.');
      await request('/api/infinity/imprint', 'PUT', { version: 1, consent: true, interests: [interest.value] });
      imprintStatus.textContent = `Saved ${interest.options[interest.selectedIndex]?.text ?? interest.value}. Ask for an expedition to try it.`;
    }, imprintStatus);
  });
  element('imprint-inspect').addEventListener('click', () => void perform(async () => {
    const result = await request<{ interests: string[] } | null>('/api/infinity/imprint');
    imprintStatus.textContent = result ? JSON.stringify(result) : 'No interests saved.';
  }, imprintStatus));
  element('imprint-delete').addEventListener('click', () => void perform(async () => {
    await request('/api/infinity/imprint', 'DELETE');
    consent.checked = false;
    imprintStatus.textContent = 'Personalization deleted.';
  }, imprintStatus));

  if (location.protocol !== 'file:' && import.meta.env.MODE !== 'standalone') {
    void request<{ portZeroArchive?: boolean; portZeroContact?: boolean; portZeroPresence?: boolean }>('/api/infinity/health').then(health => {
      available = true;
      portZeroAvailable = health.portZeroArchive === true;
      contactAvailable = health.portZeroContact === true;
      element('port-zero-enter').hidden = health.portZeroPresence !== true;
      element('port-zero-leave').hidden = health.portZeroPresence !== true;
      panel.hidden = false;
      importJourney.hidden = local().journal?.checkpoint !== 'frontier';
      let previous: string | null = null;
      try { previous = sessionStorage.getItem('infinity.recovery.session'); } catch { /* optional storage */ }
      if (previous) {
        token = previous;
        void perform(async () => {
          try { await persistSignIn(); }
          catch (error) { token = ''; throw error; }
        });
      }
    }).catch(() => undefined);
  }
  return { paintField, exitForge, refreshAvailability: () => {
    if (available && !snapshot) importJourney.hidden = local().journal?.checkpoint !== 'frontier';
  } };
}
