import { isRankedSummary, } from "./types.js";
const NOISE_WORDS = new Set(["mcp", "server", "servers", "plugin", "plugins", "official", "the"]);
const KIND_ALIASES = {
    mcp: "mcp",
    "mcp server": "mcp",
    "mcp servers": "mcp",
    server: "mcp",
    plugin: "plugin",
    plugins: "plugin",
    "claude code plugin": "plugin",
    skill: "skill",
    skills: "skill",
    "claude code skill": "skill",
    api: "api",
    apis: "api",
    "agent api": "api",
    cli: "cli",
    library: "library",
    lib: "library",
    sdk: "library",
};
export const KNOWN_KINDS = ["mcp", "plugin", "skill", "api", "cli", "library"];
export function normalizeText(input) {
    return input
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}
export function tokenize(input) {
    const norm = normalizeText(input);
    return norm ? norm.split(" ") : [];
}
function stripNoise(input) {
    const tokens = tokenize(input).filter((t) => !NOISE_WORDS.has(t));
    return tokens.join(" ");
}
export function levenshtein(a, b) {
    if (a === b)
        return 0;
    if (a.length === 0)
        return b.length;
    if (b.length === 0)
        return a.length;
    const prev = new Array(b.length + 1);
    const curr = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++)
        prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
        curr[0] = i;
        const ca = a.charCodeAt(i - 1);
        for (let j = 1; j <= b.length; j++) {
            const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
            curr[j] = Math.min((prev[j] ?? 0) + 1, (curr[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
        }
        for (let j = 0; j <= b.length; j++)
            prev[j] = curr[j] ?? 0;
    }
    return prev[b.length] ?? Math.max(a.length, b.length);
}
function similarity(a, b) {
    if (!a || !b)
        return 0;
    if (a === b)
        return 1;
    const maxLen = Math.max(a.length, b.length);
    return 1 - levenshtein(a, b) / maxLen;
}
export function compareByRank(a, b) {
    const aRanked = isRankedSummary(a) ? 1 : 0;
    const bRanked = isRankedSummary(b) ? 1 : 0;
    if (aRanked !== bRanked)
        return bRanked - aRanked;
    const aScore = a.score ?? -1;
    const bScore = b.score ?? -1;
    if (aScore !== bScore)
        return bScore - aScore;
    if (a.authors !== b.authors)
        return b.authors - a.authors;
    return (b.stars ?? 0) - (a.stars ?? 0);
}
export function normalizeKind(input) {
    const norm = normalizeText(input);
    if (!norm)
        return null;
    if (KIND_ALIASES[norm])
        return KIND_ALIASES[norm];
    for (const k of KNOWN_KINDS) {
        if (norm === k || norm.includes(k))
            return k;
    }
    return null;
}
export function resolveCategory(input, categories) {
    const raw = input.trim().toLowerCase();
    const norm = normalizeText(input);
    if (!norm) {
        return { category: null, suggestions: categories.slice(0, 5) };
    }
    // 1. Exact slug or exact normalized name/slug
    for (const cat of categories) {
        if (cat.slug.toLowerCase() === raw || normalizeText(cat.slug) === norm || normalizeText(cat.name) === norm) {
            return { category: cat, suggestions: [] };
        }
    }
    // 2. Substring / token match or Levenshtein similarity
    const scored = categories
        .map((cat) => {
        const slugNorm = normalizeText(cat.slug);
        const nameNorm = normalizeText(cat.name);
        let score = Math.max(similarity(norm, slugNorm), similarity(norm, nameNorm));
        if (slugNorm.includes(norm) || nameNorm.includes(norm)) {
            score = Math.max(score, 0.85);
        }
        else if (norm.includes(slugNorm) || norm.includes(nameNorm)) {
            score = Math.max(score, 0.8);
        }
        else {
            const qTokens = tokenize(norm);
            const cTokens = new Set([...tokenize(slugNorm), ...tokenize(nameNorm)]);
            const hits = qTokens.filter((t) => cTokens.has(t)).length;
            if (hits > 0) {
                score = Math.max(score, 0.65 + 0.25 * (hits / qTokens.length));
            }
        }
        return { cat, score };
    })
        .sort((a, b) => b.score - a.score);
    const best = scored[0];
    if (best && best.score >= 0.72) {
        return { category: best.cat, suggestions: [] };
    }
    return {
        category: null,
        suggestions: scored.slice(0, 5).map((s) => s.cat),
    };
}
export function resolveTool(input, tools) {
    const raw = input.trim().toLowerCase();
    const norm = normalizeText(input);
    const compact = norm.replace(/\s+/g, "");
    const stripped = stripNoise(input);
    if (!norm) {
        return { match: null, confidence: "none", suggestions: [] };
    }
    // 1. Exact slug match
    const bySlug = tools.find((t) => t.slug.toLowerCase() === raw);
    if (bySlug) {
        return { match: bySlug, confidence: "exact", suggestions: [] };
    }
    // 2. Exact case-insensitive name match
    const exactNameMatches = tools.filter((t) => t.name.trim().toLowerCase() === raw).sort(compareByRank);
    if (exactNameMatches[0]) {
        return { match: exactNameMatches[0], confidence: "exact", suggestions: exactNameMatches.slice(1, 4) };
    }
    // 3. Normalized slug/name match (e.g. "context 7" -> "context7", "playwright mcp" -> "playwright-mcp")
    const normMatches = tools
        .filter((t) => {
        const sNorm = normalizeText(t.slug);
        const nNorm = normalizeText(t.name);
        return (sNorm === norm ||
            nNorm === norm ||
            sNorm.replace(/\s+/g, "") === compact ||
            nNorm.replace(/\s+/g, "") === compact);
    })
        .sort(compareByRank);
    if (normMatches[0]) {
        return { match: normMatches[0], confidence: "exact", suggestions: normMatches.slice(1, 4) };
    }
    // 4. Noise-stripped exact match (e.g. "github mcp" -> "github-mcp-server")
    if (stripped.length >= 2) {
        const strippedCompact = stripped.replace(/\s+/g, "");
        const strippedMatches = tools
            .filter((t) => {
            const sStripped = stripNoise(t.slug);
            const nStripped = stripNoise(t.name);
            return (sStripped === stripped ||
                nStripped === stripped ||
                (strippedCompact.length >= 3 &&
                    (sStripped.replace(/\s+/g, "") === strippedCompact ||
                        nStripped.replace(/\s+/g, "") === strippedCompact)));
        })
            .sort(compareByRank);
        if (strippedMatches[0]) {
            return {
                match: strippedMatches[0],
                confidence: "fuzzy",
                suggestions: strippedMatches.slice(1, 4),
            };
        }
    }
    // 5. Scored fuzzy matching across slug & name
    const qTokens = tokenize(stripped || norm);
    const scored = tools
        .map((tool) => {
        const sNorm = normalizeText(tool.slug);
        const nNorm = normalizeText(tool.name);
        const sStripped = stripNoise(tool.slug);
        const nStripped = stripNoise(tool.name);
        let score = Math.max(similarity(norm, sNorm), similarity(norm, nNorm), stripped ? similarity(stripped, sStripped) : 0, stripped ? similarity(stripped, nStripped) : 0);
        // Prefix / word-boundary substring match
        if ((norm.length >= 3 && (sNorm.startsWith(norm) || nNorm.startsWith(norm))) ||
            (stripped.length >= 3 && (sStripped.startsWith(stripped) || nStripped.startsWith(stripped)))) {
            score = Math.max(score, 0.84);
        }
        else if ((norm.length >= 4 && (sNorm.includes(norm) || nNorm.includes(norm))) ||
            (stripped.length >= 4 && (sStripped.includes(stripped) || nStripped.includes(stripped)))) {
            score = Math.max(score, 0.76);
        }
        // Token coverage
        if (qTokens.length > 0) {
            const tTokens = new Set([...tokenize(sNorm), ...tokenize(nNorm)]);
            let matchedTokens = 0;
            for (const qt of qTokens) {
                if (tTokens.has(qt) || [...tTokens].some((tt) => qt.length >= 3 && tt.startsWith(qt))) {
                    matchedTokens++;
                }
            }
            if (matchedTokens === qTokens.length) {
                score = Math.max(score, 0.8);
            }
            else if (matchedTokens > 0) {
                score = Math.max(score, 0.45 + 0.3 * (matchedTokens / qTokens.length));
            }
        }
        return { tool, score };
    })
        .sort((a, b) => {
        // If scores are very close (within 0.05), prefer ranked and higher-ranked tools
        if (Math.abs(a.score - b.score) > 0.05)
            return b.score - a.score;
        return compareByRank(a.tool, b.tool);
    });
    const best = scored[0];
    if (best && best.score >= 0.72) {
        return {
            match: best.tool,
            confidence: "fuzzy",
            suggestions: scored
                .slice(1, 5)
                .filter((s) => s.score >= 0.5)
                .map((s) => s.tool),
        };
    }
    return {
        match: null,
        confidence: "none",
        suggestions: scored
            .filter((s) => s.score >= 0.32)
            .slice(0, 5)
            .map((s) => s.tool),
    };
}
export function searchTools(index, options) {
    const limit = Math.max(1, Math.min(25, Math.floor(options.limit ?? 8)));
    const categoryBySlug = new Map();
    for (const cat of index.categories) {
        categoryBySlug.set(cat.slug, cat);
    }
    let pool = index.tools;
    let resolvedCategory;
    let resolvedKind;
    if (options.category && options.category.trim()) {
        const catRes = resolveCategory(options.category, index.categories);
        if (!catRes.category) {
            return {
                tools: [],
                totalMatched: 0,
                rankedMatched: 0,
                error: `Unknown category "${options.category}".`,
                categorySuggestions: catRes.suggestions,
            };
        }
        resolvedCategory = catRes.category;
        pool = pool.filter((t) => t.category === resolvedCategory.slug);
    }
    if (options.kind && options.kind.trim()) {
        const k = normalizeKind(options.kind);
        if (!k) {
            return {
                tools: [],
                totalMatched: 0,
                rankedMatched: 0,
                resolvedCategory,
                error: `Unknown kind "${options.kind}". Valid kinds: ${KNOWN_KINDS.join(", ")}.`,
            };
        }
        resolvedKind = k;
        pool = pool.filter((t) => t.kinds.includes(k));
    }
    if (options.rankedOnly) {
        pool = pool.filter(isRankedSummary);
    }
    const rawQuery = options.query?.trim() ?? "";
    if (!rawQuery) {
        const sorted = [...pool].sort(compareByRank);
        const rankedMatched = sorted.filter(isRankedSummary).length;
        return {
            tools: sorted.slice(0, limit),
            totalMatched: sorted.length,
            rankedMatched,
            resolvedCategory,
            resolvedKind,
        };
    }
    const qNorm = normalizeText(rawQuery);
    const qStripped = stripNoise(rawQuery);
    const qTokens = tokenize(qStripped || qNorm);
    // Check if the query itself names a category (e.g. "web search", "browser automation")
    const matchedQueryCat = !resolvedCategory
        ? resolveCategory(rawQuery, index.categories).category
        : null;
    const matches = [];
    for (const tool of pool) {
        const cat = categoryBySlug.get(tool.category);
        const sNorm = normalizeText(tool.slug);
        const nNorm = normalizeText(tool.name);
        const sStripped = stripNoise(tool.slug);
        const nStripped = stripNoise(tool.name);
        const catNorm = normalizeText(`${tool.category} ${cat?.name ?? ""}`);
        const fullHaystack = normalizeText([
            tool.slug,
            tool.name,
            tool.tagline,
            tool.vendor ?? "",
            tool.category,
            cat?.name ?? "",
            cat?.blurb ?? "",
            tool.kinds.join(" "),
        ].join(" "));
        const exactName = sNorm === qNorm ||
            nNorm === qNorm ||
            (qStripped.length >= 2 && (sStripped === qStripped || nStripped === qStripped)) ||
            sNorm.replace(/\s+/g, "") === qNorm.replace(/\s+/g, "") ||
            nNorm.replace(/\s+/g, "") === qNorm.replace(/\s+/g, "");
        const inMatchedCat = matchedQueryCat !== null && tool.category === matchedQueryCat.slug;
        let tokenHits = 0;
        let nameTokenHits = 0;
        for (const token of qTokens) {
            if (fullHaystack.includes(token))
                tokenHits++;
            if (sNorm.includes(token) || nNorm.includes(token))
                nameTokenHits++;
        }
        const allTokens = qTokens.length > 0 && tokenHits === qTokens.length;
        const phraseInHaystack = qNorm.length >= 3 && fullHaystack.includes(qNorm);
        const phraseInCat = qNorm.length >= 3 && catNorm.includes(qNorm);
        if (exactName || inMatchedCat || allTokens || phraseInHaystack || phraseInCat) {
            let relevance = 1;
            if (exactName)
                relevance = 4;
            else if (phraseInHaystack || inMatchedCat || (allTokens && nameTokenHits > 0))
                relevance = 3;
            else if (allTokens)
                relevance = 2;
            matches.push({ tool, exactName, allTokens: allTokens || inMatchedCat || exactName, relevance });
        }
        else if (qTokens.length >= 2 && tokenHits > 0) {
            // Partial multi-word match only if at least half of tokens hit
            if (tokenHits / qTokens.length >= 0.5) {
                matches.push({
                    tool,
                    exactName: false,
                    allTokens: false,
                    relevance: tokenHits / qTokens.length,
                });
            }
        }
    }
    // If no substring/token hits, try fuzzy name match (handles typos like "contxt7", "playwrite")
    if (matches.length === 0) {
        const fuzzy = resolveTool(rawQuery, pool);
        if (fuzzy.match) {
            const extras = fuzzy.suggestions.filter((s) => s.slug !== fuzzy.match.slug);
            const list = [fuzzy.match, ...extras].slice(0, limit);
            return {
                tools: list,
                totalMatched: list.length,
                rankedMatched: list.filter(isRankedSummary).length,
                resolvedCategory,
                resolvedKind,
            };
        }
        return {
            tools: [],
            totalMatched: 0,
            rankedMatched: 0,
            resolvedCategory,
            resolvedKind,
            suggestions: fuzzy.suggestions,
        };
    }
    // Sort:
    // 1. Exact tool name/slug match first (so looking up an unranked tool by exact name still works)
    // 2. Full query match (all tokens / category match) before partial matches
    // 3. Ranked tools ALWAYS before unranked tools
    // 4. SI Plugins ranking order (score desc, authors desc, stars desc)
    matches.sort((a, b) => {
        if (a.exactName !== b.exactName)
            return a.exactName ? -1 : 1;
        if (a.allTokens !== b.allTokens)
            return a.allTokens ? -1 : 1;
        const rankCmp = compareByRank(a.tool, b.tool);
        if (rankCmp !== 0)
            return rankCmp;
        return b.relevance - a.relevance;
    });
    const sortedTools = matches.map((m) => m.tool);
    const rankedMatched = sortedTools.filter(isRankedSummary).length;
    return {
        tools: sortedTools.slice(0, limit),
        totalMatched: sortedTools.length,
        rankedMatched,
        resolvedCategory,
        resolvedKind,
    };
}
