import {
  isRankedDetail,
  isRankedSummary,
  type AspectCount,
  type CategorySummary,
  type EvidenceQuote,
  type ToolDetail,
  type ToolSummary,
  type ToolsIndex,
} from "./types.js";

const UNRANKED_TEXT = "unranked (not enough independent users yet)";

export function formatRatingSummary(tool: Pick<ToolSummary, "indexable" | "score" | "label" | "approval" | "authors">): string {
  if (!isRankedSummary(tool as ToolSummary)) {
    return tool.authors > 0
      ? `unranked (not enough independent users yet; ${tool.authors} ${tool.authors === 1 ? "user" : "users"})`
      : UNRANKED_TEXT;
  }
  const approval = tool.approval !== null ? `${tool.approval}% approval` : "approval n/a";
  return `score ${tool.score} (${tool.label}) | ${approval} | ${tool.authors} users`;
}

export function formatRatingDetail(tool: ToolDetail): string {
  if (!isRankedDetail(tool)) {
    return tool.users > 0
      ? `unranked (not enough independent users yet; ${tool.users} ${tool.users === 1 ? "user" : "users"})`
      : UNRANKED_TEXT;
  }
  const approval = tool.approval !== null ? `${tool.approval}% approval` : "approval n/a";
  return `score ${tool.score} (${tool.label}, ${tool.confidence} confidence) | ${approval} (${tool.pos}+ / ${tool.neg}-) | ${tool.users} independent users`;
}

export function formatTokenVerdict(tokenUsers: AspectCount | null): string {
  if (!tokenUsers) return "no token-use verdicts yet";
  const total = tokenUsers.pos + tokenUsers.neg;
  if (total === 0) return "no token-use verdicts yet";
  return `${tokenUsers.pos} positive / ${tokenUsers.neg} negative (${total} users)`;
}

function trimQuote(text: string, maxLen = 220): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatQuoteLine(q: EvidenceQuote): string {
  const aspects = q.aspects.length > 0 ? ` [${q.aspects.join(", ")}]` : "";
  return `- "${trimQuote(q.quote)}" (${q.src}, ${q.date}${aspects}) ${q.url}`;
}

export function formatSearchText(opts: {
  index: ToolsIndex;
  tools: ToolSummary[];
  totalMatched: number;
  rankedMatched: number;
  query?: string;
  resolvedCategory?: CategorySummary;
  resolvedKind?: string;
  rankedOnly?: boolean;
}): string {
  const { index, tools, totalMatched, rankedMatched, query, resolvedCategory, resolvedKind, rankedOnly } = opts;
  const filters: string[] = [];
  if (query) filters.push(`query="${query}"`);
  if (resolvedCategory) filters.push(`category=${resolvedCategory.slug}`);
  if (resolvedKind) filters.push(`kind=${resolvedKind}`);
  if (rankedOnly) filters.push("ranked_only=true");

  const filterStr = filters.length > 0 ? ` for ${filters.join(", ")}` : "";
  const updated = index.generated_at.slice(0, 10);
  const lines: string[] = [
    `SI Plugins${filterStr}: showing ${tools.length} of ${totalMatched} matches (${rankedMatched} ranked) | updated ${updated} | method: ${index.method}`,
  ];

  tools.forEach((t, i) => {
    const kinds = t.kinds.join(",");
    const rating = formatRatingSummary(t);
    lines.push(`${i + 1}. ${t.name} (${t.slug}) [${kinds}] — ${rating}`);
    lines.push(`   ${t.tagline} | ${t.url}`);
  });

  if (totalMatched > tools.length) {
    lines.push(`Tip: pass a higher limit (up to 25) or call get_tool({ tool: "<slug>" }) for quotes and token verdicts.`);
  }
  return lines.join("\n");
}

export function formatToolDetailText(
  detail: ToolDetail,
  mode: "compact" | "full",
  note?: string,
): string {
  const lines: string[] = [];
  lines.push(`${detail.name} (${detail.slug}) [${detail.kinds.join(", ")}] — ${detail.category}`);
  lines.push(`${detail.tagline}`);
  lines.push(`Verdict: ${formatRatingDetail(detail)}`);
  lines.push(`Token use: ${formatTokenVerdict(detail.token_users)}`);

  if (detail.praised_for.length > 0) {
    lines.push(`Praised for: ${detail.praised_for.join(", ")}`);
  }
  if (detail.complaints.length > 0) {
    lines.push(`Complaints: ${detail.complaints.join(", ")}`);
  }

  if (detail.best_lists.length > 0) {
    const lists = detail.best_lists
      .map((b) => `#${b.rank} in ${b.title} (${b.url})`)
      .join("; ");
    lines.push(`Best lists: ${lists}`);
  }

  if (mode === "full") {
    const aspectEntries = Object.entries(detail.aspects)
      .filter(([, v]) => v.pos + v.neg > 0)
      .sort((a, b) => b[1].pos + b[1].neg - (a[1].pos + a[1].neg));
    if (aspectEntries.length > 0) {
      lines.push(
        `Aspects: ${aspectEntries.map(([k, v]) => `${k} ${v.pos}+/${v.neg}-`).join(", ")}`,
      );
    }
    const sourceEntries = Object.entries(detail.sources).filter(([, n]) => n > 0);
    if (sourceEntries.length > 0) {
      lines.push(
        `Sources (${detail.window_days}d window): ${sourceEntries.map(([k, n]) => `${k}=${n}`).join(", ")}`,
      );
    }
  }

  const maxQuotes = mode === "full" ? 5 : 2;
  const posQuotes = detail.evidence.positive.slice(0, maxQuotes);
  const negQuotes = detail.evidence.negative.slice(0, maxQuotes);

  if (posQuotes.length > 0) {
    lines.push("Positive quotes:");
    for (const q of posQuotes) lines.push(formatQuoteLine(q));
  }
  if (negQuotes.length > 0) {
    lines.push("Negative quotes:");
    for (const q of negQuotes) lines.push(formatQuoteLine(q));
  }

  if (mode === "full" && detail.news.length > 0) {
    lines.push("Recent news:");
    for (const n of detail.news.slice(0, 5)) {
      lines.push(`- ${n.date} (${n.src}): ${n.text} ${n.url}`);
    }
  }

  const metaParts: string[] = [`SI Plugins: ${detail.url}`];
  if (detail.repo_url) metaParts.push(`Repo: ${detail.repo_url}`);
  else if (detail.homepage) metaParts.push(`Homepage: ${detail.homepage}`);
  if (detail.stars !== null) metaParts.push(`Stars: ${detail.stars}`);
  if (detail.license && detail.license !== "NOASSERTION") metaParts.push(`License: ${detail.license}`);
  metaParts.push(`Updated: ${detail.updated}`);
  lines.push(metaParts.join(" | "));
  lines.push(`Method: ${detail.method}`);

  if (note) {
    lines.push(`Note: ${note}`);
  }

  return lines.join("\n");
}

export function formatToolSummaryFallbackText(
  summary: ToolSummary,
  methodUrl: string,
  note: string,
): string {
  const lines: string[] = [
    `${summary.name} (${summary.slug}) [${summary.kinds.join(", ")}] — ${summary.category}`,
    summary.tagline,
    `Verdict: ${formatRatingSummary(summary)}`,
    `SI Plugins: ${summary.url}${summary.stars !== null ? ` | Stars: ${summary.stars}` : ""} | Updated: ${summary.updated}`,
    `Method: ${methodUrl}`,
    `Note: ${note}`,
  ];
  return lines.join("\n");
}

export interface ComparedToolEntry {
  summary: ToolSummary;
  detail: ToolDetail | null;
  detailUnavailable?: boolean;
}

export function formatCompareText(entries: ComparedToolEntry[], methodUrl: string): string {
  const lines: string[] = [
    `SI Plugins comparison (${entries.length} tools) | method: ${methodUrl}`,
    "",
    "| Tool | Score / Label | Approval | Users | Token Use |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const { summary, detail } of entries) {
    const ranked = detail ? isRankedDetail(detail) : isRankedSummary(summary);
    const scoreCell = ranked
      ? `${detail?.score ?? summary.score} (${detail?.label ?? summary.label})`
      : "unranked (not enough users)";
    const approvalVal = detail ? detail.approval : summary.approval;
    const approvalCell = ranked && approvalVal !== null ? `${approvalVal}%` : "—";
    const usersVal = detail ? detail.users : summary.authors;
    const tokenCell = detail ? formatTokenVerdict(detail.token_users) : "unavailable";
    lines.push(
      `| ${summary.name} (\`${summary.slug}\`) | ${scoreCell} | ${approvalCell} | ${usersVal} | ${tokenCell} |`,
    );
  }

  lines.push("");
  for (const { summary, detail, detailUnavailable } of entries) {
    const parts: string[] = [`${summary.name} (${summary.url}):`];
    if (detail) {
      if (detail.praised_for.length > 0) parts.push(`praised for ${detail.praised_for.join(", ")}.`);
      if (detail.complaints.length > 0) parts.push(`complaints: ${detail.complaints.join(", ")}.`);
      if (detail.praised_for.length === 0 && detail.complaints.length === 0) {
        parts.push(isRankedDetail(detail) ? "no standout aspect splits." : "not enough independent users yet.");
      }
    } else if (detailUnavailable) {
      parts.push("detailed aspects/quotes temporarily unavailable.");
    }
    lines.push(`- ${parts.join(" ")}`);
  }

  return lines.join("\n");
}

export function formatCategoriesText(index: ToolsIndex): string {
  const counts = new Map<string, { total: number; ranked: number }>();
  for (const t of index.tools) {
    const entry = counts.get(t.category) ?? { total: 0, ranked: 0 };
    entry.total++;
    if (isRankedSummary(t)) entry.ranked++;
    counts.set(t.category, entry);
  }

  const lines: string[] = [
    `SI Plugins categories (${index.categories.length} total, ${index.counts.ranked} ranked / ${index.counts.tools} tools) | method: ${index.method}`,
  ];

  for (const c of index.categories) {
    const stat = counts.get(c.slug) ?? { total: 0, ranked: 0 };
    lines.push(`- ${c.slug} (${c.name}): ${stat.ranked} ranked / ${stat.total} total — ${c.blurb} ${c.url}`);
  }
  return lines.join("\n");
}
