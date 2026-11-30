export { SiPluginsClient, SiPluginsFetchError, type SiPluginsClientOptions } from "./client.js";
export { createSiPluginsServer, type CreateServerOptions } from "./server.js";
export {
  runCompareTools,
  runGetTool,
  runListCategories,
  runSearchTools,
  type CompareToolsInput,
  type GetToolInput,
  type SearchToolsInput,
  type ToolRunResult,
} from "./tools.js";
export {
  resolveCategory,
  resolveTool,
  searchTools,
  type ResolveCategoryResult,
  type ResolveToolResult,
  type SearchToolsOptions,
  type SearchToolsResult,
} from "./match.js";
export {
  DEFAULT_BASE_URL,
  VERSION,
  isRankedDetail,
  isRankedSummary,
  type AspectCount,
  type BestListRank,
  type CategorySummary,
  type Confidence,
  type EvidenceQuote,
  type NewsItem,
  type ToolDetail,
  type ToolKind,
  type ToolSummary,
  type ToolsIndex,
} from "./types.js";
