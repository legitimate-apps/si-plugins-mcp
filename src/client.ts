import { DEFAULT_BASE_URL, VERSION, type ToolDetail, type ToolsIndex } from "./types.js";

export type FetchErrorKind = "timeout" | "network" | "http" | "parse";

export class SiPluginsFetchError extends Error {
  readonly kind: FetchErrorKind;
  readonly url: string;
  readonly status?: number;
  readonly retryable: boolean;

  constructor(opts: {
    message: string;
    kind: FetchErrorKind;
    url: string;
    status?: number;
    retryable: boolean;
    cause?: unknown;
  }) {
    super(opts.message, { cause: opts.cause });
    this.name = "SiPluginsFetchError";
    this.kind = opts.kind;
    this.url = opts.url;
    this.status = opts.status;
    this.retryable = opts.retryable;
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface SiPluginsClientOptions {
  baseUrl?: string;
  ttlMs?: number;
  timeoutMs?: number;
  userAgent?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

const DEFAULT_TTL_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_TIMEOUT_MS = 10_000; // 10 seconds

export class SiPluginsClient {
  readonly baseUrl: string;
  private readonly ttlMs: number;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;

  private indexCache: CacheEntry<ToolsIndex> | null = null;
  private indexInFlight: Promise<ToolsIndex> | null = null;
  private readonly detailCache = new Map<string, CacheEntry<ToolDetail>>();
  private readonly detailInFlight = new Map<string, Promise<ToolDetail>>();

  constructor(options: SiPluginsClientOptions = {}) {
    const rawBase = options.baseUrl ?? process.env.SI_PLUGINS_BASE_URL ?? DEFAULT_BASE_URL;
    this.baseUrl = rawBase.replace(/\/+$/, "");
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.userAgent = options.userAgent ?? `si-plugins-mcp/${VERSION}`;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.now = options.now ?? (() => Date.now());
  }

  async getIndex(): Promise<ToolsIndex> {
    const now = this.now();
    if (this.indexCache && now < this.indexCache.expiresAt) {
      return this.indexCache.value;
    }
    if (this.indexInFlight) {
      return this.indexInFlight;
    }

    const url = `${this.baseUrl}/data/tools.json`;
    const promise = this.fetchJson<ToolsIndex>(url).then(
      (data) => {
        if (!data || !Array.isArray(data.tools) || !Array.isArray(data.categories)) {
          throw new SiPluginsFetchError({
            kind: "parse",
            url,
            retryable: false,
            message: `Unexpected payload shape from ${url} (expected tools and categories arrays).`,
          });
        }
        this.indexCache = { value: data, expiresAt: this.now() + this.ttlMs };
        this.indexInFlight = null;
        return data;
      },
      (err) => {
        this.indexInFlight = null;
        throw err;
      },
    );

    this.indexInFlight = promise;
    return promise;
  }

  async getToolDetail(slug: string): Promise<ToolDetail> {
    const cleanSlug = slug.trim().toLowerCase();
    const now = this.now();
    const cached = this.detailCache.get(cleanSlug);
    if (cached && now < cached.expiresAt) {
      return cached.value;
    }
    const inFlight = this.detailInFlight.get(cleanSlug);
    if (inFlight) {
      return inFlight;
    }

    const url = `${this.baseUrl}/data/tools/${encodeURIComponent(cleanSlug)}.json`;
    const promise = this.fetchJson<ToolDetail>(url).then(
      (data) => {
        if (!data || typeof data.slug !== "string" || typeof data.name !== "string") {
          throw new SiPluginsFetchError({
            kind: "parse",
            url,
            retryable: false,
            message: `Unexpected tool payload shape from ${url}.`,
          });
        }
        this.detailCache.set(cleanSlug, { value: data, expiresAt: this.now() + this.ttlMs });
        this.detailInFlight.delete(cleanSlug);
        return data;
      },
      (err) => {
        this.detailInFlight.delete(cleanSlug);
        throw err;
      },
    );

    this.detailInFlight.set(cleanSlug, promise);
    return promise;
  }

  clearCache(): void {
    this.indexCache = null;
    this.detailCache.clear();
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      let response: Response;
      try {
        response = await this.fetchImpl(url, {
          headers: {
            "User-Agent": this.userAgent,
            Accept: "application/json",
          },
          signal: controller.signal,
        });
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
          throw new SiPluginsFetchError({
            kind: "timeout",
            url,
            retryable: true,
            cause: err,
            message: `Request to ${url} timed out after ${this.timeoutMs}ms.`,
          });
        }
        const detail = err instanceof Error ? err.message : String(err);
        throw new SiPluginsFetchError({
          kind: "network",
          url,
          retryable: true,
          cause: err,
          message: `Network error fetching ${url}: ${detail}`,
        });
      }

      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        throw new SiPluginsFetchError({
          kind: "http",
          url,
          status: response.status,
          retryable,
          message: `HTTP ${response.status} from ${url}.`,
        });
      }

      try {
        return (await response.json()) as T;
      } catch (err) {
        throw new SiPluginsFetchError({
          kind: "parse",
          url,
          retryable: false,
          cause: err,
          message: `Invalid JSON returned from ${url}.`,
        });
      }
    } finally {
      clearTimeout(timer);
    }
  }
}
