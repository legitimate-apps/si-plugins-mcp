# SI Plugins MCP Server

An open-source, read-only stdio MCP server for [SI Plugins](https://superintelligence-plugins.com). SI Plugins ranks MCP servers, Claude Code plugins/skills, and agent APIs from first-hand developer reports on Reddit, Hacker News, and GitHub: every quote is verified word-for-word against its source, each person counts once, and tools are ranked by the lower bound of their approval interval (246 of 1,276 tools have enough independent users to rank as of 2026-11-30). This server brings those rankings and developer complaints directly into coding agents so they can answer "which MCP server should I use for Postgres?" or "what do users complain about with GitHub MCP?" from measured data—with a small context footprint (~697 tokens for all tool definitions).

## Tools

All four tools are read-only, require no API key, cite SI Plugins and source URLs, and label unranked tools honestly as `"unranked (not enough independent users yet)"` rather than inventing scores.

### `search_tools`
Search and rank tools by need, name, category, or kind (`mcp`, `plugin`, `skill`, `api`, `cli`, `library`). Ranked tools appear first.

Example:
```json
{ "query": "postgres", "kind": "mcp", "limit": 5 }
```

### `get_tool`
Return a tool's developer verdict report: score, approval percentage, independent user count, token-use verdict, praised aspects, complaints, best-list ranks, and source-linked quotes. Accepts slugs or fuzzy names (`"github mcp"`, `"Context7"`). Defaults to `detail: "compact"` (up to 2 positive + 2 negative quotes); pass `detail: "full"` for up to 5 quotes per side, full aspect counts, sources, and recent news.

Example:
```json
{ "tool": "github mcp" }
```

### `compare_tools`
Compare 2–4 tools side by side on score, approval, independent users, token-use verdicts, praised aspects, and complaints.

Example:
```json
{ "tools": ["playwright-mcp", "chrome-devtools-mcp"] }
```

### `list_categories`
List all 31 SI Plugins categories with slugs, blurbs, ranked/total tool counts, and URLs.

Example:
```json
{}
```

## Install

Requires Node.js >= 20. No API key or environment variables are needed.


### Claude Code
```bash
claude mcp add si-plugins -- npx -y si-plugins-mcp
```

### Claude Desktop
Add to `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "si-plugins": {
      "command": "npx",
      "args": ["-y", "si-plugins-mcp"]
    }
  }
}
```

### Cursor
Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):
```json
{
  "mcpServers": {
    "si-plugins": {
      "command": "npx",
      "args": ["-y", "si-plugins-mcp"]
    }
  }
}
```

### VS Code
Add to `.vscode/mcp.json`:
```json
{
  "servers": {
    "si-plugins": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "si-plugins-mcp"]
    }
  }
}
```

### Windows
On Windows `npx` is `npx.cmd`, so a client that starts the server without a shell can fail with `ENOENT`. If that happens, run it through `cmd` in any of the JSON configs above:
```json
"command": "cmd",
"args": ["/c", "npx", "-y", "si-plugins-mcp"]
```
The `claude mcp add` line works as is (tested on Windows 11, Node 26).

## Measured context cost

SI Plugins tracks developer complaints about heavy MCP tool schemas (for example, 51 of 56 users who judged GitHub's official MCP server on token use were negative). This server keeps both tool definitions and responses compact.

Measured against live `superintelligence-plugins.com` responses on 2026-11-30 using `tiktoken` (`cl100k_base` / `o200k_base`) and `chars/4`:

| Payload | Chars | `cl100k_base` | `o200k_base` | `chars/4` |
| --- | ---: | ---: | ---: | ---: |
| `tools/list` (all 4 tools) | 2,923 | **697** | 713 | 731 |
| `search_tools` (`"browser automation"`, limit 5) | 1,443 | **375** | 385 | 361 |
| `search_tools` (`"postgres"`, `kind: "mcp"`) | 2,111 | **552** | 574 | 528 |
| `get_tool` (`"github mcp"`, `compact`) | 1,568 | **460** | 477 | 392 |
| `get_tool` (`"github mcp"`, `full`) | 3,793 | **1,183** | 1,203 | 949 |
| `compare_tools` (2 tools) | 714 | **188** | 195 | 179 |
| `list_categories` (all 31 categories) | 5,617 | **1,244** | 1,306 | 1,405 |

## Rankings on the web

The same data, browsable without an agent:

- [All ranked lists](https://superintelligence-plugins.com/best/): [MCP servers](https://superintelligence-plugins.com/best/mcp-servers/), [Claude Code plugins](https://superintelligence-plugins.com/best/claude-code-plugins/), [Claude skills](https://superintelligence-plugins.com/best/claude-skills/), [lightest on context](https://superintelligence-plugins.com/best/lightest-on-context/)
- By task: [browser automation](https://superintelligence-plugins.com/best/mcp-servers-for-browser-automation/), [web search](https://superintelligence-plugins.com/best/mcp-servers-for-web-search/), [web scraping](https://superintelligence-plugins.com/best/mcp-servers-for-web-scraping/), [memory](https://superintelligence-plugins.com/best/mcp-servers-for-memory/), [GitHub](https://superintelligence-plugins.com/best/mcp-servers-for-github/), [Postgres](https://superintelligence-plugins.com/best/mcp-servers-for-postgres/), [docs](https://superintelligence-plugins.com/best/mcp-servers-for-docs/), [code search](https://superintelligence-plugins.com/best/mcp-servers-for-code-search/)
- [Every tool](https://superintelligence-plugins.com/tools/), with each one's verdict, quotes and alternatives

## Data source and methodology

- Index: `https://superintelligence-plugins.com/data/tools.json` (fetched lazily, cached in memory for 1 hour)
- Per-tool reports: `https://superintelligence-plugins.com/data/tools/<slug>.json` (fetched on demand, cached for 1 hour)
- Ranking methodology: https://superintelligence-plugins.com/method/

Set `SI_PLUGINS_BASE_URL` to point the server at a local mirror or test fixture server.

## Development

```bash
npm install
npm run build
npm test
```

## License

MIT — see [LICENSE](./LICENSE).
