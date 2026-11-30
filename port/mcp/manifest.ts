/**
 * Reads imsmanifest.xml and finds the SCO launch file, the way an LMS would.
 *
 * Has no Node imports, so the MCP server (package.ts) and the in-browser checker (web/) share it.
 * This is NOT the Content Package conformance test (not ported yet).
 */

export interface ScoResource {
  identifier: string;
  href: string;
  /** True when the default organization's first item points at this resource. */
  firstItem: boolean;
}

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(tag)) !== null) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? "";
  return out;
}

function localAttr(a: Record<string, string>, local: string): string | undefined {
  for (const [k, v] of Object.entries(a)) if (k === local || k.endsWith(":" + local)) return v;
  return undefined;
}

function decodeEntities(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_m, e: string) => {
    const l = e.toLowerCase();
    if (l === "amp") return "&";
    if (l === "lt") return "<";
    if (l === "gt") return ">";
    if (l === "quot") return '"';
    if (l === "apos") return "'";
    return String.fromCodePoint(l.startsWith("#x") ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
  });
}

/** Finds SCO resources and the launch href (default organization's first item wins). */
export function readManifest(xml: string): { schemaVersion: string | null; scos: ScoResource[]; launch: string | null; notes: string[] } {
  const notes: string[] = [];
  const text = xml.replace(/<!--[\s\S]*?-->/g, "");
  const sv = /<(?:[\w-]+:)?schemaversion\s*>([^<]*)</i.exec(text);
  const schemaVersion = sv ? sv[1].trim() : null;

  const orgsTag = /<(?:[\w-]+:)?organizations\b[^>]*>/i.exec(text);
  const defaultOrg = orgsTag ? localAttr(attrs(orgsTag[0]), "default") : undefined;
  let firstRef: string | undefined;
  const orgRe = /<(?:[\w-]+:)?organization\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?organization\s*>/gi;
  let om: RegExpExecArray | null;
  while ((om = orgRe.exec(text)) !== null) {
    const id = localAttr(attrs(om[1]), "identifier");
    if (defaultOrg !== undefined && id !== defaultOrg) continue;
    const itemRe = /<(?:[\w-]+:)?item\b([^>]*)>/gi;
    let im: RegExpExecArray | null;
    while ((im = itemRe.exec(om[2])) !== null) {
      const ref = localAttr(attrs(im[1]), "identifierref");
      if (ref) { firstRef = ref; break; }
    }
    break;
  }

  const resourcesTag = /<(?:[\w-]+:)?resources\b[^>]*>/i.exec(text);
  const resourcesBase = resourcesTag ? localAttr(attrs(resourcesTag[0]), "base") ?? "" : "";
  const scos: ScoResource[] = [];
  const resRe = /<(?:[\w-]+:)?resource\b([^>]*)>/gi;
  let rm: RegExpExecArray | null;
  while ((rm = resRe.exec(text)) !== null) {
    const a = attrs(rm[1]);
    const type = localAttr(a, "scormtype");
    if (!type || type.toLowerCase() !== "sco") continue;
    const identifier = localAttr(a, "identifier") ?? "";
    const href = localAttr(a, "href");
    if (!href) { notes.push(`SCO resource "${identifier}" has no href`); continue; }
    const base = localAttr(a, "base") ?? "";
    scos.push({ identifier, href: decodeEntities(resourcesBase + base + href), firstItem: identifier === firstRef });
  }
  if (scos.length === 0) notes.push('no <resource> with adlcp:scormtype="sco" was found');
  const pick = scos.find((s) => s.firstItem) ?? scos[0];
  if (pick && !pick.firstItem) notes.push("the default organization's first item does not reference a SCO; using the first SCO resource");
  return { schemaVersion, scos, launch: pick ? pick.href : null, notes };
}
