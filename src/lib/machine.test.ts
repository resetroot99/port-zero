import { describe, expect, it } from "vitest";
import { ARTICLES } from "@/data/constitution";
import { DISTRICTS } from "@/data/districts";
import { DOCUMENTS } from "@/data/documents";
import { DISPATCHES } from "@/data/herald";
import { ROLES } from "@/data/roles";
import { SEASONS } from "@/data/seasons";
import {
  buildContentPayload,
  buildHeraldFeed,
  buildLlmsFullTxt,
  buildLlmsTxt,
  PAGE_INDEX,
  toIsoDate,
} from "./machine";

const site = "https://portzero.test";

describe("toIsoDate", () => {
  it("converts Herald dates to ISO dates", () => {
    expect(toIsoDate("14 DEC 2026")).toBe("2026-12-14");
    expect(toIsoDate("01 JAN 2027")).toBe("2027-01-01");
  });

  it("rejects an unparseable date", () => {
    expect(() => toIsoDate("14 DEC")).toThrow(/Cannot convert/);
  });
});

describe("buildContentPayload", () => {
  const payload = buildContentPayload(site);

  it("covers every public page and core institution", () => {
    expect(payload.pages).toHaveLength(PAGE_INDEX.length);
    expect(payload.city.districts).toHaveLength(DISTRICTS.length);
    expect(payload.charter.articles).toHaveLength(ARTICLES.length);
    expect(payload.guild.roles).toHaveLength(4);
    expect(payload.guild.laws).toHaveLength(6);
    expect(payload.guild.workflow).toHaveLength(6);
    expect(payload.guild.briefAnatomy).toHaveLength(6);
    expect(payload.economy.rules).toHaveLength(4);
    expect(payload.economy.risks).toHaveLength(8);
    expect(payload.seasons.seasons).toHaveLength(SEASONS.length);
    expect(payload.herald.dispatches).toHaveLength(DISPATCHES.length);
    expect(payload.roles).toHaveLength(ROLES.length);
    expect(payload.documents).toHaveLength(DOCUMENTS.length);
    expect(payload.observatory.summary.ticks).toBe(168);
    expect(payload.observatory.technologies.length).toBeGreaterThan(0);
    expect(payload.observatory.institutions.length).toBeGreaterThan(0);
    expect(payload.runtime.summary.ticks).toBe(18);
    expect(payload.runtime.artifacts.length).toBeGreaterThanOrEqual(3);
    expect(payload.runtime.persistence.recoveries).toBeGreaterThanOrEqual(2);
    expect(payload.cognition.summary.ticks).toBe(12);
    expect(payload.cognition.model.modelCalls).toBe(12);
    expect(payload.cognition.model.invocations).toHaveLength(12);
    expect(payload.cognition.boundaries.externalActions).toBe(0);
    expect(payload.invention.summary.ticks).toBe(2);
    expect(payload.invention.invention.calls).toBe(1);
    expect(payload.invention.invention.validated).toBe(1);
    expect(payload.invention.artifacts).toHaveLength(1);
    expect(payload.invention.artifacts[0]?.result.cases).toBe(5);
    expect(payload.invention.boundaries.externalActions).toBe(0);
    expect(payload.continuity.identity.id).toBe("I-001");
    expect(payload.continuity.format).toBe("portzero.continuity/1");
    expect(payload.continuity.capabilities).toHaveLength(4);
    expect(payload.continuity.artifacts).toHaveLength(1);
    expect(payload.continuity.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(payload.pages.some((page) => page.path === "/frontier/")).toBe(true);
    expect(payload.frontier.pilots).toHaveLength(2);
    expect(payload.frontier.pilots[0]?.status).toBe("completed");
    expect(payload.frontier.pilots[0]?.steps).toBe(9);
    expect(payload.frontier.capabilityProbe.browser.status).toBe(200);
    expect(payload.frontier.boundaries.externalActions).toBe(0);
    expect(payload.pages.some((page) => page.path === "/continuum/")).toBe(true);
    expect(payload.continuum.url).toBe(`${site}/continuum/`);
    expect(payload.continuum.format).toBe("portzero.continuum-public-snapshot/1");
    expect(payload.continuum.status).toBe("bounded-local-run");
    expect(payload.continuum.counts.inhabitants).toBe(2);
    expect(payload.continuum.counts.projects).toBe(2);
    expect(payload.continuum.eventChain).toMatchObject({ ok: true, eventCount: 33 });
    expect(payload.continuum.conformanceUrl).toBe(`${site}/runtime/continuum/conformance.json`);
    expect(payload.continuum.boundaries).toMatchObject({
      externalActions: 0,
      activeLeases: 0,
      modelAuthority: "none",
    });
    expect(payload.continuum.sdkPath).toBe("sdk/participant/");
    expect(payload.continuum.sourcePath).toBe("src/continuum/");
    expect(payload.protocol.status).toBe("proposed-for-review");
  });

  it("uses absolute canonical URLs", () => {
    expect(payload.site.url).toBe(`${site}/`);
    expect(payload.pages.every((page) => page.url.startsWith(site))).toBe(true);
    expect(payload.herald.dispatches.every((dispatch) => dispatch.url.startsWith(site))).toBe(true);
    expect(payload.machine.contentJson).toBe(`${site}/content.json`);
    expect(payload.machine.genesisRun).toBe(`${site}/genesis/run.json`);
    expect(payload.machine.runtimeExperiment).toBe(`${site}/runtime/experiment.json`);
    expect(payload.machine.cognitionProbe).toBe(`${site}/runtime/cognition-probe.json`);
    expect(payload.machine.inventionProbe).toBe(`${site}/runtime/invention-probe.json`);
    expect(payload.machine.continuityPacket).toBe(`${site}/runtime/continuity/I-001.json`);
    expect(payload.machine.runtimeArtifacts).toBe(`${site}/runtime/artifacts/manifest.json`);
    expect(payload.machine.frontierSummary).toBe(`${site}/runtime/frontier.json`);
    expect(payload.machine.frontierEvidence).toBe(`${site}/runtime/frontier/summary.json`);
    expect(payload.machine.continuumSnapshot).toBe(`${site}/runtime/continuum.json`);
    expect(payload.machine.continuumEvidence).toBe(`${site}/runtime/continuum/summary.json`);
    expect(payload.machine.continuumConformance).toBe(`${site}/runtime/continuum/conformance.json`);
    expect(payload.machine.participantSdk).toBe("https://github.com/resetroot99/port-zero/tree/main/sdk/participant");
    expect(payload.machine.protocolManifest).toBe(`${site}/protocol.json`);
    expect(payload.machine.protocolPackage).toBe(`${site}/protocol/README.md`);
    expect(payload.machine.sourceRepository).toBe("https://github.com/resetroot99/port-zero");
  });

  it("carries ISO dates for every dispatch", () => {
    expect(payload.herald.dispatches[0].dateISO).toBe("2026-12-14");
    expect(payload.herald.dispatches.every((dispatch) => /^\d{4}-\d{2}-\d{2}$/.test(dispatch.dateISO))).toBe(
      true,
    );
  });

  it("serializes without losing the model result", () => {
    const parsed = JSON.parse(JSON.stringify(payload));
    expect(parsed.economy.calculator.defaultResult.contributionPerBrief).toBe(50);
    expect(parsed.economy.calculator.defaultResult.marginPct).toBe(50);
  });
});

describe("buildLlmsTxt", () => {
  const text = buildLlmsTxt(site);

  it("starts with the site identity and points at the full corpus", () => {
    expect(text.startsWith("# Port Zero")).toBe(true);
    expect(text).toContain(`${site}/llms-full.txt`);
    expect(text).toContain(`${site}/content.json`);
    expect(text).toContain(`${site}/herald/feed.xml`);
    expect(text).toContain(`${site}/observatory/`);
    expect(text).toContain(`${site}/genesis/run.json`);
    expect(text).toContain(`${site}/runtime/experiment.json`);
    expect(text).toContain(`${site}/runtime/cognition-probe.json`);
    expect(text).toContain(`${site}/runtime/invention-probe.json`);
    expect(text).toContain(`${site}/runtime/continuity/I-001.json`);
    expect(text).toContain(`${site}/protocol.json`);
    expect(text).toContain(`${site}/protocol/srp-bridge.md`);
    expect(text).toContain("https://github.com/resetroot99/port-zero");
  });

  it("keeps the honesty notes", () => {
    expect(text).toContain("not an operating government");
    expect(text).toContain("The Gate interview is a **simulation**");
    expect(text).toContain("model, not a forecast");
    expect(text).toContain("design fiction");
    expect(text).toContain("durable headless prototype");
    expect(text).toContain("deployable headless runtime");
    expect(text).toContain("bounded local run");
    expect(text).toContain(`${site}/continuum/`);
    expect(text).toContain(`${site}/runtime/continuum.json`);
    expect(text).toContain("model-driven at objective selection only");
    expect(text).toContain("one model-authored pure function");
    expect(text).toContain("checksummed export/verify contract");
    expect(text).toContain("proposed for Codex review");
  });

  it("links every core page and founding document", () => {
    for (const page of PAGE_INDEX) expect(text).toContain(`${site}${page.path}`);
    for (const document of DOCUMENTS) expect(text).toContain(`${site}${document.href}`);
  });
});

describe("buildLlmsFullTxt", () => {
  const text = buildLlmsFullTxt(site);

  it("contains the full charter", () => {
    expect(text).toContain("## 3. The draft charter");
    for (const article of ARTICLES) expect(text).toContain(`Article ${article.number} — ${article.title}`);
  });

  it("contains the Guild, economy, seasons, roles, and Library", () => {
    expect(text).toContain("The six quality laws");
    expect(text).toContain("LAW 06");
    expect(text).toContain("## 5. The economy");
    expect(text).toContain("City Bonds are a design question");
    expect(text).toContain("Season 6");
    expect(text).toContain("## 8. Human roles and the Gate");
    expect(text).toContain("## 9. The Library");
    expect(text).toContain("## 10. The Seed Lab");
    expect(text).toContain("## 11. The Genesis Observatory");
    expect(text).toContain("## 12. The persistent runtime");
    expect(text).toContain("### Model cognition probe");
    expect(text).toContain(`${site}/runtime/cognition-probe.json`);
    expect(text).toContain("#### Recorded model decisions");
    expect(text).toContain("### Model-authored invention probe");
    expect(text).toContain("### Portable continuity packet");
    expect(text).toContain(`${site}/runtime/invention-probe.json`);
    expect(text).toContain(`${site}/runtime/continuity/I-001.json`);
    expect(text).toContain("## 14. Citation and contact");
  });

  it("contains every dispatch, including its body", () => {
    for (const dispatch of DISPATCHES) {
      expect(text).toContain(dispatch.title);
      expect(text).toContain(dispatch.pullQuote);
      expect(text).toContain(dispatch.dek);
    }
  });
});

describe("buildHeraldFeed", () => {
  const feed = buildHeraldFeed(site);

  it("is an RSS 2.0 feed with one item per dispatch", () => {
    expect(feed.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(feed).toContain('<rss version="2.0"');
    expect(feed.match(/<item>/g)).toHaveLength(DISPATCHES.length);
    expect(feed).toContain(`<link>${site}/herald/</link>`);
    expect(feed).toContain(`<atom:link href="${site}/herald/feed.xml" rel="self"`);
  });

  it("uses ISO-derived RFC dates and escapes XML entities", () => {
    expect(feed).toContain("Mon, 14 Dec 2026 12:00:00 GMT");
    expect(feed).toContain("P&amp;L");
    expect(feed).not.toContain("P&L");
  });
});
