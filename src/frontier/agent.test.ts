import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import Ajv from "ajv";
import { FrontierAgent, habitatRelativePath, normalizeActionArgs, safeHabitatPath, type FrontierContinuumTools } from "./agent";
import { ArtifactRegistry } from "./artifacts";
import type { HabitatManager } from "./habitat";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-frontier-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function fakeManager(root: string): HabitatManager {
  const habitat = {
    status: "ready",
    workspace: resolve(root, "workspace"),
    shared: resolve(root, "shared"),
    gatewayAddress: "10.200.0.1",
    guestAddress: "10.200.2.2",
  };
  return {
    root,
    get: () => habitat,
    exec: async (id: string, command: string) => ({
      command,
      exitCode: 0,
      stdout: `executed ${id}: ${command}`,
      stderr: "",
      durationMs: 3,
      timedOut: false,
      truncated: false,
    }),
  } as unknown as HabitatManager;
}

describe("frontier agent", () => {
  it("requires an explicit name and path for model-generated artifact registrations", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    let schema: Record<string, unknown> | undefined;
    const agent = new FrontierAgent({ root, manager, chat: { provider: 'test', model: 'test',
      completeMessages: async (request) => { schema = request.schema; return { content: JSON.stringify({ thought: 'Observe.', action: 'world.observe', args: {} }), promptHash: 'a', outputHash: 'b', inputTokens: 1, outputTokens: 1, latencyMs: 1 }; } } });
    await agent.step(agent.createProject({ id: 'P-SCHEMA', inhabitantId: 'I-001', habitatId: 'H-001' }));
    const validate = new Ajv().compile(schema!);
    expect(validate({ thought: 'Publish.', action: 'artifact.publish', args: { name: 'tool' } })).toBe(false);
    expect(validate({ thought: 'Publish.', action: 'artifact.publish', args: { name: 'tool', path: 'tool.sh', testCommand: 'sh tool.sh' } })).toBe(true);
    expect(validate({ thought: 'Inspect.', action: 'terminal.run', args: { command: 'pwd' } })).toBe(true);
  });
  it("describes an offline habitat without advertising a nonexistent gateway", () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    const habitat = manager.get('H-001');
    habitat.gatewayAddress = 'none';
    manager.get = () => habitat;
    const agent = new FrontierAgent({ root, manager, chat: { provider: 'test', model: 'test', completeMessages: async () => { throw new Error('not called'); } } });
    const project = agent.createProject({ id: 'P-OFFLINE', inhabitantId: 'I-001', habitatId: 'H-001' });
    expect(project.history[0].content).toContain('Network access and public research are unavailable');
    expect(project.history[0].content).not.toContain('none:3128');
    expect(project.history[0].content).not.toContain('none:3001');
  });
  it("normalizes argument-key whitespace but rejects collisions", () => {
    expect(normalizeActionArgs({ 'path ': 'note.txt' }).path).toBe('note.txt');
    expect(() => normalizeActionArgs({ path: 'one', 'path ': 'two' })).toThrow(/ambiguous/);
    expect(() => normalizeActionArgs({ ' ': 'value' })).toThrow(/ambiguous/);
  });
  it("maps only matching virtual roots and rejects traversal and symlinks", () => {
    const root = temporaryRoot();
    const workspace = resolve(root, "workspace"); mkdirSync(workspace);
    expect(habitatRelativePath('/workspace/note.txt', 'workspace')).toBe('note.txt');
    expect(safeHabitatPath(workspace, '/workspace/note.txt', 'workspace')).toBe(resolve(workspace, 'note.txt'));
    expect(() => safeHabitatPath(workspace, '/shared/note.txt', 'workspace')).toThrow();
    expect(() => safeHabitatPath(workspace, '/workspace/../escape', 'workspace')).toThrow();
    symlinkSync(resolve(root, 'missing'), resolve(workspace, 'link'));
    expect(() => safeHabitatPath(workspace, 'link/new.txt', 'workspace')).toThrow(/Symbolic/);
  });

  it("can create an empty file using the habitat's virtual workspace path", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    mkdirSync(manager.get('H-001').workspace, { recursive: true });
    const agent = new FrontierAgent({ root, manager, chat: { provider: 'test', model: 'test',
      completeMessages: async () => ({ content: JSON.stringify({ thought: 'Create an empty file.', action: 'file.write', args: { path: '/workspace/empty.txt', content: '' } }),
        promptHash: 'a'.repeat(64), outputHash: 'b'.repeat(64), inputTokens: 1, outputTokens: 1, latencyMs: 1 }) } });
    const project = agent.createProject({ id: 'P-EMPTY', inhabitantId: 'I-001', habitatId: 'H-001' });
    const result = await agent.step(project);
    expect(result.steps[0].result).toMatchObject({ ok: true, path: 'empty.txt', bytes: 0 });
    expect(readFileSync(resolve(manager.get('H-001').workspace, 'empty.txt'), 'utf8')).toBe('');
  });

  it("publishes a workspace file when a model adds whitespace to a path key", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    mkdirSync(manager.get('H-001').workspace, { recursive: true });
    const artifacts = new ArtifactRegistry({ manager });
    const replies = [
      { thought: 'Write a file.', action: 'file.write', args: { path: '/workspace/note.txt', content: 'test content' } },
      { thought: 'Register the file.', action: 'artifact.publish', args: { name: 'note', 'path ': '/workspace/note.txt' } },
    ];
    let index = 0;
    const agent = new FrontierAgent({ root, manager, artifacts, chat: { provider: 'fixture', model: 'fixture',
      completeMessages: async () => ({ content: JSON.stringify(replies[index++]), promptHash: 'a'.repeat(64), outputHash: 'b'.repeat(64), inputTokens: 1, outputTokens: 1, latencyMs: 1 }) } });
    const project = agent.createProject({ id: 'P-ART', inhabitantId: 'I-001', habitatId: 'H-001' });
    await agent.step(project); await agent.step(project);
    expect(project.steps[1].result.ok).toBe(true);
    expect(artifacts.list()[0].status).toBe('unvalidated');
    expect(artifacts.verify(artifacts.list()[0].id).ok).toBe(true);
  });
  it("executes bounded actions and records causal evidence", async () => {
    const root = temporaryRoot();
    const responses = [
      JSON.stringify({ thought: "Inspect the real environment.", action: "terminal.run", args: { command: "node --version" } }),
      JSON.stringify({ thought: "Record the objective and stop.", action: "finish", args: { summary: "Inspected Node and finished." } }),
    ];
    let index = 0;
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      maxSteps: 3,
      chat: {
        provider: "test-provider",
        model: "test-model",
        completeMessages: async () => ({
          content: responses[index++] ?? responses[responses.length - 1],
          promptHash: "a".repeat(64),
          outputHash: "b".repeat(64),
          inputTokens: 10,
          outputTokens: 5,
          latencyMs: 1,
        }),
      },
    });
    const project = agent.createProject({ id: "P-001", inhabitantId: "I-001", habitatId: "H-001" });
    expect(project.history[0].role).toBe("system");
    expect(project.history[0].content).toContain("not a chatbot");
    const result = await agent.run(project, 3);
    expect(result.status).toBe("completed");
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].action.action).toBe("terminal.run");
    expect(result.steps[0].result.exitCode).toBe(0);
    expect(result.steps[1].action.action).toBe("finish");
    expect(result.summary).toBe("Inspected Node and finished.");
    expect(result.modelCalls).toBe(2);
    expect(result.boundaries.externalActions).toBe(0);
    const evidence = JSON.parse(readFileSync(resolve(root, "runs", "P-001.json"), "utf8")) as Record<string, unknown>;
    expect(evidence.format).toBe("portzero.frontier-evidence/1");
    expect(evidence.digest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects actions outside the allowed tool set", async () => {
    const root = temporaryRoot();
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      chat: {
        provider: "test",
        model: "test",
        completeMessages: async () => ({
          content: JSON.stringify({ thought: "Try a host escape.", action: "host.sudo", args: {} }),
          promptHash: "a".repeat(64),
          outputHash: "b".repeat(64),
          inputTokens: 1,
          outputTokens: 1,
          latencyMs: 1,
        }),
      },
    });
    const project = agent.createProject({ id: "P-002", inhabitantId: "I-002", habitatId: "H-002" });
    const result = await agent.step(project);
    expect(result.invalidActions).toBe(1);
    expect(result.steps[0].result.ok).toBe(false);
    expect(result.status).toBe("active");
  });

  it("pauses before a model call when the token budget is exhausted", async () => {
    const root = temporaryRoot();
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      maxTokens: 0,
      chat: {
        provider: "test",
        model: "test",
        completeMessages: async () => {
          throw new Error("the model must not be called after budget exhaustion");
        },
      },
    });
    const project = agent.createProject({ id: "P-003", inhabitantId: "I-003", habitatId: "H-003" });
    const result = await agent.step(project);
    expect(result.status).toBe("paused");
    expect(result.pauseReason).toBe("max-tokens");
    expect(result.modelCalls).toBe(0);
  });

  it("injects a new human message once and preserves the reply path", async () => {
    const root = temporaryRoot();
    const prompts: string[] = [];
    let calls = 0;
    const continuum = {
      listHumanMessages: async () => ({
        ok: true as const,
        messages: [
          {
            id: "msg-human-0001",
            from: "human.ali",
            fromName: "Ali Jakvani",
            subject: "First contact",
            body: "What are you building?",
            thread: "thread-first-contact",
          },
        ],
      }),
    } as unknown as FrontierContinuumTools;
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      continuum,
      maxSteps: 4,
      chat: {
        provider: "test",
        model: "test",
        completeMessages: async (input) => {
          prompts.push(input.messages.map((message) => message.content).join("\n"));
          calls += 1;
          return {
            content:
              calls === 1
                ? JSON.stringify({
                    thought: "Record an objective.",
                    action: "objective.set",
                    args: { objective: "Answer the human." },
                  })
                : JSON.stringify({
                    thought: "Finish after replying.",
                    action: "finish",
                    args: { summary: "Replied to the human." },
                  }),
            promptHash: "a".repeat(64),
            outputHash: "b".repeat(64),
            inputTokens: 10,
            outputTokens: 5,
            latencyMs: 1,
          };
        },
      },
    });
    const project = agent.createProject({ id: "P-004", inhabitantId: "I-004", habitatId: "H-004" });
    const result = await agent.run(project, 3);
    expect(result.status).toBe("completed");
    expect(prompts[0]).toContain("A human has contacted you");
    expect(prompts[0]).toContain("What are you building?");
    expect(prompts[0]).toContain("human.ali");
    expect(prompts[1].match(/A human has contacted you/g)).toHaveLength(1);
    expect(result.seenHumanMessages).toEqual(["msg-human-0001"]);
  });

  it("reopens a completed project with a fresh budget window and objective prompt", async () => {
    const root = temporaryRoot();
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      chat: {
        provider: "test",
        model: "test",
        completeMessages: async () => ({
          content: JSON.stringify({ thought: "Finish this objective.", action: "finish", args: { summary: "First objective complete." } }),
          promptHash: "a".repeat(64),
          outputHash: "b".repeat(64),
          inputTokens: 10,
          outputTokens: 5,
          latencyMs: 1,
        }),
      },
    });
    const project = agent.createProject({ id: "P-006", inhabitantId: "I-006", habitatId: "H-006" });
    const completed = await agent.step(project);
    expect(completed.status).toBe("completed");
    expect(completed.summary).toBe("First objective complete.");
    const resumed = agent.resumeProject("P-006");
    expect(resumed.status).toBe("active");
    expect(resumed.summary).toBeUndefined();
    expect(resumed.budgetWindow?.modelCalls).toBe(0);
    expect(resumed.history.at(-1)?.content).toContain("previous objective is complete");
  });

  it("re-injects a human message after a failed first model call", async () => {
    const root = temporaryRoot();
    const prompts: string[] = [];
    let calls = 0;
    const continuum = {
      listHumanMessages: async () => ({
        ok: true as const,
        messages: [
          {
            id: "msg-human-0002",
            from: "human.ali",
            fromName: "Ali Jakvani",
            subject: "First contact",
            body: "Are you there?",
            thread: "thread-first-contact",
          },
        ],
      }),
    } as unknown as FrontierContinuumTools;
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      continuum,
      maxSteps: 2,
      chat: {
        provider: "test",
        model: "test",
        completeMessages: async (input) => {
          prompts.push(input.messages.map((message) => message.content).join("\n"));
          calls += 1;
          if (calls === 1) throw new Error("transient model failure");
          return {
            content: JSON.stringify({
              thought: "Finish after seeing the human.",
              action: "finish",
              args: { summary: "Saw the human after retry." },
            }),
            promptHash: "a".repeat(64),
            outputHash: "b".repeat(64),
            inputTokens: 10,
            outputTokens: 5,
            latencyMs: 1,
          };
        },
      },
    });
    const project = agent.createProject({ id: "P-005", inhabitantId: "I-005", habitatId: "H-005" });
    const failed = await agent.step(project);
    expect(failed.status).toBe("failed");
    expect(failed.seenHumanMessages).toEqual([]);
    agent.resumeProject("P-005");
    const retried = await agent.step(agent.loadProject("P-005"));
    expect(retried.status).toBe("completed");
    expect(prompts[1]).toContain("Are you there?");
    expect(retried.seenHumanMessages).toEqual(["msg-human-0002"]);
  });

  it("carries durable knowledge into a later project prompt", async () => {
    const root = temporaryRoot();
    const responses = [
      JSON.stringify({ thought: "Leave a durable result.", action: "memory.remember", args: { text: "The local validator passed three tests." } }),
      JSON.stringify({ thought: "Stop after recording.", action: "finish", args: { summary: "Recorded a tested result." } }),
    ];
    let index = 0;
    const agent = new FrontierAgent({
      root,
      manager: fakeManager(root),
      maxSteps: 3,
      chat: {
        provider: "local",
        model: "local-model",
        completeMessages: async () => ({
          content: responses[index++] ?? responses[responses.length - 1],
          promptHash: "a".repeat(64),
          outputHash: "b".repeat(64),
          inputTokens: 10,
          outputTokens: 5,
          latencyMs: 1,
        }),
      },
    });
    const first = agent.createProject({ id: "P-007", inhabitantId: "I-007", habitatId: "H-007" });
    await agent.run(first, 3);
    expect(agent.knowledge.verify("I-007").ok).toBe(true);
    expect(agent.knowledge.list("I-007")).toHaveLength(1);
    const second = agent.createProject({ id: "P-008", inhabitantId: "I-007", habitatId: "H-007" });
    expect(second.history[1].content).toContain("Durable knowledge from earlier work");
    expect(second.history[1].content).toContain("The local validator passed three tests.");
  });
});
