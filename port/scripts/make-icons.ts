/**
 * Draws the checker's icons (a rounded blue square with "1.2" in white) and writes
 * web/icons/icon-512.png, icon-192.png and favicon.ico (a 32x32 PNG inside an ICO container).
 * No image library: a tiny rasterizer with 4x4 supersampling and Node's zlib for PNG encoding.
 * Deterministic: the same script always writes the same bytes.
 *
 * Usage: node --experimental-strip-types --no-warnings scripts/make-icons.ts
 */
import { deflateSync, crc32 } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "icons");
mkdirSync(out, { recursive: true });

const BG = [0x2c, 0x5b, 0x86];
const FG = [0xff, 0xff, 0xff];
const GLYPHS: Record<string, string[]> = {
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  ".": ["..", "..", "..", "..", "..", "##", "##"],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
};
const TEXT = ["1", ".", "2"];

function draw(size: number): Buffer {
  const cols = TEXT.reduce((n, c) => n + GLYPHS[c][0].length, 0) + (TEXT.length - 1);
  const cell = (size * 0.62) / cols;
  const textW = cols * cell;
  const textH = 7 * cell;
  const x0 = (size - textW) / 2;
  const y0 = (size - textH) / 2;
  const radius = size * 0.18;

  const inBox = (x: number, y: number): boolean => {
    const cx = Math.min(Math.max(x, radius), size - radius);
    const cy = Math.min(Math.max(y, radius), size - radius);
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
  };
  const inText = (x: number, y: number): boolean => {
    const gy = Math.floor((y - y0) / cell);
    if (gy < 0 || gy > 6) return false;
    let gx = (x - x0) / cell;
    for (const ch of TEXT) {
      const w = GLYPHS[ch][0].length;
      if (gx >= 0 && gx < w) return GLYPHS[ch][gy][Math.floor(gx)] === "#";
      gx -= w + 1;
    }
    return false;
  };

  const S = 4;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      let box = 0;
      let txt = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S;
          const py = y + (sy + 0.5) / S;
          if (inBox(px, py)) { box++; if (inText(px, py)) txt++; }
        }
      }
      const a = box / (S * S);
      const t = box ? txt / box : 0;
      const o = y * (size * 4 + 1) + 1 + x * 4;
      for (let c = 0; c < 3; c++) raw[o + c] = Math.round(BG[c] * (1 - t) + FG[c] * t);
      raw[o + 3] = Math.round(a * 255);
    }
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function ico(png: Buffer, size: number): Buffer {
  const head = Buffer.alloc(6 + 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(1, 4); // one image
  head[6] = size; head[7] = size; head[8] = 0; head[9] = 0;
  head.writeUInt16LE(1, 10); // planes
  head.writeUInt16LE(32, 12); // bits per pixel
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

writeFileSync(join(out, "icon-512.png"), draw(512));
writeFileSync(join(out, "icon-192.png"), draw(192));
writeFileSync(join(out, "favicon.ico"), ico(draw(32), 32));
console.log("icons written to", out);
