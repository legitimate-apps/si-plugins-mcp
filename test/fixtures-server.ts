import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Works whether run from test/ or dist-test/test/
export const FIXTURES_DIR = path.resolve(
  __dirname.includes("dist-test") ? path.join(__dirname, "../../test/fixtures") : path.join(__dirname, "fixtures"),
);

export interface FixtureServerOptions {
  missingDetails?: string[];
  delayMs?: number;
  forceStatus?: Record<string, number>;
  forceBody?: Record<string, string>;
}

export interface FixtureServerHandle {
  baseUrl: string;
  requests: Array<{ path: string; userAgent: string | undefined }>;
  close: () => Promise<void>;
}

export async function startFixtureServer(options: FixtureServerOptions = {}): Promise<FixtureServerHandle> {
  const requests: Array<{ path: string; userAgent: string | undefined }> = [];
  const missing = new Set(options.missingDetails ?? []);

  const server = http.createServer((req, res) => {
    const reqPath = req.url ?? "/";
    requests.push({ path: reqPath, userAgent: req.headers["user-agent"] });

    const respond = () => {
      if (options.forceStatus && options.forceStatus[reqPath] !== undefined) {
        const status = options.forceStatus[reqPath]!;
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(options.forceBody?.[reqPath] ?? JSON.stringify({ error: `forced ${status}` }));
        return;
      }

      if (options.forceBody && options.forceBody[reqPath] !== undefined) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(options.forceBody[reqPath]);
        return;
      }

      if (reqPath === "/data/tools.json") {
        const body = readFileSync(path.join(FIXTURES_DIR, "tools.json"), "utf8");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(body);
        return;
      }

      const detailMatch = /^\/data\/tools\/([a-z0-9-]+)\.json$/i.exec(reqPath);
      if (detailMatch) {
        const slug = detailMatch[1]!;
        if (missing.has(slug)) {
          res.writeHead(404, { "Content-Type": "text/html" });
          res.end("Not found");
          return;
        }
        try {
          const body = readFileSync(path.join(FIXTURES_DIR, "tools", `${slug}.json`), "utf8");
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(body);
          return;
        } catch {
          res.writeHead(404, { "Content-Type": "text/html" });
          res.end("Not found");
          return;
        }
      }

      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
    };

    if (options.delayMs && options.delayMs > 0) {
      setTimeout(respond, options.delayMs);
    } else {
      respond();
    }
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}
