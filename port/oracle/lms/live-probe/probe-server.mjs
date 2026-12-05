// Loopback server for the LMS live probe: answers /ping (as the LMS bridge would) and saves the page's report.
// Usage: node probe-server.mjs <report.json> <port>
import { createServer } from "node:http";
import { writeFileSync } from "node:fs";

const [reportPath, portArg] = process.argv.slice(2);
const pings = [];
const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const cors = { "access-control-allow-origin": "*", "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };
    pings.push({ method: req.method, url: req.url, origin: req.headers.origin ?? null, body: body.slice(0, 200) });
    if (req.url === "/ping") { res.writeHead(200, cors).end("pong:" + body); return; }
    if (req.url === "/report") {
      writeFileSync(reportPath, JSON.stringify({ report: body, requests: pings }, null, 1));
      res.writeHead(200, cors).end("saved");
      console.log("report saved");
      setTimeout(() => process.exit(0), 200);
      return;
    }
    res.writeHead(404, cors).end("not found");
  });
});
server.listen(Number(portArg), "127.0.0.1", () => console.log(`listening on 127.0.0.1:${portArg}`));
// gives up after 30 minutes: Java asks before it runs the applet, and someone has to answer
setTimeout(() => { writeFileSync(reportPath, JSON.stringify({ report: null, timedOut: true, requests: pings }, null, 1)); process.exit(1); }, 1800000);
