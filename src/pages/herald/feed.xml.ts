import type { APIRoute } from "astro";
import { buildHeraldFeed } from "@/lib/machine";

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL("https://portzero-qf6zfs77.manus.space");
  return new Response(buildHeraldFeed(origin), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
