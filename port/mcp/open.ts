/**
 * Opens a harness page in the user's default browser. Used when the server runs in Claude Desktop
 * (SCORM12_OPEN_BROWSER=1 in the extension), where the person, not a browser tool, goes through the
 * course. Only harness URLs of this server's own shape are opened, so nothing else can reach the
 * shell command.
 */
import { spawn } from "node:child_process";

const HARNESS_URL = /^http:\/\/127\.0\.0\.1:\d{1,5}\/s\/[0-9a-f]{32}\/$/;

export function openInBrowser(url: string): boolean {
  if (!HARNESS_URL.test(url)) return false;
  const [cmd, args]: [string, string[]] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]]
    : process.platform === "darwin" ? ["open", [url]]
    : ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => { /* no browser launcher: the URL is still in the tool result */ });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

export function shouldOpenBrowser(): boolean {
  return process.env.SCORM12_OPEN_BROWSER === "1";
}
