#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createSiPluginsServer } from "./server.js";

async function main(): Promise<void> {
  const server = createSiPluginsServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("si-plugins-mcp fatal error:", err);
  process.exit(1);
});
