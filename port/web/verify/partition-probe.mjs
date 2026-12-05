// Measures Chrome's localStorage partitioning for the separate-origin LMS modes (oracle/lms/README.md,
// "The content on another site"). Usage: node web/verify/partition-probe.mjs (needs Chrome or Edge).
// A: cross-site (lms.test top, cdn.test frame, mapped to 127.0.0.1 by --host-resolver-rules)
// B: same-site, cross-origin (localhost:P top, localhost:Q frame) - the control
// Each variant: a top-level page on the content origin writes "seed"; the LMS page frames the content
// origin, whose frame writes "frame" and opens a popup on the content origin. Every page reports what it
// can read to /report on the probe's server.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const chromePath = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => existsSync(p));
const reports = [];
const page = (body) => `<!doctype html><meta charset="utf-8"><body><script>
const q = new URLSearchParams(location.search);
const ls = (k) => { try { return localStorage.getItem(k); } catch (e) { return "THROWS " + e.name; } };
const report = (o) => fetch(q.get("r") + "/report", { method: "POST", mode: "no-cors", body: JSON.stringify({ who: q.get("who"), origin: location.origin, top: (() => { try { return top.location.origin; } catch { return "cross-origin"; } })(), ...o }) });
${body}
</script>`;
const PAGES = {
  "/seed.html": page(`localStorage.setItem("seed", "from top-level " + location.origin);
    report({ wrote: "seed" }).then(() => { location.href = q.get("next"); });`),
  "/top.html": page(`const f = document.createElement("iframe"); f.src = q.get("frame"); document.body.append(f);
    report({ framing: q.get("frame") });`),
  "/frame.html": page(`localStorage.setItem("frame", "from frame " + location.origin);
    report({ wrote: "frame", seesSeed: ls("seed") }).then(() => { window.open(q.get("popup"), "_blank"); });`),
  "/popup.html": page(`report({ seesSeed: ls("seed"), seesFrame: ls("frame"), opener: !!window.opener }).then(() => fetch(q.get("r") + "/done", { method: "POST", mode: "no-cors" }));`),
};

function serve() {
  return new Promise((resolve) => {
    let done;
    const finished = new Promise((r) => (done = r));
    const s = createServer((req, res) => {
      const u = new URL(req.url, "http://x");
      if (req.method === "POST") {
        let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { if (u.pathname === "/report") reports.push(JSON.parse(b)); if (u.pathname === "/done") done(); res.end(); });
        return;
      }
      const html = PAGES[u.pathname];
      res.writeHead(html ? 200 : 404, { "content-type": "text/html; charset=utf-8" }); res.end(html ?? "");
    }).listen(0, "127.0.0.1", () => resolve({ s, port: s.address().port, finished }));
  });
}

async function variant(name, lmsBase, cdnBase, rep, finished, extraArgs) {
  const enc = encodeURIComponent;
  const popup = `${cdnBase}/popup.html?who=popup&r=${enc(rep)}`;
  const frame = `${cdnBase}/frame.html?who=frame&r=${enc(rep)}&popup=${enc(popup)}`;
  const top = `${lmsBase}/top.html?who=top&r=${enc(rep)}&frame=${enc(frame)}`;
  const seed = `${cdnBase}/seed.html?who=seed&r=${enc(rep)}&next=${enc(top)}`;
  const profile = mkdtempSync(join(tmpdir(), "partition-probe-"));
  const before = reports.length;
  const chrome = spawn(chromePath, ["--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-popup-blocking", ...extraArgs, seed], { stdio: "ignore" });
  const timeout = new Promise((r) => setTimeout(() => r("timeout"), 20000));
  const how = await Promise.race([finished.then(() => "done"), timeout]);
  chrome.kill();
  await new Promise((r) => setTimeout(r, 500));
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
  console.log(`=== ${name} (${how})`);
  for (const r of reports.slice(before)) console.log("  ", JSON.stringify(r));
}

const a = await serve();
const rules = `--host-resolver-rules=MAP lms.test 127.0.0.1, MAP cdn.test 127.0.0.1`;
await variant("A cross-site: lms.test frames cdn.test", `http://lms.test:${a.port}`, `http://cdn.test:${a.port}`, `http://lms.test:${a.port}`, a.finished, [rules]);
a.s.close();
const p = await serve(), q = await serve();
await variant("B same-site control: localhost:P frames localhost:Q", `http://localhost:${p.port}`, `http://localhost:${q.port}`, `http://localhost:${q.port}`, q.finished, []);
p.s.close(); q.s.close();
process.exit(0);
