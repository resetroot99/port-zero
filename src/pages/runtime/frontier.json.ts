import type { APIRoute } from "astro";
import frontier from "@/data/frontier.json";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(frontier, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
