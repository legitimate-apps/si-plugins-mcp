import { SiPluginsFetchError } from "./client.js";
import { formatCategoriesText, formatCompareText, formatSearchText, formatToolDetailText, formatToolSummaryFallbackText, } from "./format.js";
import { resolveTool, searchTools } from "./match.js";
import { isRankedDetail, isRankedSummary } from "./types.js";
function formatFetchError(err, context) {
    if (err instanceof SiPluginsFetchError) {
        const retryHint = err.retryable
            ? "This looks transient — retrying the call may succeed."
            : "Retrying is unlikely to help unless the requested slug or base URL changes.";
        return {
            isError: true,
            text: `Failed while ${context}: ${err.message} ${retryHint} You can also inspect https://superintelligence-plugins.com directly.`,
        };
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
        isError: true,
        text: `Unexpected error while ${context}: ${msg}. Try again or check SI_PLUGINS_BASE_URL.`,
    };
}
function serializeSummary(t) {
    const ranked = isRankedSummary(t);
    return {
        slug: t.slug,
        name: t.name,
        kinds: t.kinds,
        category: t.category,
        tagline: t.tagline,
        ranked,
        score: ranked ? t.score : null,
        approval: ranked ? t.approval : null,
        label: ranked ? t.label : "Not enough independent users yet",
        users: t.authors,
        stars: t.stars,
        url: t.url,
    };
}
function serializeDetail(d, mode) {
    const ranked = isRankedDetail(d);
    const maxQuotes = mode === "full" ? 5 : 2;
    return {
        slug: d.slug,
        name: d.name,
        kinds: d.kinds,
        category: d.category,
        tagline: d.tagline,
        ranked,
        score: ranked ? d.score : null,
        approval: ranked ? d.approval : null,
        label: ranked ? d.label : "Not enough independent users yet",
        confidence: d.confidence,
        users: d.users,
        pos: d.pos,
        neg: d.neg,
        token_users: d.token_users,
        praised_for: d.praised_for,
        complaints: d.complaints,
        best_lists: d.best_lists,
        evidence: {
            positive: d.evidence.positive.slice(0, maxQuotes),
            negative: d.evidence.negative.slice(0, maxQuotes),
        },
        ...(mode === "full" ? { aspects: d.aspects, sources: d.sources, news: d.news.slice(0, 5) } : {}),
        homepage: d.homepage,
        repo_url: d.repo_url,
        license: d.license,
        stars: d.stars,
        updated: d.updated,
        url: d.url,
        method: d.method,
    };
}
export async function runSearchTools(client, input) {
    try {
        const index = await client.getIndex();
        const res = searchTools(index, {
            query: input.query,
            category: input.category,
            kind: input.kind,
            rankedOnly: input.ranked_only,
            limit: input.limit,
        });
        if (res.error) {
            const catHint = res.categorySuggestions && res.categorySuggestions.length > 0
                ? ` Close categories: ${res.categorySuggestions.map((c) => `${c.slug} (${c.name})`).join(", ")}.`
                : "";
            return {
                isError: true,
                text: `${res.error}${catHint} Call list_categories to see all valid category slugs, then retry search_tools.`,
            };
        }
        if (res.tools.length === 0) {
            const suggestionText = res.suggestions && res.suggestions.length > 0
                ? ` Closest tool names: ${res.suggestions.map((s) => `${s.name} (${s.slug})`).join(", ")}.`
                : "";
            return {
                text: `No tools matched those filters.${suggestionText} Try broadening the query, removing filters, or calling list_categories to browse by domain.`,
                structuredContent: {
                    total_matched: 0,
                    ranked_matched: 0,
                    tools: [],
                    suggestions: (res.suggestions ?? []).map((s) => ({ slug: s.slug, name: s.name, url: s.url })),
                    method: index.method,
                },
            };
        }
        const text = formatSearchText({
            index,
            tools: res.tools,
            totalMatched: res.totalMatched,
            rankedMatched: res.rankedMatched,
            query: input.query?.trim() || undefined,
            resolvedCategory: res.resolvedCategory,
            resolvedKind: res.resolvedKind,
            rankedOnly: input.ranked_only,
        });
        return {
            text,
            structuredContent: {
                generated_at: index.generated_at,
                method: index.method,
                total_matched: res.totalMatched,
                ranked_matched: res.rankedMatched,
                category: res.resolvedCategory?.slug ?? null,
                kind: res.resolvedKind ?? null,
                tools: res.tools.map(serializeSummary),
            },
        };
    }
    catch (err) {
        return formatFetchError(err, "searching SI Plugins tools");
    }
}
export async function runGetTool(client, input) {
    const query = input.tool?.trim() ?? "";
    if (!query) {
        return {
            isError: true,
            text: 'Argument "tool" is required and must be a non-empty tool slug or name (e.g. "context7" or "github mcp"). Call search_tools to find tool slugs.',
        };
    }
    const mode = input.detail === "full" ? "full" : "compact";
    try {
        const index = await client.getIndex();
        const resolved = resolveTool(query, index.tools);
        if (!resolved.match) {
            const suggestionStr = resolved.suggestions.length > 0
                ? ` Close matches: ${resolved.suggestions.map((s) => `${s.name} (${s.slug})`).join(", ")}.`
                : "";
            return {
                isError: true,
                text: `No tool matching "${query}" was found on SI Plugins.${suggestionStr} Retry get_tool with one of those slugs, or call search_tools({ query: "${query}" }).`,
            };
        }
        const summary = resolved.match;
        const matchNote = resolved.confidence === "fuzzy" && summary.slug !== query.toLowerCase()
            ? `Matched "${query}" to ${summary.name} (${summary.slug}).`
            : undefined;
        try {
            const detail = await client.getToolDetail(summary.slug);
            return {
                text: formatToolDetailText(detail, mode, matchNote),
                structuredContent: {
                    ...serializeDetail(detail, mode),
                    detail_available: true,
                },
            };
        }
        catch (detailErr) {
            // If the per-tool detail endpoint returns 404 for a slug known in tools.json,
            // gracefully return the summary record rather than failing completely.
            if (detailErr instanceof SiPluginsFetchError && detailErr.kind === "http" && detailErr.status === 404) {
                const fallbackNote = [
                    matchNote,
                    `Detailed aspect verdicts and quotes were unavailable at ${detailErr.url} (HTTP 404); showing index summary. See ${summary.url} for full details.`,
                ]
                    .filter(Boolean)
                    .join(" ");
                return {
                    text: formatToolSummaryFallbackText(summary, index.method, fallbackNote),
                    structuredContent: {
                        ...serializeSummary(summary),
                        detail_available: false,
                        method: index.method,
                    },
                };
            }
            return formatFetchError(detailErr, `fetching details for "${summary.slug}"`);
        }
    }
    catch (err) {
        return formatFetchError(err, `looking up tool "${query}"`);
    }
}
export async function runCompareTools(client, input) {
    const rawNames = (input.tools ?? []).map((s) => s.trim()).filter(Boolean);
    if (rawNames.length < 2 || rawNames.length > 4) {
        return {
            isError: true,
            text: `Argument "tools" must contain 2 to 4 tool names or slugs (received ${rawNames.length}). Example: compare_tools({ tools: ["playwright-mcp", "chrome-devtools-mcp"] }).`,
        };
    }
    try {
        const index = await client.getIndex();
        const resolvedSummaries = [];
        const seenSlugs = new Set();
        const missing = [];
        for (const q of rawNames) {
            const res = resolveTool(q, index.tools);
            if (!res.match) {
                missing.push({ query: q, suggestions: res.suggestions });
            }
            else if (!seenSlugs.has(res.match.slug)) {
                seenSlugs.add(res.match.slug);
                resolvedSummaries.push(res.match);
            }
        }
        if (missing.length > 0) {
            const parts = missing.map((m) => {
                const sug = m.suggestions.length > 0
                    ? ` (closest: ${m.suggestions.slice(0, 3).map((s) => `${s.name} [${s.slug}]`).join(", ")})`
                    : "";
                return `"${m.query}"${sug}`;
            });
            return {
                isError: true,
                text: `Could not resolve ${parts.join("; ")}. Retry compare_tools with exact slugs, or call search_tools first to find valid slugs.`,
            };
        }
        if (resolvedSummaries.length < 2) {
            return {
                isError: true,
                text: `All inputs resolved to the same tool (${resolvedSummaries[0]?.slug ?? "unknown"}). Pass 2 to 4 distinct tools to compare_tools.`,
            };
        }
        const entries = await Promise.all(resolvedSummaries.map(async (summary) => {
            try {
                const detail = await client.getToolDetail(summary.slug);
                return { summary, detail };
            }
            catch (err) {
                if (err instanceof SiPluginsFetchError && err.kind === "http" && err.status === 404) {
                    return { summary, detail: null, detailUnavailable: true };
                }
                throw err;
            }
        }));
        const text = formatCompareText(entries, index.method);
        return {
            text,
            structuredContent: {
                method: index.method,
                tools: entries.map(({ summary, detail }) => detail
                    ? {
                        ...serializeSummary(summary),
                        token_users: detail.token_users,
                        praised_for: detail.praised_for,
                        complaints: detail.complaints,
                        best_lists: detail.best_lists,
                        detail_available: true,
                    }
                    : {
                        ...serializeSummary(summary),
                        token_users: null,
                        praised_for: [],
                        complaints: [],
                        best_lists: [],
                        detail_available: false,
                    }),
            },
        };
    }
    catch (err) {
        return formatFetchError(err, "comparing SI Plugins tools");
    }
}
export async function runListCategories(client) {
    try {
        const index = await client.getIndex();
        const counts = new Map();
        for (const t of index.tools) {
            const c = counts.get(t.category) ?? { total: 0, ranked: 0 };
            c.total++;
            if (isRankedSummary(t))
                c.ranked++;
            counts.set(t.category, c);
        }
        return {
            text: formatCategoriesText(index),
            structuredContent: {
                generated_at: index.generated_at,
                method: index.method,
                counts: index.counts,
                categories: index.categories.map((c) => ({
                    ...c,
                    total: counts.get(c.slug)?.total ?? 0,
                    ranked: counts.get(c.slug)?.ranked ?? 0,
                })),
            },
        };
    }
    catch (err) {
        return formatFetchError(err, "listing SI Plugins categories");
    }
}
