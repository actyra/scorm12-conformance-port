/**
 * The Windows-1252 code page as java.io.FileReader decodes it on the Windows JVMs the original ran on
 * (file.encoding=Cp1252), and as java.io.FileWriter encodes it.
 *
 * The original reads the manifest through a FileReader, so the bytes are decoded as Cp1252 whatever the
 * XML declaration says. The five bytes with no Cp1252 mapping (0x81 0x8D 0x8F 0x90 0x9D) decode to U+FFFD.
 * This differs from the WHATWG "windows-1252" TextDecoder, which maps them to U+0081 and so on.
 */

/** 0x80-0x9F; 0xFFFD where Cp1252 has no character. Every other byte is its own code point. */
const HIGH: readonly number[] = [
  0x20ac, 0xfffd, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0xfffd, 0x017d, 0xfffd,
  0xfffd, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0xfffd, 0x017e, 0x0178,
];

export function decodeCp1252(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    const chunk = bytes.subarray(i, i + 8192);
    const codes = new Array<number>(chunk.length);
    for (let j = 0; j < chunk.length; j++) {
      const b = chunk[j]!;
      codes[j] = b >= 0x80 && b <= 0x9f ? HIGH[b - 0x80]! : b;
    }
    out += String.fromCharCode(...codes);
  }
  return out;
}

const ENCODABLE = new Set<number>([...HIGH.filter((c) => c !== 0xfffd)]);

/**
 * Text as it reads back after a round trip through a Cp1252 FileWriter: every character Cp1252 cannot
 * hold becomes "?" (one per UTF-16 unit, as the JDK encoder replaces each unmappable char). The CP_Log.htm
 * file goes through this; the on-screen log does not.
 */
export function throughCp1252(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff) || ENCODABLE.has(c)) out += text[i];
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) {
      out += "?";
      i++;
    } else out += "?";
  }
  return out;
}
