/**
 * Which two file names Windows (NTFS, through java.io on Java 8) takes for the same file.
 *
 * NTFS compares names one UTF-16 unit at a time through the volume's upcase table. That table is not
 * JavaScript's case mapping in either direction. The pif probes (oracle/cp-pif-corpus.ts, "px-fold-"
 * cases, recorded 2026-12-01) showed Windows keeping apart pairs that toLowerCase() joins (Kelvin sign and
 * "k", Ohm sign and omega, Georgian Mkhedruli and Mtavruli, Cherokee, Deseret) and pairs that a per-unit
 * toUpperCase() joins (final and medial sigma, dotless i and "i", long s and "s"), while joining every
 * ASCII letter and every Latin-1 letter with its capital (all 30 pairs probed).
 *
 * So two keys:
 *   - winNameKey: folds exactly what was probed to fold (ASCII and Latin-1 letters); nothing else
 *   - looseNameKey: folds every pair Unicode's full case mappings relate. By Unicode's case-pair
 *     stability, any pair an NTFS upcase table of any vintage joins is a pair this joins too
 * Names equal under winNameKey are one file. Names equal under looseNameKey only may or may not be: a
 * lookup whose answer would turn on that is refused (NameFoldNotModeled), never guessed.
 */

/** A lookup whose result depends on case folding beyond what was probed against Windows. */
export class NameFoldNotModeled extends Error {}

/** The name as Windows compares it, for the letters probed: ASCII and Latin-1 fold to lower case. */
export function winNameKey(name: string): string {
  let out = "";
  for (let i = 0; i < name.length; i++) {
    const c = name.charCodeAt(i);
    if ((c >= 0x41 && c <= 0x5a) || (c >= 0xc0 && c <= 0xde && c !== 0xd7)) out += String.fromCharCode(c + 0x20);
    else out += name[i];
  }
  return out;
}

/**
 * The name with every Unicode case relation folded, in either direction (a superset of any NTFS upcase
 * table): lower, upper, lower, so that "ẞ" (whose lower case is "ß") meets "ß" (whose upper case is "SS").
 */
export function looseNameKey(name: string): string {
  return name.toLowerCase().toUpperCase().toLowerCase();
}

/**
 * Names, looked up the way Windows looks them up: by winNameKey, refusing a lookup that misses there but
 * would meet an existing name under looseNameKey.
 */
export class WinNameIndex<T> {
  private readonly byKey = new Map<string, T>();
  private readonly loose = new Map<string, Set<string>>();

  /** the entry Windows finds for `name`, or undefined; throws NameFoldNotModeled when that is not known */
  get(name: string): T | undefined {
    const key = winNameKey(name);
    const hit = this.byKey.get(key);
    // a name equal under the probed fold is the one Windows finds: two names that fold together there
    // cannot both exist, so no other entry can be the match
    if (hit !== undefined) return hit;
    const near = this.loose.get(looseNameKey(name));
    if (near !== undefined && near.size > 0) {
      throw new NameFoldNotModeled(`"${name}" differs from an existing name only in case beyond ASCII and Latin-1`);
    }
    return undefined;
  }

  /** adds `name`; call only after get(name) returned undefined */
  set(name: string, value: T): void {
    const key = winNameKey(name);
    this.byKey.set(key, value);
    const lk = looseNameKey(name);
    let s = this.loose.get(lk);
    if (s === undefined) this.loose.set(lk, (s = new Set()));
    s.add(key);
  }

  values(): IterableIterator<T> {
    return this.byKey.values();
  }
}
