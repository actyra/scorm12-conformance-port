/**
 * MCP server (stdio transport) for the SCORM 1.2 SCO Run-Time Environment conformance port.
 *
 * Implements the MCP lifecycle and tools methods directly over newline-delimited JSON-RPC 2.0
 * (no SDK dependency). stdout carries protocol messages only; diagnostics go to stderr.
 *
 * Run: node --experimental-strip-types --no-warnings mcp/server.ts
 */
import { createInterface } from "node:readline";
import { TOOLS, callTool } from "./tools.ts";
import { InputError } from "./engine.ts";
import { SessionServer } from "./sessions.ts";

const SERVER_INFO = { name: "scorm12-conformance", title: "SCORM 1.2 Conformance (ADL Test Suite 1.2.7 port)", version: "0.40.0" };
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const LATEST = SUPPORTED_VERSIONS[0];

const INSTRUCTIONS = [
  "Checks SCORM 1.2 course code against a verified TypeScript port of the ADL SCORM 1.2 Conformance Test Suite 1.2.7 (SCO Run-Time Environment test).",
  "Quick checks without a browser: check_value (one element/value), explain_error, run_api_script (an exact call sequence).",
  "Full course test: start_sco_session with the package folder or zip, open the returned harness_url once in a browser tool, go through every path of the course, press End SCO in the harness bar,",
  "then get_sco_log and finish_sco_session. Fix the calls named in the failures and repeat until the verdict is not NON-CONFORMANT.",
  "Package test: check_content_package with the .zip or folder replays the original's Content Package test (manifest, files, meta-data). A package with SCOs gets no verdict until each listed SCO has been through start_sco_session; then call it again with sco_verdict.",
  "check_metadata replays the original's Meta-data test on one meta-data file. These results are the original's own output, replayed; never report them as ADL certification.",
  "Not covered: the LMS test, and paths through the course that were not taken.",
].join(" ");

type Id = string | number;
interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: Id | null;
  method?: string;
  params?: Record<string, unknown>;
}

let negotiated = LATEST;
const sessions = new SessionServer();

function write(msg: unknown): void {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

function log(text: string): void {
  process.stderr.write(`[scorm12-mcp] ${text}\n`);
}

function errorResponse(id: Id | null, code: number, message: string): unknown {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

async function handle(req: JsonRpcRequest): Promise<unknown | undefined> {
  const isRequest = req.id !== undefined && req.id !== null;
  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") {
    return isRequest ? errorResponse(req.id as Id, -32600, "Invalid Request") : undefined;
  }
  if (!isRequest) {
    // Notifications (notifications/initialized, notifications/cancelled, ...) need no reply.
    return undefined;
  }
  const id = req.id as Id;
  const params = req.params ?? {};
  switch (req.method) {
    case "initialize": {
      const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : LATEST;
      negotiated = SUPPORTED_VERSIONS.includes(asked) ? asked : LATEST;
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: negotiated,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: INSTRUCTIONS,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS.map((t) =>
            negotiated === "2024-11-05"
              ? { name: t.name, description: t.description, inputSchema: t.inputSchema }
              : { name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema },
          ),
        },
      };
    case "tools/call": {
      const name = params.name;
      if (typeof name !== "string" || !TOOLS.some((t) => t.name === name)) {
        return errorResponse(id, -32602, `Unknown tool: ${String(name)}`);
      }
      try {
        const r = await callTool(sessions, name, params.arguments);
        // Compact JSON: results are also sent as structuredContent, and clients cap tool output size.
        const text = r.summary + "\n\n" + JSON.stringify(r.data);
        const result: Record<string, unknown> = { content: [{ type: "text", text }], isError: false };
        if (negotiated === "2025-06-18") result.structuredContent = r.data;
        return { jsonrpc: "2.0", id, result };
      } catch (e) {
        const message = e instanceof InputError ? e.message : `internal error: ${e instanceof Error ? e.message : String(e)}`;
        if (!(e instanceof InputError)) log(e instanceof Error ? e.stack ?? e.message : String(e));
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: message }], isError: true } };
      }
    }
    default:
      return errorResponse(id, -32601, `Method not found: ${req.method}`);
  }
}

async function onLine(line: string): Promise<void> {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg: unknown;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    write(errorResponse(null, -32700, "Parse error"));
    return;
  }
  if (Array.isArray(msg)) {
    const replies = (await Promise.all(msg.map((m) => handle(m as JsonRpcRequest)))).filter((r) => r !== undefined);
    if (replies.length) write(replies);
    return;
  }
  const reply = await handle(msg as JsonRpcRequest);
  if (reply !== undefined) write(reply);
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
let chain: Promise<void> = Promise.resolve();
rl.on("line", (line) => {
  // Handle messages in arrival order.
  chain = chain.then(() => onLine(line)).catch((e: unknown) => log(`unhandled: ${String(e)}`));
});
rl.on("close", () => {
  void chain.then(() => sessions.stop()).then(() => process.exit(0));
});
log(`ready (protocol ${LATEST}, also ${SUPPORTED_VERSIONS.slice(1).join(", ")})`);
