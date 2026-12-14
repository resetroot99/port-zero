import type { APIRoute } from "astro";
import { DISPATCHES } from "@/data/herald";

const STATIC_ROUTES = [
  "/",
  "/city/",
  "/constitution/",
  "/guild/",
  "/economy/",
  "/seasons/",
  "/observatory/",
  "/frontier/",
  "/continuum/",
  "/herald/",
  "/gate/",
  "/library/",
  "/seed-lab/index.html",
];

export const GET: APIRoute = ({ site }) => {
  if (!site) {
    return new Response("Not found", { status: 404 });
  }

  const lastmod = new Date().toISOString().slice(0, 10);
  const routes = [...STATIC_ROUTES, ...DISPATCHES.map((dispatch) => `/herald/${dispatch.slug}/`)];
  const urls = routes
    .map(
      (route) =>
        `  <url>\n    <loc>${new URL(route, site).toString()}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
    )
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
      },
    },
  );
};
