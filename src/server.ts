import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { SiPluginsClient, type SiPluginsClientOptions } from "./client.js";
import {
  runCompareTools,
  runGetTool,
  runListCategories,
  runSearchTools,
  type ToolRunResult,
} from "./tools.js";
import { VERSION } from "./types.js";

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

function toMcpResult(res: ToolRunResult) {
  return {
    content: [{ type: "text" as const, text: res.text }],
    ...(res.structuredContent && !res.isError ? { structuredContent: res.structuredContent } : {}),
    ...(res.isError ? { isError: true } : {}),
  };
}

export interface CreateServerOptions {
  client?: SiPluginsClient;
  clientOptions?: SiPluginsClientOptions;
}

export function createSiPluginsServer(options: CreateServerOptions = {}): McpServer {
  const client = options.client ?? new SiPluginsClient(options.clientOptions);

  const server = new McpServer({
    name: "si-plugins-mcp",
    version: VERSION,
  });

  server.registerTool(
    "search_tools",
    {
      title: "Search SI Plugins tools",
      description:
        'Search and rank MCP servers, Claude Code plugins/skills, and agent APIs by first-hand developer verdicts. Ranked tools appear first; unranked tools are labeled. Example: search_tools({ query: "postgres", kind: "mcp" }).',
      inputSchema: {
        query: z
          .string()
          .optional()
          .describe('Need or tool name, e.g. "browser automation", "postgres", "Context7"'),
        category: z.string().optional().describe('Category slug or name, e.g. "databases"'),
        kind: z.string().optional().describe("Filter: mcp, plugin, skill, api, cli, library"),
        ranked_only: z.boolean().optional().describe("Only ranked tools (default false)"),
        limit: z.number().int().optional().describe("Max results, 1-25 (default 8)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => toMcpResult(await runSearchTools(client, args)),
  );

  server.registerTool(
    "get_tool",
    {
      title: "Get SI Plugins tool report",
      description:
        'Get developer verdicts for one tool: score, approval, independent users, token-use verdicts, praised aspects, complaints, best lists, and source-linked quotes. Accepts slugs or fuzzy names. Example: get_tool({ tool: "github mcp" }).',
      inputSchema: {
        tool: z.string().describe('Tool slug or name, e.g. "context7" or "github mcp"'),
        detail: z
          .enum(["compact", "full"])
          .optional()
          .describe('"compact" (default, <=2 quotes/side) or "full" (all quotes, aspects, news)'),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => toMcpResult(await runGetTool(client, args)),
  );

  server.registerTool(
    "compare_tools",
    {
      title: "Compare SI Plugins tools",
      description:
        'Compare 2-4 tools side by side on score, approval, independent users, token-use verdicts, praised aspects, and complaints. Example: compare_tools({ tools: ["playwright-mcp", "chrome-devtools-mcp"] }).',
      inputSchema: {
        tools: z.array(z.string()).describe("2-4 tool slugs or names to compare"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async (args) => toMcpResult(await runCompareTools(client, args)),
  );

  server.registerTool(
    "list_categories",
    {
      title: "List SI Plugins categories",
      description:
        "List all SI Plugins tool categories with slugs, blurbs, ranked/total counts, and URLs. Example: list_categories({}).",
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async () => toMcpResult(await runListCategories(client)),
  );

  return server;
}
