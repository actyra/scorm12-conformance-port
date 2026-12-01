/**
 * Builds the Claude Desktop extension: port/dist/scorm12-conformance-<version>.mcpb.
 *
 *   dist/mcpb/manifest.json         MCPB manifest (tools listed from the server's own definitions)
 *   dist/mcpb/server/mcp/...        the MCP server compiled to plain JavaScript (tsc -p tsconfig.mcpb.json)
 *   dist/mcpb/server/src/...        the ported suite, compiled
 *   dist/mcpb/server/package.json   {"type":"module"} so Node loads the .js files as ES modules
 *   dist/mcpb/icon.png, LICENSE, NOTICE, README.md
 *
 * No runtime dependencies: the server uses only Node built-ins. The extension sets
 * SCORM12_OPEN_BROWSER=1 so start_sco_session opens the test page in the user's own browser.
 * Fails if any emitted file still imports a .ts file. Prints the SHA-256 of the bundle.
 * Usage: node --experimental-strip-types --no-warnings scripts/build-mcpb.ts
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync, copyFileSync, mkdirSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { TOOLS } from "../mcp/tools.ts";

const port = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(port, "..");
const out = join(port, "dist", "mcpb");
const pkg = JSON.parse(readFileSync(join(port, "package.json"), "utf8"));
const version: string = pkg.version;

rmSync(out, { recursive: true, force: true });
const tsc = join(port, "node_modules", "typescript", "bin", "tsc");
execFileSync(process.execPath, [existsSync(tsc) ? tsc : join(port, "node_modules", ".bin", "tsc"), "-p", join(port, "tsconfig.mcpb.json")], { stdio: "inherit" });
writeFileSync(join(out, "server", "package.json"), JSON.stringify({ type: "module", private: true }, null, 2) + "\n");
copyFileSync(join(port, "web", "icons", "icon-512.png"), join(out, "icon.png"));
copyFileSync(join(repo, "LICENSE"), join(out, "LICENSE"));
copyFileSync(join(repo, "NOTICE"), join(out, "NOTICE"));
writeFileSync(join(out, "README.md"), `# SCORM 1.2 Conformance (Claude Desktop extension)

Runs the SCO Run-Time Environment test of the ADL SCORM 1.2 Conformance Test Suite 1.2.7 on a course,
using the TypeScript port at https://github.com/actyra/scorm12-conformance-port (version ${version}).

Ask Claude to check a course and give it the path of the course .zip or folder. The test page opens in
your browser: go through the course, press End SCO in the bar at the top, then tell Claude you are done.
Claude reads the verdict and every failed call from the extension.

Claude can also check a package's zip or folder (the suite's Content Package test, meta-data included) and a
single meta-data file (the Meta-data test). It reports what the original suite prints, never a verdict of its own,
and a package with SCOs gets its verdict only after each SCO has been through the run-time test.

The LMS test is not ported.

Contact: hello@actyra.com, +1 (407) 222-5432, https://actyra.com
`);

const manifest = {
  manifest_version: "0.3",
  name: "scorm12-conformance",
  display_name: "SCORM 1.2 Conformance Checker",
  version,
  description: "Checks a SCORM 1.2 course with the ported ADL SCO Run-Time Environment conformance test.",
  long_description:
    "Runs the SCO Run-Time Environment test of the ADL SCORM 1.2 Conformance Test Suite 1.2.7, ported to TypeScript and " +
    "verified call by call against the original. Give Claude a course .zip or folder: the course opens in your browser, " +
    "you go through it, and Claude gets the verdict and every failed API call with the original suite's messages. " +
    "It also replays the suite's Content Package and Meta-data tests on a package or meta-data file and returns the original's own output. " +
    "Runs entirely on your computer. The LMS test is not ported.",
  author: { name: "Actyra", email: "hello@actyra.com", url: "https://actyra.com" },
  repository: { type: "git", url: "https://github.com/actyra/scorm12-conformance-port" },
  homepage: "https://github.com/actyra/scorm12-conformance-port",
  documentation: "https://github.com/actyra/scorm12-conformance-port/blob/main/port/mcp/README.md",
  support: "https://github.com/actyra/scorm12-conformance-port/issues",
  icon: "icon.png",
  license: "MIT",
  keywords: ["scorm", "scorm 1.2", "elearning", "conformance", "lms"],
  server: {
    type: "node",
    entry_point: "server/mcp/server.js",
    mcp_config: {
      command: "node",
      args: ["${__dirname}/server/mcp/server.js"],
      env: { SCORM12_OPEN_BROWSER: "1" },
    },
  },
  tools: TOOLS.map((t) => ({ name: t.name, description: t.description.split(/(?<=\.)\s/)[0] })),
  compatibility: {
    platforms: ["win32", "darwin", "linux"],
    runtimes: { node: ">=22.0.0" },
  },
};
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const problems: string[] = [];
const files = walk(out);
for (const f of files.filter((f) => f.endsWith(".js"))) {
  const js = readFileSync(f, "utf8");
  if (/\bfrom\s+["'][^"']+\.ts["']|import\(\s*["'][^"']+\.ts["']\s*\)/.test(js)) problems.push(`${relative(out, f)} imports a .ts file`);
}
if (!existsSync(join(out, "server", "mcp", "server.js"))) problems.push("server/mcp/server.js not emitted");
if (!existsSync(join(out, "server", "mcp", "harness", "harness.js"))) problems.push("server/mcp/harness/harness.js not emitted");
if (problems.length) {
  console.error("build-mcpb: FAILED\n  " + problems.join("\n  "));
  process.exit(1);
}

const bundle = join(port, "dist", `scorm12-conformance-${version}.mcpb`);
for (const old of readdirSync(join(port, "dist")).filter((n) => /^scorm12-conformance-.*\.mcpb(\.sha256)?$/.test(n))) rmSync(join(port, "dist", old));
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const run = (args: string[]) => execFileSync(npx, args, { cwd: port, stdio: "inherit", shell: process.platform === "win32" });
run(["-y", "@anthropic-ai/mcpb@2.1.2", "validate", join(out, "manifest.json")]);
run(["-y", "@anthropic-ai/mcpb@2.1.2", "pack", out, bundle]);
const sha = createHash("sha256").update(readFileSync(bundle)).digest("hex");
writeFileSync(bundle + ".sha256", `${sha}  ${relative(join(port, "dist"), bundle)}\n`);
console.log(`build-mcpb: ${relative(port, bundle)}, ${files.length} files, sha256 ${sha}`);
