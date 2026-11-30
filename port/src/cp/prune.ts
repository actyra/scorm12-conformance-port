/**
 * org.adl.parsers.dom.ADLDOMParser.pruneTree(Node, boolean), ported exactly. It runs on the first
 * (non-validating) parse and removes extensions before the document is serialized and validated.
 *
 * Quirks kept as written:
 *   - attributes: a foreign-namespace attribute is removed and the count shrinks, but the index is not
 *     stepped back, so the attribute that slides into its place is never examined
 *   - children: a foreign-namespace child is removed with `continue` and no index step back, so the
 *     next sibling is skipped (kept even if it is foreign, whitespace or a comment)
 *   - whitespace-only text (and CDATA) and comments are removed; processing instructions stay
 *   - inside <lom> (matched by local name, case-sensitively) nothing below lom's own children is pruned;
 *     lom's attributes and direct children are still checked, because the flag flips after those loops
 *   - entity references are kept, and pruned inside with the same flag
 *
 * Returns true if anything foreign was removed (the original's extensionFound).
 */
import { COMMENT_NODE, ELEMENT_NODE, ENTITY_REFERENCE_NODE, NS, TEXT_NODE, CDATA_SECTION_NODE, namespaceOf, type Parent, type XNode } from "./dom.ts";

const ALLOWED = new Set<string>([NS.CP, NS.MD, NS.XML, NS.ADL, NS.XMLNS, NS.XSI]);

export function pruneTree(node: XNode, pruning: boolean): boolean {
  let found = false;
  if (node.nodeType === ELEMENT_NODE) {
    const attrs = node.attributes;
    let n2 = attrs.length;
    for (let i = 0; i < n2; i++) {
      const attr = attrs[i]!;
      const ns = attr.namespaceURI;
      if (ns === null || ALLOWED.has(ns) || !pruning) continue;
      found = true;
      node.removeAttribute(attr.name);
      --n2;
    }
    found = pruneChildren(node, pruning) || found;
    if (node.localName === "lom") pruning = false;
    for (const c of [...node.children]) found = pruneTree(c, pruning) || found;
  } else if (node.nodeType === ENTITY_REFERENCE_NODE) {
    for (const c of [...node.children]) found = pruneTree(c, pruning) || found;
  }
  return found;
}

function pruneChildren(node: Parent, pruning: boolean): boolean {
  let found = false;
  const list = node.children;
  for (let n = 0; n < list.length; ++n) {
    const child = list[n]!;
    const ns = namespaceOf(child);
    if (!(ns === null || ALLOWED.has(ns) || !pruning)) {
      found = true;
      remove(node, child);
      continue;
    }
    if (child.nodeType === TEXT_NODE || child.nodeType === CDATA_SECTION_NODE) {
      // TextImpl.isIgnorableWhitespace() is false here: the first parse has no grammar to mark it
      if (javaTrimmedEmpty(child.value)) {
        remove(node, child);
        --n;
      }
      continue;
    }
    if (child.nodeType !== COMMENT_NODE) continue;
    remove(node, child);
    --n;
  }
  return found;
}

/** String.trim().length() == 0: every char is <= U+0020. */
function javaTrimmedEmpty(s: string): boolean {
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 0x20) return false;
  return true;
}

function remove(parent: Parent, child: XNode): void {
  const i = parent.children.indexOf(child);
  if (i >= 0) parent.children.splice(i, 1);
  child.parent = null;
}
