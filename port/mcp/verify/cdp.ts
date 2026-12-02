/**
 * Headless Chrome (or Edge) driven over the DevTools protocol with Node's built-in WebSocket and a
 * fresh, throw-away profile. No test dependencies.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const CHROME_PATHS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

export interface Browser {
  cdp(method: string, params?: Record<string, unknown>): Promise<any>;
  js<T = unknown>(expr: string): Promise<T>;
  until<T>(expr: string, what: string, ms?: number): Promise<T>;
  /** Every URL the page requested since launch. */
  requests: string[];
  close(): Promise<void>;
}

export async function launchChrome(): Promise<Browser> {
  const chromePath = process.env.CHROME ?? CHROME_PATHS.find((p) => existsSync(p));
  if (!chromePath) throw new Error("no Chrome or Edge found (set CHROME)");
  const profile = mkdtempSync(join(tmpdir(), "scorm12-cdp-"));
  const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "about:blank"], { stdio: "ignore" });
  let chromeExit: string | null = null;
  // on Windows the process started can hand the browser on and exit with 0; only a failure exit means a crash
  chrome.on("exit", (code, signal) => { if (code !== 0) chromeExit = `code ${code}, signal ${signal}`; });
  // a cold start on a CI runner has taken over 10 s, so wait 30; stop at once if Chrome fails instead
  let port = 0;
  for (let i = 0; i < 300 && !port; i++) {
    const f = join(profile, "DevToolsActivePort");
    if (existsSync(f)) port = Number(readFileSync(f, "utf8").split("\n")[0]) || 0;
    if (!port && chromeExit) throw new Error(`Chrome exited before it was ready (${chromeExit})`);
    if (!port) await new Promise((r) => setTimeout(r, 100));
  }
  if (!port) throw new Error("Chrome did not start within 30 s");
  const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
  const ws = new WebSocket(targets.find((t) => t.type === "page")!.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let nextId = 1;
  const waiting = new Map<number, { ok: (v: any) => void; fail: (e: Error) => void }>();
  const requests: string[] = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && waiting.has(msg.id)) {
      const w = waiting.get(msg.id)!;
      waiting.delete(msg.id);
      if (msg.error) w.fail(new Error(JSON.stringify(msg.error))); else w.ok(msg.result);
    } else if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
  };
  const cdp = (method: string, params: Record<string, unknown> = {}): Promise<any> => {
    const id = nextId++;
    ws.send(JSON.stringify({ id, method, params }));
    return new Promise((ok, fail) => waiting.set(id, { ok, fail }));
  };
  const js = async <T = unknown>(expr: string): Promise<T> => {
    const r = await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`page error in ${expr}: ${JSON.stringify(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)}`);
    return r.result.value as T;
  };
  const until = async <T>(expr: string, what: string, ms = 60000): Promise<T> => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await js<T>(expr).catch(() => null);
      if (v) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`timed out waiting for ${what}`);
  };
  await cdp("Page.enable");
  await cdp("Network.enable");
  await cdp("Network.setCacheDisabled", { cacheDisabled: true });
  return {
    cdp, js, until, requests,
    async close() {
      ws.close();
      chrome.kill();
      await new Promise((r) => setTimeout(r, 500));
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
    },
  };
}
