/**
 * The Claude Desktop extension opens the harness page in the user's browser through a shell command
 * (cmd /c start on Windows). Only this server's own harness URLs may reach it; anything else is refused
 * before a process is started. Accepted URLs are not opened here (that would open a real browser).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openInBrowser, shouldOpenBrowser } from "../mcp/open.ts";

test("only this server's harness URLs are opened", () => {
  const refused = [
    "https://example.com/",
    "http://127.0.0.1:8080/s/0123456789abcdef0123456789abcdef/&calc",
    "http://127.0.0.1:8080/s/0123456789abcdef0123456789abcdef/ & calc",
    "http://127.0.0.1:8080/s/0123456789ABCDEF0123456789ABCDEF/",
    "http://127.0.0.1:8080/s/0123456789abcdef0123456789abcde/",
    "http://localhost:8080/s/0123456789abcdef0123456789abcdef/",
    "http://127.0.0.1:8080/s/0123456789abcdef0123456789abcdef/\n",
    "file:///C:/Windows/System32/calc.exe",
    "",
  ];
  for (const u of refused) assert.equal(openInBrowser(u), false, JSON.stringify(u));
});

test("opening is off unless SCORM12_OPEN_BROWSER=1", () => {
  const before = process.env.SCORM12_OPEN_BROWSER;
  try {
    delete process.env.SCORM12_OPEN_BROWSER;
    assert.equal(shouldOpenBrowser(), false);
    process.env.SCORM12_OPEN_BROWSER = "0";
    assert.equal(shouldOpenBrowser(), false);
    process.env.SCORM12_OPEN_BROWSER = "true";
    assert.equal(shouldOpenBrowser(), false);
    process.env.SCORM12_OPEN_BROWSER = "1";
    assert.equal(shouldOpenBrowser(), true);
  } finally {
    if (before === undefined) delete process.env.SCORM12_OPEN_BROWSER; else process.env.SCORM12_OPEN_BROWSER = before;
  }
});
