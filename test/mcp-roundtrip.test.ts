import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createSiPluginsServer } from "../src/server.js";
import { startFixtureServer } from "./fixtures-server.js";

function firstText(res: Record<string, unknown>): string {
  const content = res.content;
  assert.ok(Array.isArray(content), "expected content array");
  const first = content[0] as { type?: string; text?: string } | undefined;
  assert.equal(first?.type, "text");
  return first?.text ?? "";
}

describe("in-process MCP client round trip", () => {
  it("lists tools under 1,000 tokens and calls every tool successfully", async () => {
    const srv = await startFixtureServer();
    const mcpServer = createSiPluginsServer({ clientOptions: { baseUrl: srv.baseUrl } });
    const mcpClient = new Client({ name: "test-client", version: "0.0.1" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    try {
      await Promise.all([mcpServer.connect(serverTransport), mcpClient.connect(clientTransport)]);

      const listed = await mcpClient.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      assert.deepEqual(names, ["compare_tools", "get_tool", "list_categories", "search_tools"]);

      // Keep tools/list compact (well under 1,000 tokens using chars/4 estimate)
      const listBytes = JSON.stringify(listed.tools).length;
      const estTokens = Math.ceil(listBytes / 4);
      assert.ok(estTokens < 1000, `Expected tools/list < 1000 tokens, got ~${estTokens} (${listBytes} chars)`);

      // 1. list_categories
      const cats = await mcpClient.callTool({ name: "list_categories", arguments: {} });
      assert.equal(cats.isError, undefined);
      assert.match(firstText(cats), /browser-automation/);
      assert.ok(cats.structuredContent);

      // 2. search_tools
      const searched = await mcpClient.callTool({
        name: "search_tools",
        arguments: { query: "browser automation", kind: "mcp" },
      });
      assert.equal(searched.isError, undefined);
      assert.match(firstText(searched), /Actionbook/);
      assert.ok(searched.structuredContent);

      // 3. get_tool
      const detail = await mcpClient.callTool({
        name: "get_tool",
        arguments: { tool: "Context7" },
      });
      assert.equal(detail.isError, undefined);
      assert.match(firstText(detail), /score 81/);
      assert.ok(detail.structuredContent);

      // 4. compare_tools
      const compared = await mcpClient.callTool({
        name: "compare_tools",
        arguments: { tools: ["playwright-mcp", "chrome-devtools-mcp"] },
      });
      assert.equal(compared.isError, undefined);
      assert.match(firstText(compared), /Playwright MCP/);
      assert.match(firstText(compared), /Chrome DevTools MCP/);
      assert.ok(compared.structuredContent);

      // 5. error round trip
      const missing = await mcpClient.callTool({
        name: "get_tool",
        arguments: { tool: "definitely-not-a-real-tool-999" },
      });
      assert.equal(missing.isError, true);
      assert.match(firstText(missing), /No tool matching/);
    } finally {
      await mcpClient.close();
      await mcpServer.close();
      await srv.close();
    }
  });
});
