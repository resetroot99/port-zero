import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import { ContinuumStore } from './store';
import { ModelGateway } from './model-gateway';
import { answerSrpMail } from './srp-mail';

it('persists one model reply and recovers a generated reply without another call', async () => {
  const root = mkdtempSync(resolve(tmpdir(), 'srp-mail-isolated-'));
  let store = new ContinuumStore({ root });
  store.createInhabitant({ id: 'TEST-001', name: 'Test', habitatId: 'test' });
  const incoming = store.createHumanMessage({ humanId: 'tester', humanName: 'Tester', to: 'TEST-001', subject: 'Hello', body: 'What now?', thread: 'test-thread', idempotencyKey: 'test-message-00000001' }).message;
  const completeMessages = vi.fn().mockResolvedValue({ content: '{"reply":"I have no project evidence.","eventIds":[]}', promptHash: 'a'.repeat(64), outputHash: 'b'.repeat(64), inputTokens: 20, outputTokens: 10 });
  const makeGateway = () => new ModelGateway(store, [{ id: 'test', capabilities: ['mail'], chat: { provider: 'fixture', model: 'fixture', completeMessages } }]);
  await answerSrpMail({ store, gateway: makeGateway(), humanId: 'tester', inhabitant: 'TEST-001', projects: [] });
  store = new ContinuumStore({ root });
  await answerSrpMail({ store, gateway: makeGateway(), humanId: 'tester', inhabitant: 'TEST-001', projects: [] });
  expect(completeMessages).toHaveBeenCalledTimes(1);
  expect(store.listHumanMessages('tester').messages.map(m => m.body)).toEqual(['What now?', 'I have no project evidence.']);
  expect(store.listEventsPage().events.filter(e => e.type === 'participant.srp_reply.generated' && e.data.requestMessageId === incoming.id)).toHaveLength(1);
  expect(store.verify().ok).toBe(true);

  const second = store.createHumanMessage({ humanId: 'tester', humanName: 'Tester', to: 'TEST-001', subject: 'Again', body: 'Continue?', thread: 'test-thread', idempotencyKey: 'test-message-00000002' }).message;
  store.appendEvent('participant.srp_reply.generated', 'TEST-001', { requestMessageId: second.id, reply: 'Recovered answer.', provider: 'fixture', model: 'fixture' }, 'TEST-001');
  store = new ContinuumStore({ root });
  await answerSrpMail({ store, gateway: makeGateway(), humanId: 'tester', inhabitant: 'TEST-001', projects: [] });
  expect(completeMessages).toHaveBeenCalledTimes(1);
  expect(store.listHumanMessages('tester').messages.at(-1)?.body).toBe('Recovered answer.');
  expect(store.verify().ok).toBe(true);
});

it('keeps the human message unread when the model invents an event citation', async () => {
  const root = mkdtempSync(resolve(tmpdir(), 'srp-mail-invalid-'));
  const store = new ContinuumStore({ root });
  store.createInhabitant({ id: 'TEST-001', name: 'Test', habitatId: 'test' });
  store.createHumanMessage({ humanId: 'tester', humanName: 'Tester', to: 'TEST-001', subject: 'Hello', body: 'What now?', thread: 'test-thread', idempotencyKey: 'test-message-00000003' });
  const gateway = new ModelGateway(store, [{ id: 'test', capabilities: ['mail'], chat: { provider: 'fixture', model: 'fixture',
    completeMessages: async () => ({ content: '{"reply":"Done","eventIds":["invented"]}', promptHash: 'a'.repeat(64), outputHash: 'b'.repeat(64), inputTokens: 20, outputTokens: 10, latencyMs: 1 }) } }]);
  await expect(answerSrpMail({ store, gateway, humanId: 'tester', inhabitant: 'TEST-001', projects: [] })).rejects.toThrow('validation');
  expect(store.listMessages('TEST-001', { box: 'inbox', unreadOnly: true })).toHaveLength(1);
  expect(store.listHumanMessages('tester').messages).toHaveLength(1);
});
