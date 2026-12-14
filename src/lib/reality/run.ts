import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pageGenesisRun, runGenesis } from "./engine";

function numberArg(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const parsed = Number.parseInt(process.argv[index + 1] ?? "", 10);
  if (!Number.isFinite(parsed)) throw new Error(`--${name} requires an integer`);
  return parsed;
}

const seed = numberArg("seed", 0);
const ticks = numberArg("ticks", 168);
const population = numberArg("population", 12);
const populationCap = numberArg("cap", 20);

if (ticks < 1) throw new Error("--ticks must be at least 1");
if (population < 1 || population > populationCap) {
  throw new Error("--population must be between 1 and --cap");
}

const artifact = runGenesis({ seed, ticks, population, populationCap });
const pageRun = pageGenesisRun(artifact);

const root = process.cwd();
const publicDir = resolve(root, "public/genesis");
const dataDir = resolve(root, "src/data");
mkdirSync(publicDir, { recursive: true });
mkdirSync(dataDir, { recursive: true });

const fullPath = resolve(publicDir, "run.json");
const pagePath = resolve(dataDir, "genesis.json");
writeFileSync(fullPath, `${JSON.stringify(artifact, null, 2)}\n`);
writeFileSync(pagePath, `${JSON.stringify(pageRun, null, 2)}\n`);

console.log("Genesis run complete");
console.log(`  seed:          ${seed}`);
console.log(`  ticks:         ${artifact.summary.finalTick}`);
console.log(`  inhabitants:   ${artifact.summary.alive} alive / ${artifact.summary.totalInhabitants} total`);
console.log(`  discoveries:   ${artifact.summary.discoveries}`);
console.log(`  institutions:  ${artifact.summary.institutions}`);
console.log(`  births/deaths: ${artifact.summary.births} / ${artifact.summary.deaths}`);
console.log(`  contact:       ${artifact.summary.contactAttempts} attempted / ${artifact.summary.contactAuthorized} authorized`);
console.log(`  digest:        ${artifact.summary.digest}`);
console.log(`  full record:   ${fullPath}`);
console.log(`  page record:   ${pagePath}`);
