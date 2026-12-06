/**
 * CP_SCOWrapper.htm: the window the Content Package page opens for each SCO. It takes the API from the page
 * that opened it (var API = opener.API), so a SCO looking up its parents finds it here, then loads the SCO
 * (launchSCO: this.frames[0].location = top.opener.scoToTest). The page has served the package's files at
 * course/<id>/ (sw.js) and gives the URL that opens the SCO's launch line; when no file of the package can
 * stand for the line, it gives the reason instead, and this window shows it.
 */
interface Opener {
  API?: unknown;
  classicCp?: { scoToOpen(): { url: string } | { note: string } | null };
}

const frame = document.getElementById("stagearea") as HTMLIFrameElement;
const opener = window.opener as Opener | null;

function say(text: string): void {
  frame.srcdoc = "<!doctype html><p style=\"font:14px Arial,sans-serif;margin:1em\"></p>";
  frame.addEventListener("load", () => { frame.contentDocument!.querySelector("p")!.textContent = text; }, { once: true });
}

if (opener === null || opener.classicCp === undefined) {
  say("This page must be launched from the Content Package Instructions Page!");
} else {
  (window as unknown as { API: unknown }).API = opener.API;
  const sco = opener.classicCp.scoToOpen();
  if (sco === null) say("There is no SCO selected to test");
  else if ("note" in sco) say(sco.note);
  else frame.src = sco.url;
}
