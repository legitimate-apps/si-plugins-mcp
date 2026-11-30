import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { normalizeKind, resolveCategory, resolveTool, searchTools } from "../src/match.js";
import type { ToolsIndex } from "../src/types.js";
import { FIXTURES_DIR } from "./fixtures-server.js";

const index: ToolsIndex = JSON.parse(readFileSync(path.join(FIXTURES_DIR, "tools.json"), "utf8"));

describe("fuzzy tool resolution", () => {
  it("resolves exact slugs and case-insensitive names", () => {
    assert.equal(resolveTool("github-mcp-server", index.tools).match?.slug, "github-mcp-server");
    assert.equal(resolveTool("Context7", index.tools).match?.slug, "context7");
    assert.equal(resolveTool("context 7", index.tools).match?.slug, "context7");
  });

  it("resolves natural fuzzy names like 'github mcp' and 'playwright'", () => {
    assert.equal(resolveTool("github mcp", index.tools).match?.slug, "github-mcp-server");
    assert.equal(resolveTool("Playwright", index.tools).match?.slug, "playwright-mcp");
    assert.equal(resolveTool("chrome devtools", index.tools).match?.slug, "chrome-devtools-mcp");
  });

  it("handles small typos via Levenshtein similarity", () => {
    assert.equal(resolveTool("contxt7", index.tools).match?.slug, "context7");
    assert.equal(resolveTool("playwrite mcp", index.tools).match?.slug, "playwright-mcp");
  });

  it("returns null with close suggestions when nothing matches", () => {
    const res = resolveTool("playwright-totally-unknown-zzz", index.tools);
    assert.equal(res.match, null);
    assert.equal(res.confidence, "none");
    assert.ok(res.suggestions.length > 0);
  });
});

describe("category and kind normalization", () => {
  it("resolves categories by slug, display name, or partial text", () => {
    assert.equal(resolveCategory("databases", index.categories).category?.slug, "databases");
    assert.equal(resolveCategory("Browser automation", index.categories).category?.slug, "browser-automation");
    assert.equal(resolveCategory("web search", index.categories).category?.slug, "web-search");
    assert.equal(resolveCategory("nonexistent-xyz", index.categories).category, null);
  });

  it("normalizes kind aliases leniently", () => {
    assert.equal(normalizeKind("MCP server"), "mcp");
    assert.equal(normalizeKind("Claude Code Plugin"), "plugin");
    assert.equal(normalizeKind("APIs"), "api");
    assert.equal(normalizeKind("unknown-kind"), null);
  });
});

describe("searchTools ranking and filtering", () => {
  it("puts ranked tools first ordered by score descending, then unranked tools", () => {
    const res = searchTools(index, { category: "databases" });
    assert.equal(res.error, undefined);
    const slugs = res.tools.map((t) => t.slug);
    assert.deepEqual(slugs, ["dbhub", "prisma", "neon-mcp"]);
    assert.equal(res.rankedMatched, 2);
    assert.equal(res.totalMatched, 3);
  });

  it("ranks browser automation query by score descending", () => {
    const res = searchTools(index, { query: "browser automation" });
    assert.deepEqual(
      res.tools.map((t) => t.slug),
      ["actionbook", "chrome-devtools-mcp", "playwright-mcp"],
    );
  });

  it("supports ranked_only filter", () => {
    const res = searchTools(index, { category: "databases", rankedOnly: true });
    assert.deepEqual(
      res.tools.map((t) => t.slug),
      ["dbhub", "prisma"],
    );
  });

  it("surfaces exact name match even when the tool is unranked", () => {
    const res = searchTools(index, { query: "Tandem Docs MCP" });
    assert.equal(res.tools[0]?.slug, "tandem-docs-mcp");
  });

  it("returns actionable error with suggestions for unknown category", () => {
    const res = searchTools(index, { category: "quantum-widgets" });
    assert.ok(res.error?.includes("Unknown category"));
    assert.ok((res.categorySuggestions?.length ?? 0) > 0);
  });
});
