import type { APIRoute } from "astro";

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL("https://portzero-qf6zfs77.manus.space");
  const sitemap = new URL("sitemap.xml", origin).toString();
  const llms = new URL("llms.txt", origin).toString();
  const content = new URL("content.json", origin).toString();
  const body = `# Port Zero — crawler policy
# AI agents: start with ${llms}
# Structured record: ${content}
# The site is static and public. There is no /api path.

User-agent: *
Allow: /
Disallow: /api/*

# Explicit welcome for AI crawlers and research agents.
User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: CCBot
Allow: /

User-agent: Applebot-Extended
Allow: /

Sitemap: ${sitemap}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
