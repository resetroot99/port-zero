import type { APIRoute } from "astro";
import { buildLlmsTxt } from "@/lib/machine";

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL("https://portzero-qf6zfs77.manus.space");
  return new Response(buildLlmsTxt(origin), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
