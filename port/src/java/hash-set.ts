/**
 * The iteration order of a java.util.HashSet<String> built by add() calls on a new HashSet() (default
 * capacity 16, load factor 0.75), as Java 8's HashMap gives it.
 *
 *   - String.hashCode: s[0]*31^(n-1) + ... + s[n-1], in 32-bit int arithmetic over UTF-16 code units
 *   - HashMap.hash spreads it: h ^ (h >>> 16); the bucket is hash & (capacity - 1)
 *   - a new entry goes at the tail of its bucket's list, and add() of a string already present changes
 *     nothing
 *   - once size exceeds capacity * 0.75 the table doubles; resize() splits each bucket into two lists
 *     that keep their relative order, so in the final table every bucket holds its strings in insertion
 *     order
 *   - iteration walks the buckets from index 0 up
 * So the order is: by bucket index in the final table, then by first insertion.
 *
 * Not modeled: a bucket that reaches 8 entries (TREEIFY_THRESHOLD) is turned into a tree once the table
 * has 64 buckets, and below that it forces a resize instead; either changes the order this function
 * would give, so it throws JavaOrderNotModeled. Java 1.4's HashMap hashed and chained differently (new
 * entries at the head of the bucket); only Java 8, the JVM the golden data comes from, is modeled.
 */
export class JavaOrderNotModeled extends Error {}

/** java.lang.String.hashCode */
export function javaStringHashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}

/** The strings in the order Java 8 iterates a HashSet they were added to, in this order. */
export function javaHashSetOrder(added: readonly string[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const s of added) {
    if (seen.has(s)) continue;
    seen.add(s);
    unique.push(s);
  }
  const spread = unique.map((s) => {
    const h = javaStringHashCode(s);
    return h ^ (h >>> 16);
  });
  // insert one by one at the capacity of the moment; any bucket reaching 8 entries at any point is
  // refused (Java acts once a bucket already holding 8 gets another, so this refuses a little early)
  let capacity = 16;
  for (let size = 1; size <= unique.length; size++) {
    const counts = new Map<number, number>();
    for (let i = 0; i < size; i++) {
      const b = spread[i]! & (capacity - 1);
      const n = (counts.get(b) ?? 0) + 1;
      counts.set(b, n);
      if (n >= 8) throw new JavaOrderNotModeled(`a HashSet bucket with ${n} entries (Java 8 treeifies or resizes at 8)`);
    }
    if (size > capacity * 0.75) capacity *= 2;
  }
  const rows = unique.map((s, i) => ({ s, i, b: spread[i]! & (capacity - 1) }));
  rows.sort((a, b) => a.b - b.b || a.i - b.i);
  return rows.map((r) => r.s);
}
