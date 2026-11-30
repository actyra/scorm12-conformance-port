/**
 * Loopback HTTP server for SCO test sessions.
 *   GET  /s/<id>/            harness page (top window; holds window.API)
 *   GET  /s/<id>/pkg/<path>  the course's files, served from the package root
 *   POST /s/<id>/events      harness event stream (JSON array, sequence-numbered)
 *   GET  /m/<path>.ts        port modules (src/ and mcp/harness/) with types stripped
 * Binds 127.0.0.1 only. Session ids are random; paths are confined to their roots.
 */
import { createServer, type IncomingMessage, type ServerResponse, type Server } from "node:http";
import { readFileSync, existsSync, statSync, rmSync } from "node:fs";
import { join, resolve, sep, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import * as nodeModule from "node:module";
import { openPackage, type OpenedPackage } from "./package.ts";
import { learnerValues, type Learner, type LogLine, LOG_KIND } from "./engine.ts";

const PORT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MODULE_ROOTS = [join(PORT_ROOT, "src"), join(PORT_ROOT, "mcp", "harness")];
/**
 * Run from source (.ts, Node strips the types) or compiled (.js, the Claude Desktop bundle). The
 * harness modules are served in the same form: compiled files as they are, sources with their types
 * stripped by node:module, which only Node 22.13+ has (hence the namespace import).
 */
const COMPILED = fileURLToPath(import.meta.url).endsWith(".js");
const MODULE_EXT = COMPILED ? ".js" : ".ts";
const MAX_EVENT_BODY = 16 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".xsd": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".vtt": "text/vtt",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
  ".swf": "application/x-shockwave-flash",
};

export interface CallEvent {
  seq: number;
  kind: "call";
  method: string;
  args: unknown[];
  returned: string | null;
  threw: string | null;
  errorCode: string;
  log: { type: string; message: string }[];
  verdict?: string | null;
}
export type HarnessEvent =
  | CallEvent
  | { seq: number; kind: "log"; type: string; message: string }
  | { seq: number; kind: "launch"; url: string }
  | { seq: number; kind: "terminate"; code: string }
  /** The SCO frame was unloaded by End SCO (the original's Complete Test: scoWin.close()). */
  | { seq: number; kind: "sco-ended" };

export interface Session {
  id: string;
  pkg: OpenedPackage;
  learner: Learner;
  timeoutSeconds: string;
  createdAt: string;
  events: Map<number, HarnessEvent>;
  lastEventAt: string | null;
  /** Date.now() of the last accepted event batch (0 = none yet). */
  lastEventMs: number;
  closed: boolean;
  workDir: string | null;
  /** Run id of the one harness page load this session accepts events from. */
  runId: string | null;
  /** Harness page loads; a session is one run, so loads after the first are refused. */
  pageLoads: number;
  /** Event batches refused because they came from another page load. */
  rejectedBatches: number;
}

function inside(root: string, target: string): boolean {
  const r = resolve(root);
  const t = resolve(target);
  return t === r || t.startsWith(r + sep);
}

function send(res: ServerResponse, status: number, type: string, body: string | Buffer): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

function harnessHtml(s: Session, launchUrl: string): string {
  const cfg = {
    sessionId: s.id,
    eventsUrl: `/s/${s.id}/events`,
    launchUrl,
    timeoutSeconds: s.timeoutSeconds,
    learner: learnerValues(s.learner),
  };
  const json = JSON.stringify(cfg).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>SCORM 1.2 SCO test (port)</title>
<style>
  html, body { height: 100%; margin: 0; }
  body { display: flex; flex-direction: column; font: 13px/1.4 "Segoe UI", Arial, sans-serif; background: #f3f5f8; color: #1b2230; }
  #bar { padding: 6px 12px; border-bottom: 1px solid #cfd6e0; display: flex; gap: 12px; flex-wrap: wrap; }
  #bar strong { color: #2c5b86; }
  #bar span { flex: 1; }
  #end-sco { font: inherit; padding: 2px 10px; }
  #sco { flex: 1; width: 100%; border: 0; background: #fff; }
</style>
</head>
<body>
<div id="bar"><strong>SCORM 1.2 SCO Run-Time Environment test (TypeScript port of ADL Test Suite 1.2.7)</strong><span id="status">loading</span><button id="end-sco" type="button" title="Unloads the SCO, like the original suite's Complete Test button. Courses that call LMSFinish when unloaded need this before the verdict.">End SCO</button></div>
<iframe id="sco" name="sco" title="SCO under test" src="about:blank"></iframe>
<script type="application/json" id="harness-config">${json}</script>
<script type="module" src="/m/mcp/harness/harness${MODULE_EXT}"></script>
</body>
</html>`;
}

export class SessionServer {
  private server: Server | null = null;
  private port = 0;
  private readonly sessions = new Map<string, Session>();
  private readonly moduleCache = new Map<string, string>();

  async start(): Promise<number> {
    if (this.server) return this.port;
    const requested = Number(process.env.SCORM12_MCP_PORT ?? "0");
    const server = createServer((req, res) => {
      this.handle(req, res).catch((e: unknown) => {
        process.stderr.write(`[scorm12-mcp] request error: ${e instanceof Error ? e.stack : String(e)}\n`);
        if (!res.headersSent) send(res, 500, "text/plain", "internal error");
      });
    });
    await new Promise<void>((ok, fail) => {
      server.once("error", fail);
      server.listen(requested, "127.0.0.1", () => ok());
    });
    const addr = server.address();
    this.port = typeof addr === "object" && addr ? addr.port : requested;
    this.server = server;
    return this.port;
  }

  async stop(): Promise<void> {
    for (const s of this.sessions.values()) this.cleanup(s);
    if (this.server) await new Promise<void>((ok) => this.server!.close(() => ok()));
    this.server = null;
  }

  private cleanup(s: Session): void {
    if (s.workDir) {
      try { rmSync(s.workDir, { recursive: true, force: true }); } catch { /* best effort */ }
    }
  }

  baseUrl(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async createSession(packagePath: string, learner: Learner, timeoutSeconds: string, launchOverride?: string): Promise<{ session: Session; harnessUrl: string }> {
    await this.start();
    const id = randomUUID().replace(/-/g, "");
    const workDir = join(tmpdir(), "scorm12-mcp", id);
    const pkg = openPackage(packagePath, workDir, launchOverride);
    const session: Session = {
      id,
      pkg,
      learner,
      timeoutSeconds,
      createdAt: new Date().toISOString(),
      events: new Map(),
      lastEventAt: null,
      lastEventMs: 0,
      runId: null,
      pageLoads: 0,
      rejectedBatches: 0,
      closed: false,
      workDir: pkg.extracted ? workDir : null,
    };
    this.sessions.set(id, session);
    return { session, harnessUrl: `${this.baseUrl()}/s/${id}/` };
  }

  get(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  close(id: string): Session | undefined {
    const s = this.sessions.get(id);
    if (s) s.closed = true;
    return s;
  }

  /** Events received but not yet usable because an earlier sequence number is still missing. */
  inFlight(s: Session): number {
    return s.events.size - this.orderedEvents(s).length;
  }

  /**
   * Waits until the harness has gone quiet: no sequence gaps and no new batch for quietMs.
   * The harness flushes on setTimeout(0) + fetch, so a verdict snapshot taken right after a click
   * could otherwise miss an LMSFinish that is still in flight. Gives up after maxMs.
   */
  async waitForQuiet(s: Session, quietMs = 1500, maxMs = 10000): Promise<{ settled: boolean; waitedMs: number }> {
    const started = Date.now();
    for (;;) {
      const now = Date.now();
      const quiet = now - s.lastEventMs >= quietMs && now - started >= Math.min(quietMs, 300);
      if (quiet && this.inFlight(s) === 0) return { settled: true, waitedMs: now - started };
      if (now - started >= maxMs) return { settled: false, waitedMs: now - started };
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  /** Events in sequence order, stopping at the first gap (a batch still in flight). */
  orderedEvents(s: Session): HarnessEvent[] {
    const out: HarnessEvent[] = [];
    for (let i = 0; s.events.has(i); i++) out.push(s.events.get(i)!);
    return out;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const path = url.pathname;

    if (req.method === "GET" && path.startsWith("/m/") && path.endsWith(MODULE_EXT)) {
      const rel = decodeURIComponent(path.slice(3));
      const file = resolve(PORT_ROOT, rel);
      if (!MODULE_ROOTS.some((r) => inside(r, file)) || !existsSync(file)) return send(res, 404, "text/plain", "not found");
      let js = this.moduleCache.get(file);
      if (js === undefined) {
        const source = readFileSync(file, "utf8");
        if (COMPILED) js = source;
        else {
          const strip = (nodeModule as { stripTypeScriptTypes?: (code: string, o: { mode: "strip" }) => string }).stripTypeScriptTypes;
          if (!strip) return send(res, 500, "text/plain", "this Node has no stripTypeScriptTypes: run the compiled server (npm run build:mcpb) or Node 22.13+");
          js = strip(source, { mode: "strip" });
        }
        this.moduleCache.set(file, js);
      }
      return send(res, 200, "text/javascript; charset=utf-8", js);
    }

    if (path === "/favicon.ico") {
      res.writeHead(204, { "cache-control": "max-age=86400" });
      res.end();
      return;
    }

    const m = /^\/s\/([0-9a-f]{32})(\/.*)?$/.exec(path);
    if (!m) return send(res, 404, "text/plain", "not found");
    const s = this.sessions.get(m[1]);
    if (!s) return send(res, 404, "text/plain", "unknown session");
    const sub = m[2] ?? "/";

    if (req.method === "GET" && sub === "/") {
      if (s.pkg.launch === null) return send(res, 409, "text/plain", "this session has no launch file; see start_sco_session notes");
      s.pageLoads++;
      if (s.pageLoads > 1) {
        return send(
          res,
          409,
          "text/html; charset=utf-8",
          `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Session already run</title></head><body style="font:14px sans-serif;margin:2em">
<h1>This test session was already opened</h1>
<p>A session records exactly one run of the course. This page was loaded again (a reload, a second visit, or the course navigating the top window), so it was not started, to keep the first run's record intact.</p>
<p>To test again, call <code>start_sco_session</code> for a new session and open its harness URL. The first run's record is still available from <code>get_sco_log</code> and <code>finish_sco_session</code>.</p>
</body></html>`,
        );
      }
      const launchPath = s.pkg.launch.replace(/\\/g, "/");
      let launchUrl: string;
      try { launchUrl = "pkg/" + encodeURI(decodeURI(launchPath)); } catch { launchUrl = "pkg/" + encodeURI(launchPath); }
      return send(res, 200, "text/html; charset=utf-8", harnessHtml(s, launchUrl));
    }

    if (req.method === "POST" && sub === "/events") {
      if (s.closed) return send(res, 410, "text/plain", "session closed");
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > MAX_EVENT_BODY) return send(res, 413, "text/plain", "too large");
        chunks.push(c as Buffer);
      }
      let body: { runId?: unknown; events?: unknown };
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(res, 400, "text/plain", "bad JSON"); }
      if (typeof body?.runId !== "string" || !Array.isArray(body.events)) return send(res, 400, "text/plain", "expected {runId, events[]}");
      if (s.runId === null) s.runId = body.runId;
      else if (s.runId !== body.runId) {
        s.rejectedBatches++;
        return send(res, 409, "text/plain", "this session already has a run from another page load; start a new session");
      }
      for (const e of body.events as HarnessEvent[]) if (typeof e?.seq === "number" && Number.isInteger(e.seq) && e.seq >= 0) s.events.set(e.seq, e);
      s.lastEventAt = new Date().toISOString();
      s.lastEventMs = Date.now();
      return send(res, 204, "text/plain", "");
    }

    if (req.method === "GET" && sub.startsWith("/pkg/")) {
      let rel: string;
      try { rel = decodeURIComponent(sub.slice(5)); } catch { return send(res, 400, "text/plain", "bad path"); }
      const file = resolve(s.pkg.root, rel);
      if (!inside(s.pkg.root, file) || !existsSync(file) || !statSync(file).isFile()) return send(res, 404, "text/plain", "not found");
      const type = CONTENT_TYPES[extname(file).toLowerCase()] ?? "application/octet-stream";
      return send(res, 200, type, readFileSync(file));
    }

    return send(res, 404, "text/plain", "not found");
  }
}

export function logLine(l: { type: string; message: string }): LogLine {
  return { type: l.type, kind: LOG_KIND[l.type] ?? "other", message: l.message };
}
