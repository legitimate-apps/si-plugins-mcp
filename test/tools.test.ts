import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SiPluginsClient } from "../src/client.js";
import { runCompareTools, runGetTool, runListCategories, runSearchTools } from "../src/tools.js";
import { VERSION } from "../src/types.js";
import { startFixtureServer } from "./fixtures-server.js";

describe("tool handlers against recorded fixtures", () => {
  it("search_tools returns compact ranked text + structuredContent with URLs", async () => {
    const srv = await startFixtureServer();
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl });
      const res = await runSearchTools(client, { query: "postgres" });
      assert.equal(res.isError, undefined);
      assert.match(res.text, /DBHub \(dbhub\).*score 61/);
      assert.match(res.text, /https:\/\/superintelligence-plugins\.com\/tools\/dbhub\//);
      assert.match(res.text, /Neon MCP \(neon-mcp\).*unranked \(not enough independent users yet/);

      const tools = res.structuredContent?.tools as Array<{ slug: string; ranked: boolean; score: number | null }>;
      assert.equal(tools[0]?.slug, "dbhub");
      assert.equal(tools[0]?.ranked, true);
      assert.equal(tools[0]?.score, 61);
      const neon = tools.find((t) => t.slug === "neon-mcp");
      assert.equal(neon?.ranked, false);
      assert.equal(neon?.score, null);
    } finally {
      await srv.close();
    }
  });

  it("get_tool resolves fuzzy names, shows token verdicts, quotes with source links, and respects compact vs full", async () => {
    const srv = await startFixtureServer();
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl });
      const compact = await runGetTool(client, { tool: "github mcp" });
      assert.equal(compact.isError, undefined);
      assert.match(compact.text, /GitHub MCP Server \(github-mcp-server\)/);
      assert.match(compact.text, /Token use: 5 positive \/ 51 negative \(56 users\)/);
      assert.match(compact.text, /https:\/\/superintelligence-plugins\.com\/tools\/github-mcp-server\//);
      assert.match(compact.text, /https:\/\/www\.reddit\.com\//);
      assert.doesNotMatch(compact.text, /^Aspects:/m);

      const compactEvidence = compact.structuredContent?.evidence as {
        positive: unknown[];
        negative: unknown[];
      };
      assert.ok(compactEvidence.positive.length <= 2);
      assert.ok(compactEvidence.negative.length <= 2);

      const full = await runGetTool(client, { tool: "github mcp", detail: "full" });
      assert.equal(full.isError, undefined);
      assert.match(full.text, /^Aspects:/m);
      assert.match(full.text, /^Sources \(365d window\):/m);
      const fullEvidence = full.structuredContent?.evidence as {
        positive: unknown[];
        negative: unknown[];
      };
      assert.ok(fullEvidence.positive.length > 2);
    } finally {
      await srv.close();
    }
  });

  it("handles unranked tools honestly (never invents a score or approval)", async () => {
    const srv = await startFixtureServer();
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl });
      const zero = await runGetTool(client, { tool: "tandem-docs-mcp" });
      assert.equal(zero.isError, undefined);
      assert.match(zero.text, /unranked \(not enough independent users yet\)/);
      assert.doesNotMatch(zero.text, /score \d+/);
      assert.equal(zero.structuredContent?.ranked, false);
      assert.equal(zero.structuredContent?.score, null);
      assert.equal(zero.structuredContent?.approval, null);

      const oneUser = await runGetTool(client, { tool: "ae-mcp" });
      assert.equal(oneUser.isError, undefined);
      assert.match(oneUser.text, /unranked \(not enough independent users yet; 1 user\)/);
      assert.equal(oneUser.structuredContent?.ranked, false);
      assert.equal(oneUser.structuredContent?.score, null);
    } finally {
      await srv.close();
    }
  });

  it("falls back gracefully to index summary when per-tool detail JSON returns 404", async () => {
    const srv = await startFixtureServer({ missingDetails: ["context7"] });
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl });
      const res = await runGetTool(client, { tool: "Context7" });
      assert.equal(res.isError, undefined);
      assert.match(res.text, /Context7 \(context7\)/);
      assert.match(res.text, /score 81 \(Loved\)/);
      assert.match(res.text, /HTTP 404/);
      assert.equal(res.structuredContent?.detail_available, false);
    } finally {
      await srv.close();
    }
  });

  it("compare_tools compares 2-4 tools including unranked ones and validates bounds", async () => {
    const srv = await startFixtureServer();
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl });
      const res = await runCompareTools(client, {
        tools: ["Playwright", "chrome devtools", "neon-mcp"],
      });
      assert.equal(res.isError, undefined);
      assert.match(res.text, /Playwright MCP \(`playwright-mcp`\)/);
      assert.match(res.text, /Chrome DevTools MCP \(`chrome-devtools-mcp`\)/);
      assert.match(res.text, /Neon MCP \(`neon-mcp`\) \| unranked \(not enough users\)/);

      const tooFew = await runCompareTools(client, { tools: ["context7"] });
      assert.equal(tooFew.isError, true);
      assert.match(tooFew.text, /2 to 4/);

      const tooMany = await runCompareTools(client, {
        tools: ["context7", "dbhub", "prisma", "tavily", "actionbook"],
      });
      assert.equal(tooMany.isError, true);

      const unknown = await runCompareTools(client, {
        tools: ["context7", "nonexistent-tool-xyz"],
      });
      assert.equal(unknown.isError, true);
      assert.match(unknown.text, /Could not resolve/);
    } finally {
      await srv.close();
    }
  });

  it("list_categories reports categories with ranked/total counts and URLs", async () => {
    const srv = await startFixtureServer();
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl });
      const res = await runListCategories(client);
      assert.equal(res.isError, undefined);
      assert.match(res.text, /databases \(Databases and data\): 2 ranked \/ 3 total/);
      assert.match(res.text, /https:\/\/superintelligence-plugins\.com\/category\/databases\//);
    } finally {
      await srv.close();
    }
  });

  it("reads SI_PLUGINS_BASE_URL from environment when baseUrl option is omitted", async () => {
    const srv = await startFixtureServer();
    const prev = process.env.SI_PLUGINS_BASE_URL;
    process.env.SI_PLUGINS_BASE_URL = `${srv.baseUrl}/`;
    try {
      const client = new SiPluginsClient();
      assert.equal(client.baseUrl, srv.baseUrl);
      const idx = await client.getIndex();
      assert.equal(idx.tools.length, 12);
    } finally {
      if (prev === undefined) delete process.env.SI_PLUGINS_BASE_URL;
      else process.env.SI_PLUGINS_BASE_URL = prev;
      await srv.close();
    }
  });
});

describe("client caching, headers, and error/timeout handling", () => {
  it("sends User-Agent header and caches tools.json within TTL", async () => {
    const srv = await startFixtureServer();
    try {
      let fakeNow = 1_000_000;
      const client = new SiPluginsClient({
        baseUrl: srv.baseUrl,
        ttlMs: 60_000,
        now: () => fakeNow,
      });

      await client.getIndex();
      await client.getIndex();
      assert.equal(srv.requests.length, 1);
      assert.equal(srv.requests[0]?.userAgent, `si-plugins-mcp/${VERSION}`);

      // Advance past TTL -> refetches
      fakeNow += 61_000;
      await client.getIndex();
      assert.equal(srv.requests.length, 2);
    } finally {
      await srv.close();
    }
  });

  it("returns actionable error on timeout", async () => {
    const srv = await startFixtureServer({ delayMs: 250 });
    try {
      const client = new SiPluginsClient({ baseUrl: srv.baseUrl, timeoutMs: 40 });
      const res = await runSearchTools(client, { query: "postgres" });
      assert.equal(res.isError, true);
      assert.match(res.text, /timed out/i);
      assert.match(res.text, /retrying/i);
    } finally {
      await srv.close();
    }
  });

  it("returns actionable error on HTTP 500 and invalid JSON", async () => {
    const srv500 = await startFixtureServer({ forceStatus: { "/data/tools.json": 503 } });
    try {
      const client = new SiPluginsClient({ baseUrl: srv500.baseUrl });
      const res = await runListCategories(client);
      assert.equal(res.isError, true);
      assert.match(res.text, /HTTP 503/);
      assert.match(res.text, /retrying/i);
    } finally {
      await srv500.close();
    }

    const srvBadJson = await startFixtureServer({ forceBody: { "/data/tools.json": "{not json" } });
    try {
      const client = new SiPluginsClient({ baseUrl: srvBadJson.baseUrl });
      const res = await runListCategories(client);
      assert.equal(res.isError, true);
      assert.match(res.text, /Invalid JSON/);
    } finally {
      await srvBadJson.close();
    }
  });
});
