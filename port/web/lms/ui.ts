/**
 * Small page helpers shared by the SCO bar and the test console: a modal dialog (never alert() or confirm()),
 * a file download and a file pick. Each takes the document it works in.
 */

/** shows a modal message; resolves with the label of the button pressed */
export function showDialog(doc: Document, title: string, message: string, buttons: readonly string[] = ["Close"]): Promise<string> {
  return new Promise((resolve) => {
    const dlg = doc.createElement("dialog");
    dlg.setAttribute("aria-labelledby", "lmsrte-dialog-title");
    dlg.style.cssText = "max-width:34rem;border:1px solid #555;border-radius:6px;padding:1rem 1.25rem;font:15px/1.45 system-ui,sans-serif;color:#111;background:#fff";
    const h = doc.createElement("h2");
    h.id = "lmsrte-dialog-title";
    h.textContent = title;
    h.style.cssText = "font-size:1.05rem;margin:0 0 .5rem";
    const p = doc.createElement("p");
    p.textContent = message;
    p.style.cssText = "margin:0 0 1rem;white-space:pre-wrap";
    const row = doc.createElement("div");
    row.style.cssText = "display:flex;gap:.5rem;justify-content:flex-end";
    for (const label of buttons) {
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText = "font:inherit;padding:.3rem .9rem;cursor:pointer";
      b.addEventListener("click", () => {
        dlg.close();
        dlg.remove();
        resolve(label);
      });
      row.append(b);
    }
    dlg.addEventListener("cancel", () => {
      dlg.remove();
      resolve("");
    });
    dlg.append(h, p, row);
    doc.body.append(dlg);
    dlg.showModal();
  });
}

/** offers text as a file download */
export function downloadText(doc: Document, name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = doc.createElement("a");
  a.href = url;
  a.download = name;
  a.style.display = "none";
  doc.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** lets the person pick one file; resolves with its text, or null if none was picked */
export function pickTextFile(doc: Document, accept: string): Promise<string | null> {
  return new Promise((resolve) => {
    const input = doc.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.style.display = "none";
    input.addEventListener("change", () => {
      const f = input.files?.[0];
      input.remove();
      if (f === undefined) resolve(null);
      else f.text().then(resolve, () => resolve(null));
    });
    input.addEventListener("cancel", () => {
      input.remove();
      resolve(null);
    });
    doc.body.append(input);
    input.click();
  });
}

/** the name the session file is saved under */
export function sessionFileName(d: Date): string {
  const p = (n: number): string => String(n).padStart(2, "0");
  return `lmsrte-session-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
}

/** the window name the console opens under, so a second click finds the open console instead of starting another */
export const CONSOLE_WINDOW_NAME = "scorm12-lms-rte-console";
