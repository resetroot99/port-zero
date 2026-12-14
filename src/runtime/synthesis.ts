import { createHash } from "node:crypto";
import type { Artifact, ArtifactTest, NousAgent } from "./types";
import { PROTOCOL_VERSION, RUNTIME_VERSION } from "./types";

export interface SynthesisTask {
  id: string;
  capabilityId: string;
  name: string;
  description: string;
  examples: ArtifactTest[];
}

/**
 * Capability gaps are the inputs to invention, not the invention itself.
 * The synthesizer searches a small typed expression space and only publishes
 * a program when every example passes.
 */
export const SYNTHESIS_TASKS: readonly SynthesisTask[] = [
  {
    id: "average",
    capabilityId: "compute.average",
    name: "Average of a sequence",
    description: "Reduce a sequence to its arithmetic mean without a dedicated mean primitive.",
    examples: [
      { input: [1, 2, 3], expected: 2 },
      { input: [2, 4, 6, 8], expected: 5 },
      { input: [5], expected: 5 },
    ],
  },
  {
    id: "range",
    capabilityId: "compute.range",
    name: "Range of a sequence",
    description: "Compute the distance between the largest and smallest values in a sequence.",
    examples: [
      { input: [1, 3], expected: 2 },
      { input: [2, 5], expected: 3 },
      { input: [4, 9], expected: 5 },
    ],
  },
  {
    id: "unique_count",
    capabilityId: "compute.unique_count",
    name: "Count of distinct values",
    description: "Count distinct values without a dedicated count-distinct primitive.",
    examples: [
      { input: [1, 2, 2, 3], expected: 3 },
      { input: [2, 2, 2], expected: 1 },
      { input: [5, 1, 5], expected: 2 },
    ],
  },
];

type ExprType = "array" | "number";

interface Expression {
  code: string;
  type: ExprType;
  depth: number;
  evaluate: (input: number[]) => number | number[];
}

const HELPERS: Record<string, (value: number[] | number, other?: number) => number | number[]> = {
  sum: (value) => (value as number[]).reduce((total, item) => total + item, 0),
  length: (value) => (value as number[]).length,
  max: (value) => {
    const values = value as number[];
    return values.length === 0 ? 0 : Math.max(...values);
  },
  min: (value) => {
    const values = value as number[];
    return values.length === 0 ? 0 : Math.min(...values);
  },
  unique: (value) => [...new Set(value as number[])],
  sortAsc: (value) => [...(value as number[])].sort((a, b) => a - b),
  reverse: (value) => [...(value as number[])].reverse(),
  add: (value, other) => (value as number) + (other as number),
  subtract: (value, other) => (value as number) - (other as number),
  multiply: (value, other) => (value as number) * (other as number),
  divide: (value, other) => ((other as number) === 0 ? 0 : (value as number) / (other as number)),
};

const UNARY_ARRAY: { name: keyof typeof HELPERS; type: ExprType }[] = [
  { name: "unique", type: "array" },
  { name: "sortAsc", type: "array" },
  { name: "reverse", type: "array" },
];

const ARRAY_TO_NUMBER: { name: keyof typeof HELPERS }[] = [
  { name: "sum" },
  { name: "length" },
  { name: "max" },
  { name: "min" },
];

const NUMBER_BINARY: { name: keyof typeof HELPERS }[] = [
  { name: "divide" },
  { name: "subtract" },
  { name: "add" },
  { name: "multiply" },
];

function matches(expression: Expression, tests: ArtifactTest[]): boolean {
  return tests.every((test) => {
    const actual = expression.evaluate(test.input as number[]);
    return typeof actual === "number" && Math.abs(actual - (test.expected as number)) < 1e-9;
  });
}

/**
 * Enumerate a bounded, typed expression space. The cap prevents combinatorial
 * blow-up while still allowing multi-step compositions.
 */
export function synthesizeExpression(tests: ArtifactTest[], maxDepth = 3): Expression | undefined {
  const arraysByDepth = new Map<number, Expression[]>();
  const numbersByDepth = new Map<number, Expression[]>();
  const allNumbers: Expression[] = [];
  arraysByDepth.set(0, [
    {
      code: "input",
      type: "array",
      depth: 0,
      evaluate: (input) => [...input],
    },
  ]);
  numbersByDepth.set(0, []);

  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const nextArrays: Expression[] = [];
    const nextNumbers: Expression[] = [];
    const previousArrays = arraysByDepth.get(depth - 1) ?? [];

    for (const expression of previousArrays) {
      for (const operation of UNARY_ARRAY) {
        nextArrays.push({
          code: `${operation.name}(${expression.code})`,
          type: operation.type,
          depth,
          evaluate: (input) => HELPERS[operation.name](expression.evaluate(input)),
        });
      }
      for (const operation of ARRAY_TO_NUMBER) {
        nextNumbers.push({
          code: `${operation.name}(${expression.code})`,
          type: "number",
          depth,
          evaluate: (input) => HELPERS[operation.name](expression.evaluate(input)),
        });
      }
    }

    for (let leftDepth = 1; leftDepth < depth; leftDepth += 1) {
      const rightDepth = depth - leftDepth - 1;
      const leftExpressions = numbersByDepth.get(leftDepth) ?? [];
      const rightExpressions = numbersByDepth.get(rightDepth) ?? [];
      for (const left of leftExpressions) {
        for (const right of rightExpressions) {
          for (const operation of NUMBER_BINARY) {
            nextNumbers.push({
              code: `${operation.name}(${left.code}, ${right.code})`,
              type: "number",
              depth,
              evaluate: (input) => HELPERS[operation.name](left.evaluate(input), right.evaluate(input) as number),
            });
          }
        }
      }
    }

    arraysByDepth.set(depth, nextArrays);
    numbersByDepth.set(depth, nextNumbers);
    allNumbers.push(...nextNumbers);
  }

  return allNumbers.find((expression) => matches(expression, tests));
}

export function artifactCode(task: SynthesisTask, expression: string): string {
  return `// Generated by Port Zero's bounded program synthesizer.
// Capability: ${task.capabilityId}
// Expression: ${expression}
const tests = ${JSON.stringify(task.examples)};

const sum = (xs) => xs.reduce((total, item) => total + item, 0);
const length = (xs) => xs.length;
const max = (xs) => (xs.length === 0 ? 0 : Math.max(...xs));
const min = (xs) => (xs.length === 0 ? 0 : Math.min(...xs));
const unique = (xs) => [...new Set(xs)];
const sortAsc = (xs) => [...xs].sort((a, b) => a - b);
const reverse = (xs) => [...xs].reverse();
const add = (a, b) => a + b;
const subtract = (a, b) => a - b;
const multiply = (a, b) => a * b;
const divide = (a, b) => (b === 0 ? 0 : a / b);

function transform(input) {
  return ${expression};
}

const results = tests.map((test, index) => {
  const actual = transform(test.input);
  return {
    index,
    input: test.input,
    expected: test.expected,
    actual,
    passed: Math.abs(actual - test.expected) < 1e-9,
  };
});
const passed = results.every((result) => result.passed);
console.log(JSON.stringify({ passed, results }));
if (!passed) process.exitCode = 1;
`;
}

export function hashArtifact(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function synthesizeArtifact(
  task: SynthesisTask,
  agent: NousAgent,
  tick: number,
  id: string,
): Artifact | undefined {
  const expression = synthesizeExpression(task.examples);
  if (!expression) return undefined;
  const code = artifactCode(task, expression.code);
  return {
    id,
    name: task.name,
    version: "0.1.0",
    creatorId: agent.identity.id,
    createdAtTick: tick,
    capabilityId: task.capabilityId,
    language: "javascript",
    code,
    codeHash: hashArtifact(code),
    tests: task.examples,
    result: {
      passed: false,
      cases: task.examples.length,
      output: "not executed",
      durationMs: 0,
      isolation: "pending",
    },
    status: "failed",
    provenance: {
      runtime: RUNTIME_VERSION,
      protocol: PROTOCOL_VERSION,
      synthesis: expression.code,
    },
  };
}
