import { resolve } from "node:path";
import { SrpBridge } from "./server";

const args = process.argv.slice(2).filter((argument) => argument !== "--");

function stringArg(name: string, fallback = ""): string {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args[index + 1] ?? fallback;
}

function numberArg(name: string, fallback: number, minimum: number, maximum: number): number {
  const index = args.indexOf(`--${name}`);
  const parsed = index === -1 ? fallback : Number.parseInt(args[index + 1] ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`--${name} must be an integer between ${minimum} and ${maximum}.`);
  }
  return parsed;
}

function required(value: string, name: string, minimum = 1): string {
  if (value.trim().length < minimum) {
    throw new Error(`${name} is required${minimum > 1 ? ` and must be at least ${minimum} characters` : ""}.`);
  }
  return value.trim();
}

async function main(): Promise<void> {
  const command = args[0] ?? "serve";
  if (command !== "serve") throw new Error("Usage: pnpm bridge serve [options]");
  const secret = required(process.env.PORTZERO_SRP_BRIDGE_SECRET ?? stringArg("secret", ""), "PORTZERO_SRP_BRIDGE_SECRET", 32);
  const upstreamToken = required(
    process.env.PORTZERO_SRP_TOKEN ?? stringArg("upstream-token", ""),
    "PORTZERO_SRP_TOKEN",
    16,
  );
  const keyId = stringArg("key-id", process.env.PORTZERO_SRP_KEY_ID ?? "infinity");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(keyId)) {
    throw new Error("PORTZERO_SRP_KEY_ID must be a stable 1-64 character identifier.");
  }
  const bridge = new SrpBridge({
    host: stringArg("host", process.env.PORTZERO_BRIDGE_HOST ?? "127.0.0.1"),
    port: numberArg("port", Number(process.env.PORTZERO_BRIDGE_PORT ?? "8788"), 0, 65_535),
    upstreamUrl: stringArg("upstream-url", process.env.PORTZERO_CONTROL_URL ?? "http://127.0.0.1:8787"),
    upstreamToken,
    secret,
    keyId,
    statePath: resolve(stringArg("state", process.env.PORTZERO_BRIDGE_STATE ?? ".portzero-bridge/state.json")),
    bodyLimitBytes: numberArg("body-limit", 64 * 1024, 1_024, 1_048_576),
    clockSkewSeconds: numberArg("clock-skew", 300, 30, 900),
    requestTimeoutMs: numberArg("request-timeout", 10_000, 1_000, 60_000),
    rateLimitPerMinute: numberArg("rate-limit", 600, 1, 10_000),
  });
  const address = await bridge.start();
  console.log(`Port Zero SRP bridge active on ${address.host}:${address.port}`);
  console.log(`  upstream: ${bridge.client.baseUrl}`);
  console.log(`  key id: ${bridge.config.keyId}`);
  console.log("  authentication: HMAC-SHA256, per-request nonce, signed body digest");
  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    await bridge.stop();
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  await new Promise<void>((resolvePromise) => {
    const timer = setInterval(() => {
      if (stopping) {
        clearInterval(timer);
        resolvePromise();
      }
    }, 500);
    timer.unref?.();
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
