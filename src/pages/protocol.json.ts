import type { APIRoute } from "astro";
import { buildProtocolManifest } from "@/runtime/protocol";

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL("https://portzero-qf6zfs77.manus.space");
  return new Response(JSON.stringify(buildProtocolManifest(origin), null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
