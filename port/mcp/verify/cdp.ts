/**
 * Headless Chrome (or Edge) driven over the DevTools protocol with Node's built-in WebSocket and a
 * fresh, throw-away profile. No test dependencies.
 *
 * startChrome starts the browser and stops it again; every browser run in the port goes through it. On
 * Windows the process spawned hands the browser on to another process and exits, so killing the spawned
 * process does not stop the browser: the browser is closed over its own DevTools socket (Browser.close), and
 * killed by the PID it reports for itself if it does not stop. A run that ends without stop() (an uncaught
 * error) still kills that PID on exit. Before this, every run on Windows left a headless Chrome and its profile
 * folder behind.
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

/** the browser to run: $CHROME, else the first of the usual install paths that exists */
export function findChrome(): string | undefined {
  return process.env.CHROME ?? CHROME_PATHS.find((p) => existsSync(p));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** one call on the browser's own DevTools socket (not a page's); null when it does not answer within ms */
async function browserCall(port: number, method: string, ms: number): Promise<any> {
  const version = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string };
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  try {
    return await new Promise((ok) => {
      const timer = setTimeout(() => ok(null), ms);
      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id === 1) { clearTimeout(timer); ok(msg.result ?? null); }
      };
      // Browser.close may drop the socket before it answers
      ws.onclose = () => { clearTimeout(timer); ok(null); };
      ws.send(JSON.stringify({ id: 1, method }));
    });
  } finally {
    ws.close();
  }
}

async function answers(port: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1000) });
    return true;
  } catch {
    return false;
  }
}

/** null when the profile is gone, else why it is not */
function removeProfile(profile: string): string | null {
  let why = "it is still there";
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  } catch (e) {
    why = e instanceof Error ? e.message : String(e);
  }
  return existsSync(profile) ? why : null;
}

function killPid(pid: number | undefined): void {
  if (pid === undefined) return;
  try { process.kill(pid); } catch { /* already gone */ }
}

function running(pid: number | undefined): boolean {
  if (pid === undefined) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export interface ChromeProcess {
  /** the DevTools port */
  port: number;
  /** the throw-away profile folder */
  profile: string;
  /** Closes the browser and removes its profile; says so on stderr if either fails. Safe to call twice. */
  stop(): Promise<void>;
}

/** Starts headless Chrome on a fresh profile in the temp folder, named with prefix. */
export async function startChrome(prefix: string, extraArgs: string[] = []): Promise<ChromeProcess> {
  const chromePath = findChrome();
  if (!chromePath) throw new Error("no Chrome or Edge found (set CHROME)");
  const profile = mkdtempSync(join(tmpdir(), prefix));
  const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", ...extraArgs, "about:blank"], { stdio: "ignore" });
  let chromeExit: string | null = null;
  // on Windows the process started can hand the browser on and exit with 0; only a failure exit means a crash
  chrome.on("exit", (code, signal) => { if (code !== 0) chromeExit = `code ${code}, signal ${signal}`; });
  // a cold start on a CI runner has taken over 10 s, so wait 30; stop at once if Chrome fails instead
  let port = 0;
  const f = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 300 && !port; i++) {
    if (existsSync(f)) port = Number(readFileSync(f, "utf8").split("\n")[0]) || 0;
    if (!port && chromeExit) break;
    if (!port) await sleep(100);
  }
  if (!port) {
    chrome.kill();
    await sleep(500);
    removeProfile(profile);
    throw new Error(chromeExit ? `Chrome exited before it was ready (${chromeExit})` : "Chrome did not start within 30 s");
  }

  // the browser's own PID: the process spawned may already have exited (see the header)
  const info = await browserCall(port, "SystemInfo.getProcessInfo", 5000).catch(() => null);
  const browserPid = (info?.processInfo as { type: string; id: number }[] | undefined)?.find((p) => p.type === "browser")?.id;

  let stopped = false;
  // a run that ends without stop(): kill the browser before Node exits (only synchronous work runs here)
  const onExit = (): void => {
    killPid(browserPid);
    chrome.kill();
    removeProfile(profile);
  };
  process.on("exit", onExit);

  return {
    port,
    profile,
    async stop() {
      if (stopped) return;
      stopped = true;
      process.off("exit", onExit);
      await browserCall(port, "Browser.close", 5000).catch(() => null);
      // DevTools goes quiet before the browser has finished writing its profile: wait for the process itself
      const gone = () => !running(browserPid);
      for (let i = 0; i < 100 && !gone(); i++) await sleep(100);
      if (!gone() || (await answers(port))) {
        killPid(browserPid);
        chrome.kill();
        for (let i = 0; i < 50 && (!gone() || (await answers(port))); i++) await sleep(100);
        if (!gone() || (await answers(port))) console.error(`warning: headless Chrome (PID ${browserPid ?? "unknown"}, DevTools port ${port}) did not stop`);
      }
      const left = removeProfile(profile);
      if (left !== null) console.error(`warning: could not remove the browser profile ${profile}: ${left}`);
    },
  };
}

export interface Browser {
  cdp(method: string, params?: Record<string, unknown>): Promise<any>;
  js<T = unknown>(expr: string): Promise<T>;
  until<T>(expr: string, what: string, ms?: number): Promise<T>;
  /** Every URL the page requested since launch. */
  requests: string[];
  close(): Promise<void>;
}

/** startChrome, connected to its one page */
export async function launchChrome(): Promise<Browser> {
  const chrome = await startChrome("scorm12-cdp-");
  const targets = (await (await fetch(`http://127.0.0.1:${chrome.port}/json/list`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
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
      await sleep(100);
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
      await chrome.stop();
    },
  };
}
