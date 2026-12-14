import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { runSrpConformance } from "./conformance";

const args = process.argv.slice(2).filter((argument) => argument !== "--");

function stringArg(name: string, fallback = ""): string {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1] ?? fallback;
}

function flag(name: string): boolean {
  return args.includes(`--${name}`);
}

async function main(): Promise<void> {
  const baseUrl = stringArg("base-url", process.env.PORTZERO_SRP_BRIDGE_URL ?? "http://127.0.0.1:8788");
  const secret = stringArg("secret", process.env.PORTZERO_SRP_BRIDGE_SECRET ?? "");
  const keyId = stringArg("key-id", process.env.PORTZERO_SRP_KEY_ID ?? "infinity");
  if (secret.length < 32) throw new Error("PORTZERO_SRP_BRIDGE_SECRET or --secret must be at least 32 characters.");
  const report = await runSrpConformance({
    baseUrl,
    secret,
    keyId,
    inhabitantId: stringArg("inhabitant", "I-001"),
    humanId: stringArg("human", "") || undefined,
    write: flag("write"),
    timeoutMs: Number(stringArg("timeout-ms", "10000")),
  });
  const output = stringArg("out", "");
  if (output) writeFileSync(resolve(output), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
