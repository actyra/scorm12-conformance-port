/**
 * Translated from Apache Xerces-J 1.4.4 (no single source file: the java.io classes that
 * src/org/apache/xerces/readers/DefaultReaderFactory.java, UTF8Recognizer.java and
 * src/org/apache/xerces/utils/ChunkyByteArray.java use, as a Java 8 JRE behaves), Apache Software License 1.1.
 * Copyright (c) 1999-2001 The Apache Software Foundation.
 *
 *   - InputStream: the two calls the readers make, read(byte[], int, int) and close()
 *   - ByteArrayInputStream: java.io.ByteArrayInputStream (ADL's second parse; also stands for the
 *     stream URL.openStream() returns, whose read() granularity no caller can see: ChunkyByteArray.fill and
 *     UTF8Reader.fillCurrentChunk both loop until their buffer is full or the stream ends)
 *   - newInputStreamReader: new InputStreamReader(in, charsetName). The stream is decoded in full when the
 *     reader is made and handed to CharReader as a JavaStringReader. InputStreamReader decodes lazily, but
 *     CharReader.fillCurrentChunk reads until its chunk is full or the reader is exhausted, and malformed
 *     input is replaced (U+FFFD), never thrown, so decoding up front gives the same characters.
 *     Decoders implemented exactly (checked against the JRE by probe-charsets.js, 2026-11-30):
 *     ISO-8859-1, US-ASCII, windows-1252 and UTF-16, under the names and aliases Charset.forName accepts
 *     for them. Any other name throws XercesNotModeled (the JRE may or may not support it).
 */
import { decodeCp1252 } from "../cp1252.ts";
import { JavaStringReader } from "./CharReader.ts";
import { XercesNotModeled, npe, throwJava } from "./java.ts";

/** java.io.InputStream, the calls Xerces' readers make */
export interface InputStream {
  /** read(byte[] b, int off, int len): bytes read, or -1 at end of stream. b null: discard (ChunkyByteArray only). */
  read(b: Uint8Array | null, off: number, len: number): number;
  close(): void;
}

/** java.io.ByteArrayInputStream (JDK 8) */
export class ByteArrayInputStream implements InputStream {
  private buf: Uint8Array;
  private pos = 0;
  private count: number;

  constructor(buf: Uint8Array) {
    this.buf = buf;
    this.count = buf.length;
  }

  read(b: Uint8Array | null, off: number, len: number): number {
    if (b === null) npe("ByteArrayInputStream.read(null, ...)");
    if (off < 0 || len < 0 || len > b.length - off) throwJava("IndexOutOfBoundsException");
    if (this.pos >= this.count) return -1;
    const avail = this.count - this.pos;
    if (len > avail) len = avail;
    if (len <= 0) return 0;
    b.set(this.buf.subarray(this.pos, this.pos + len), off);
    this.pos += len;
    return len;
  }

  close(): void {}
}

/** Charset.forName(name).name() for the four decoders modeled, or null (lookup is case-insensitive). */
function canonicalCharset(name: string): string | null {
  const n = name.toLowerCase();
  const table: Record<string, string> = {};
  const add = (canonical: string, aliases: string[]) => {
    table[canonical.toLowerCase()] = canonical;
    for (const a of aliases) table[a.toLowerCase()] = canonical;
  };
  // Java 8 Charset.aliases(), recorded by probe-charsets.js (2026-11-30)
  add("ISO-8859-1", ["819", "8859_1", "IBM-819", "IBM819", "ISO8859-1", "ISO8859_1", "ISO_8859-1", "ISO_8859-1:1987", "ISO_8859_1", "cp819", "csISOLatin1", "iso-ir-100", "l1", "latin1"]);
  add("US-ASCII", ["646", "ANSI_X3.4-1968", "ANSI_X3.4-1986", "ASCII", "IBM367", "ISO646-US", "ISO_646.irv:1991", "ascii7", "cp367", "csASCII", "default", "iso-ir-6", "iso_646.irv:1983", "us"]);
  add("windows-1252", ["cp1252", "cp5348"]);
  add("UTF-16", ["UTF_16", "UnicodeBig", "unicode", "utf16"]);
  return table[n] ?? null;
}

function fromCodes(codes: number[]): string {
  let s = "";
  for (let i = 0; i < codes.length; i += 8192) s += String.fromCharCode(...codes.slice(i, i + 8192));
  return s;
}

/**
 * sun.nio.cs.UTF_16 decoder with InputStreamReader's REPLACE action: a leading FE FF / FF FE picks the byte
 * order (and is dropped), big-endian otherwise; U+FFFE and a lone low surrogate are malformed (2 bytes), a
 * high surrogate not followed by a low one is malformed (4 bytes), and bytes left over at the end of input
 * (one byte, or a high surrogate with nothing after it) are malformed as a whole. Each malformed unit
 * becomes one U+FFFD.
 */
function decodeUtf16(b: Uint8Array): string {
  const out: number[] = [];
  let i = 0;
  let big = true;
  if (b.length >= 2) {
    if (b[0] === 0xfe && b[1] === 0xff) i = 2;
    else if (b[0] === 0xff && b[1] === 0xfe) {
      big = false;
      i = 2;
    }
  }
  const unit = (k: number) => (big ? (b[k]! << 8) | b[k + 1]! : (b[k + 1]! << 8) | b[k]!);
  while (b.length - i >= 2) {
    const c = unit(i);
    if (c === 0xfffe) {
      out.push(0xfffd);
      i += 2;
      continue;
    }
    if (c >= 0xd800 && c <= 0xdbff) {
      if (b.length - i < 4) break;
      const c2 = unit(i + 2);
      if (c2 < 0xdc00 || c2 > 0xdfff) {
        out.push(0xfffd);
        i += 4;
        continue;
      }
      out.push(c, c2);
      i += 4;
      continue;
    }
    if (c >= 0xdc00 && c <= 0xdfff) {
      out.push(0xfffd);
      i += 2;
      continue;
    }
    out.push(c);
    i += 2;
  }
  if (i < b.length) out.push(0xfffd);
  return fromCodes(out);
}

function readAll(in_: InputStream): Uint8Array {
  const parts: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const buf = new Uint8Array(8192);
    const n = in_.read(buf, 0, buf.length);
    if (n === -1) break;
    if (n > 0) {
      parts.push(buf.subarray(0, n));
      total += n;
    }
  }
  const all = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    all.set(p, o);
    o += p.length;
  }
  return all;
}

/**
 * new InputStreamReader(in, charsetName): UnsupportedEncodingException for a name the JRE would not know is
 * not decidable here, so only the four modeled charsets are accepted; anything else is XercesNotModeled.
 */
export function newInputStreamReader(in_: InputStream, charsetName: string): JavaStringReader {
  const cs = canonicalCharset(charsetName);
  if (cs === null) throw new XercesNotModeled("new InputStreamReader(in, " + JSON.stringify(charsetName) + "): a charset this translation does not decode");
  const bytes = readAll(in_);
  in_.close();
  let text: string;
  switch (cs) {
    case "ISO-8859-1": {
      const codes = new Array<number>(bytes.length);
      for (let i = 0; i < bytes.length; i++) codes[i] = bytes[i]!;
      text = fromCodes(codes);
      break;
    }
    case "US-ASCII": {
      const codes = new Array<number>(bytes.length);
      for (let i = 0; i < bytes.length; i++) codes[i] = bytes[i]! < 0x80 ? bytes[i]! : 0xfffd;
      text = fromCodes(codes);
      break;
    }
    case "windows-1252":
      text = decodeCp1252(bytes);
      break;
    default:
      text = decodeUtf16(bytes);
      break;
  }
  return new JavaStringReader(text);
}
