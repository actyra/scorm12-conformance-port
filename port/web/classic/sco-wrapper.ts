/**
 * The window a classic test page opens for each SCO: CP_SCOWrapper.htm (Content Package test) or
 * SCOWrapper.htm (SCO Run-Time Environment test, opened as sco-wrapper.html?from=sco). Both take the API from
 * the page that opened them (var API = opener.API), so a SCO looking up its parents finds it here, then load
 * the SCO into their first frame. The opener has served the files at course/<id>/ (sw.js) and gives the URL
 * that opens the SCO; when no served file can stand for it, it gives the reason instead, and this window
 * shows it.
 */
interface ScoSource { scoToOpen(): { url: string } | { note: string } | null }
interface Opener {
  API?: unknown;
  classicCp?: ScoSource;
  classicSco?: ScoSource;
}

const frame = document.getElementById("stagearea") as HTMLIFrameElement;
const opener = window.opener as Opener | null;
const fromSco = new URLSearchParams(location.search).get("from") === "sco";
const source = fromSco ? opener?.classicSco : opener?.classicCp;

function say(text: string): void {
  frame.srcdoc = "<!doctype html><p style=\"font:14px Arial,sans-serif;margin:1em\"></p>";
  frame.addEventListener("load", () => { frame.contentDocument!.querySelector("p")!.textContent = text; }, { once: true });
}

if (opener === null || source === undefined) {
  say(fromSco ? "This page must be launched from the SCO Runtime Test Instructions Page!" : "This page must be launched from the Content Package Instructions Page!");
} else {
  (window as unknown as { API: unknown }).API = opener.API;
  const sco = source.scoToOpen();
  if (sco === null) say("There is no SCO selected to test");
  else if ("note" in sco) say(sco.note);
  else frame.src = sco.url;
}
