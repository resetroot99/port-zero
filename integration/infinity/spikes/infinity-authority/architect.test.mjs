import assert from 'node:assert/strict';
import test from 'node:test';
import { FRONTIER_ROOT, frontierAnchor, frontierReachable, generateFrontier } from '../infinity-core/frontier.ts';
import { enterFrontier, frontierInteraction } from '../infinity-combat-lab/frontier-play.ts';
import { createCovenant, createJournal, ORIGIN_ADDRESS } from '../infinity-core/covenant.ts';
import { authorizeArchitectPublication, createOpenAIArchitectProvider, generateArchitectPreview } from './architect.mjs';

const pin = { address: FRONTIER_ROOT, generatorVersion: 2 };
const proposal = { schemaVersion: 1, ...pin, palette: 'ice', composition: 'survey-crossing' };
const mockProvider = (candidate = proposal) => ({
  name: 'fixture',
  async propose() {
    return { proposal: candidate, modelVersion: 'fixture-v1' };
  },
});

test('deterministic previews preserve pinned geography across both generator versions', async () => {
  for (const generatorVersion of [1, 2]) {
    const request = { ...pin, generatorVersion };
    const base = generateFrontier(request.address, generatorVersion);
    const preview = await generateArchitectPreview(request);
    assert.deepEqual(preview, await generateArchitectPreview(request));
    assert.equal(preview.scope, 'private-preview');
    assert.equal(preview.provenance.source, 'deterministic');
    assert.equal(preview.provenance.seed, base.seed);
    assert.deepEqual(preview.manifest.region, base);
    assert.equal(frontierReachable(preview.manifest.region), true);
    assert.ok(preview.validation.simulation.travelSteps <= preview.validation.simulation.maxTravelSteps);
  }
});

test('provider composes a reachable trace and return using the existing frontier contracts', async () => {
  const preview = await generateArchitectPreview(pin, { provider: mockProvider() });
  assert.equal(preview.provenance.modelVersion, 'fixture-v1');
  assert.equal(preview.provenance.source, 'provider');
  assert.equal(preview.manifest.region.palette, 1);
  assert.equal(preview.validation.returnPreserved, true);
  const { region } = enterFrontier(pin.address, pin.generatorVersion, preview.manifest.region);
  const [survey, trace, exit] = preview.manifest.objectives;
  assert.deepEqual([survey.action, trace.action, exit.action], ['survey', 'attune', 'return']);
  const journal = createJournal(createCovenant('8eecb0e7-98c1-43eb-bed5-d890ed8ebf71', 'continue'));
  const interaction = objective => {
    const point = frontierAnchor(objective.cell);
    return frontierInteraction(region, { x: point.x, y: point.z }, journal);
  };
  assert.equal(interaction(survey).portal.kind, 'Cross Veil');
  assert.equal(interaction(trace).kind, 'trace');
  assert.equal(interaction(exit).portal.kind, 'Return');
  assert.equal(trace.note, region.trace.note);
});

test('untrusted proposals cannot change roots, pins, capability effects or world history', async () => {
  for (const candidate of [
    { ...proposal, covenant: 'erase' },
    { ...proposal, resources: { increase: 10 } },
    { ...proposal, address: '1:11:11:01:11:01:11:0' },
    { ...proposal, generatorVersion: 1 },
    { ...proposal, composition: 'run-script' },
    { ...proposal, palette: 'ultraviolet' },
    { ...proposal, palette: undefined },
  ]) {
    const preview = await generateArchitectPreview(pin, { provider: mockProvider(candidate) });
    assert.equal(preview.provenance.source, 'deterministic');
    assert.equal(preview.provenance.fallbackReason, 'proposal-rejected');
    assert.equal(preview.proposal.address, pin.address);
    assert.equal(preview.proposal.generatorVersion, pin.generatorVersion);
  }
  await assert.rejects(generateArchitectPreview({ ...pin, address: ORIGIN_ADDRESS }), /frontier grammar/);
  await assert.rejects(generateArchitectPreview({ ...pin, generatorVersion: 99 }), /generator pin/);
});

test('provider rejection and aborted timeout both produce deterministic fallbacks', async () => {
  let signal;
  const timedOut = await generateArchitectPreview(pin, {
    timeoutMs: 5,
    provider: {
      name: 'fixture',
      propose(_, supplied) {
        signal = supplied;
        return new Promise(() => {});
      },
    },
  });
  assert.equal(signal?.aborted, true);
  assert.equal(timedOut.provenance.fallbackReason, 'timeout');
  const errored = await generateArchitectPreview(pin, {
    provider: { name: 'fixture', async propose() { throw new Error('fixture transport failure'); } },
  });
  assert.equal(errored.provenance.fallbackReason, 'provider-error');
  assert.deepEqual(errored.manifest, timedOut.manifest);
});

test('only an authorized exact review of an unchanged preview can yield a publication candidate', async () => {
  for (const provider of [undefined, mockProvider()]) {
    const preview = await generateArchitectPreview(pin, { provider });
    const options = { ...pin, authorized: true, reviewedDigest: preview.digest };
    const fromStore = JSON.parse(JSON.stringify(preview));
    const verified = authorizeArchitectPublication(fromStore, options);
    assert.equal(verified.scope, 'publication-candidate');
    assert.equal(verified.digest, preview.digest);
    assert.equal(fromStore.scope, 'private-preview');
    assert.deepEqual(verified.manifest, preview.manifest);
    assert.throws(() => authorizeArchitectPublication(preview, { ...options, authorized: false }), /authority/);
    assert.throws(() => authorizeArchitectPublication(preview, { ...options, reviewedDigest: 'other' }), /reviewed preview/);
    assert.throws(() => authorizeArchitectPublication(preview, { ...options, generatorVersion: 1 }), /pinned region/);

    fromStore.manifest.region.portals[0].destination = '1:11:11:01:11:01:11:0';
    assert.throws(() => authorizeArchitectPublication(fromStore, options), /revalidation/);
    const falseProvenance = { ...preview, provenance: { ...preview.provenance, seed: 'forged' } };
    assert.throws(() => authorizeArchitectPublication(falseProvenance, options), /provenance/);
  }
});

test('OpenAI transport is opt-in and sends only a bounded structured region request', async () => {
  const env = { OPENAI_API_KEY: 'test-key', INFINITY_ARCHITECT_MODEL: 'example-model' };
  assert.equal(createOpenAIArchitectProvider(env, () => assert.fail('Unexpected networking')), undefined);
  assert.throws(() => createOpenAIArchitectProvider({ INFINITY_ARCHITECT_OPENAI: '1' }), /Configure/);
  let requests = 0;
  const provider = createOpenAIArchitectProvider({ ...env, INFINITY_ARCHITECT_OPENAI: '1' }, async (url, options) => {
    requests += 1;
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.redirect, 'error');
    const request = JSON.parse(options.body);
    assert.equal(request.model, 'example-model');
    assert.equal(request.store, false);
    assert.equal(request.max_output_tokens, 512);
    assert.deepEqual(request.text.format.schema.properties.address.enum, [pin.address]);
    assert.equal(request.text.format.strict, true);
    assert.equal(request.text.format.schema.additionalProperties, false);
    return Response.json({
      status: 'completed',
      model: 'fixture-snapshot',
      output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(proposal) }] }],
    });
  });
  const preview = await generateArchitectPreview(pin, { provider });
  assert.equal(requests, 1);
  assert.equal(preview.provenance.provider, 'openai');
  assert.equal(preview.provenance.modelVersion, 'fixture-snapshot');
  assert.deepEqual(preview.proposal, proposal);
});

test('unsupported OpenAI outputs fall back before publication', async () => {
  for (const response of [
    Response.json({ status: 'incomplete', output: [] }),
    Response.json({ status: 'completed', output: [{ type: 'message', role: 'assistant', content: [{ type: 'refusal' }] }] }),
    new Response('x'.repeat(65_537)),
  ]) {
    const provider = createOpenAIArchitectProvider({
      INFINITY_ARCHITECT_OPENAI: '1', INFINITY_ARCHITECT_MODEL: 'example-model', OPENAI_API_KEY: 'test-key',
    }, async () => response);
    const preview = await generateArchitectPreview(pin, { provider });
    assert.equal(preview.provenance.fallbackReason, 'provider-error');
  }
});
