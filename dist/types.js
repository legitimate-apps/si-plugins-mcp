export const VERSION = "0.1.0";
export const DEFAULT_BASE_URL = "https://superintelligence-plugins.com";
export function isRankedSummary(tool) {
    return Boolean(tool.indexable) && tool.score !== null && tool.score !== undefined;
}
export function isRankedDetail(tool) {
    return Boolean(tool.ranked) && tool.score !== null && tool.score !== undefined;
}
