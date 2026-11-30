/**
 * Loopback-only collector for the live-oracle SCO. Accepts one urlencoded POST /result with a
 * "payload" field (the JSON record built by live-sco.htm), writes it to the given file, and exits.
 *
 * Usage: node --experimental-strip-types oracle/live/collect.ts <outFile> [port]
 */
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";

const outFile = process.argv[2];
const port = Number(process.argv[3] ?? "8765");
if (!outFile) {
  console.error("usage: collect.ts <outFile> [port]");
  process.exit(2);
}

const server = createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/result") {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
    return;
  }
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    const body = Buffer.concat(chunks).toString("utf8");
    const payload = new URLSearchParams(body).get("payload");
    if (payload === null) {
      res.writeHead(400, { "content-type": "text/plain" });
      res.end("missing payload");
      return;
    }
    JSON.parse(payload); // refuse to save anything that is not the expected JSON record
    writeFileSync(outFile, payload, "utf8");
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("saved");
    console.log(`saved ${payload.length} chars to ${outFile}`);
    server.close();
  });
});
server.listen(port, "127.0.0.1", () => console.log(`collector listening on http://127.0.0.1:${port}/result`));
