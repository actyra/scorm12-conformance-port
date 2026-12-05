// Writes oracle/md-probes/dateformat-cases.json: the strings oracle/md-probes/dateformat.js asks
// SimpleDateFormat("yyyy-mm-dd") and SimpleDateFormat("hh:mm:ss") to parse. Deterministic; rerun from port/:
//   node oracle/md-probes/make-dateformat-cases.mjs
// The output is ASCII JSON: every character outside U+0020..U+007E is written as \uXXXX.
import { writeFileSync } from "node:fs";

const cases = [];
const add = (...ss) => {
  for (const s of ss) cases.push(s);
};

const D = ["2003", "05", "01"]; // date fields
const T = ["12", "30", "00"]; // time fields
const join = (f, sep) => f.join(sep);

// --- digits of every length 0-6 in each field, with each separator (both patterns see both)
for (const sep of ["-", ":"]) {
  for (const base of [D, T]) {
    for (let field = 0; field < 3; field++) {
      for (let len = 0; len <= 6; len++) {
        const f = [...base];
        f[field] = "123456".slice(0, len);
        add(join(f, sep));
        const z = [...base];
        z[field] = "000000".slice(0, len);
        add(join(z, sep));
      }
    }
  }
}
// --- every combination of field lengths 0-3, both separators
for (const sep of ["-", ":"]) {
  for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) for (let c = 0; c <= 3; c++) {
    add(["789".slice(0, a), "45".padEnd(b, "6").slice(0, b), "12".padEnd(c, "3").slice(0, c)].join(sep));
  }
}

// --- the corpus values (oracle/md-corpus.ts, dt-* cases), entities decoded
add("2003-01-15", "12:30:00", "1:00:00", "2003-13-45", "25:61:61", "12:30:00 PM", "  2003-01-15  ");
add("2003-1-15", "2003-01-15T10:00:00", "15/01/2003", "abcd-ef-gh", "03-01-15", "PT1H30M", "yesterday", "2003-01-15-01", "2003-01-15 & <x> [y]");
add("2003-05-01", "2003-5-01x", "2003-05-01x", "12:30:00Z", "2003-05-01T10:00:00", "-123-45-67", "+003-05-01", " 2003-05-01", "\u00A0");

// --- empty and separators only
add("", "-", ":", "--", "::", "---", ":::", "-:", ":-", "1", "1-", "1:", "1-2", "1:2", "1-2-", "1:2:", "1-2-3", "1:2:3", "12:30:", "2003-05-", "12:30", "2003-05");
// --- more separators
add("2003-05-01-01", "12:30:00:00", "2003-05-01:01", "12:30:00-00", "1-2-3-4-5", "1:2:3:4:5", "2003--05-01", "12::30:00", "2003-05--01", "12:30::00");
// --- mixed separators
add("2003:05-01", "2003-05:01", "12-30:00", "12:30-00", "2003/05/01", "12.30.00", "12 30 00", "2003_05_01");

// --- signs at the start and in each field
for (const sign of ["-", "+", "--", "-+", "+-"]) {
  for (const [base, sep] of [[D, "-"], [T, ":"], [D, ":"], [T, "-"]]) {
    for (let field = 0; field < 3; field++) {
      const f = [...base];
      f[field] = sign + f[field];
      add(join(f, sep));
    }
  }
}
add("-0:-0:-0", "-0-0-0", "- 1:2:3", "-\t1:2:3", "1:- 2:3", "-:1:2", "1:-:2", "-1-2-3", "-1--2--3", "+1:+2:+3", "\u22121:2:3", "1:\u22122:3", "\uFF0D1:2:3");

// --- letters
add("abcd-ef-gh", "2003-ab-01", "2003-05-ab", "a2003-05-01", "2003a-05-01", "12a:30:00", "a12:30:00", "12:3a:00", "12:30:a0", "12:30:0a", "x", "NaN:0:0", "Infinity:0:0", "nan-1-1", "O1:00:00", "l2:30:00");

// --- whitespace: leading, trailing, inside, and which characters count
const WS = [" ", "  ", "\t", "\t \t", "\n", "\r", "\r\n", "\u000B", "\u000C", "\u00A0", "\u2003", "\u2007", "\u202F", "\u3000", "\u200B", "\u0085", "\u001F", "\u0000", "\uFEFF"];
for (const w of WS) {
  add(w + "12:30:00", "12:30:00" + w, "12:" + w + "30:00", "12:30:" + w + "00", "12" + w + ":30:00", "12:30" + w + ":00");
  add(w + "2003-05-01", "2003-05-01" + w, "2003-" + w + "05-01", "2003-05-" + w + "01", "2003" + w + "-05-01");
  add(w, w + w);
}
add(" 12: 30: 00", "\t12:\t30:\t00", "  12:  30:  00  ", " - 1:2:3", "12: -30:00", "12:30: ", "12:30:\t", "2003-05- ", " ");

// --- full-width, Arabic-Indic and other digits; full-width separators
const digitsIn = (zero, s) => s.replace(/[0-9]/g, (d) => String.fromCharCode(zero + Number(d)));
add(digitsIn(0xff10, "2003-05-01"), digitsIn(0xff10, "12:30:00"), "\uFF12\uFF10\uFF10\uFF13\uFF0D\uFF10\uFF15\uFF0D\uFF10\uFF11", "\uFF11\uFF12\uFF1A\uFF13\uFF10\uFF1A\uFF10\uFF10");
add(digitsIn(0x0660, "2003-05-01"), digitsIn(0x0660, "12:30:00"), digitsIn(0x06f0, "2003-05-01"), digitsIn(0x06f0, "12:30:00"));
add("1\u0662:3\u0660:00", "\u0661\u0662:30:00", "20\uFF10\uFF13-05-01", "12:30\u066B5:00", "1\u066C200:00:00");
// one string per run of Unicode decimal digits that JavaScript knows (Unicode 15; Java 8 knows 6.2, so
// runs added since must fail in the jar), plus the code units just before and after each run
const ND = /^\p{Nd}$/u;
const runs = [];
for (let c = 0; c <= 0xffff; c++) {
  if (c >= 0xd800 && c <= 0xdfff) continue;
  if (!ND.test(String.fromCharCode(c))) continue;
  if (runs.length && runs[runs.length - 1][1] === c - 1) runs[runs.length - 1][1] = c;
  else runs.push([c, c]);
}
for (const [first, last] of runs) {
  for (let zero = first; zero + 9 <= last; zero += 10) {
    add(digitsIn(zero, "12:30:00"), digitsIn(zero, "2003-05-01"), digitsIn(zero, "9:9:9"));
  }
  if (first > 0) add(String.fromCharCode(first - 1) + "1:2:3");
  if (last < 0xffff) add(String.fromCharCode(last + 1) + "1:2:3", "1:2:" + String.fromCharCode(last + 1));
}
// digits that are not Nd: superscripts, circled, Roman numerals, fractions
add("\u00B9\u00B2:30:00", "\u2460\u2461:30:00", "\u2160\u2161:30:00", "\u00BD:30:00", "\u2070:0:0");
// supplementary digits (surrogate pairs) and lone surrogates
add("\uD835\uDFCF\uD835\uDFD0:30:00", "1\uD835\uDFCE:30:00", "\uD801\uDCA0:0:0", "\uD800", "\uDC00", "1:2:\uD800", "\uD800:1:2", "1\uDC00:2:3");

// --- out-of-range values (lenient: no range checks)
add("2003-13-01", "2003-99-99", "2003-00-00", "0000-00-00", "9999-99-99", "99:99:99", "00:00:00", "24:00:00", "0:0:0", "12:60:60", "13:00:00", "12:00:00", "-1:00:00", "0:-1:0");
// --- large numbers and int / long boundaries
for (const n of ["2147483647", "2147483648", "4294967296", "9223372036854775807", "9223372036854775808", "18446744073709551616", "99999999999999999999", "1" + "0".repeat(40), "9".repeat(400)]) {
  add(n + ":0:0", "0:" + n + ":0", "0:0:" + n, "-" + n + ":0:0", n + "-1-1", "1-" + n + "-1", "1-1-" + n);
}
add("0000000012:30:00", "00000000000000000000000000001-1-1", "-0000:00:00");

// --- the number format's own grammar: NaN and infinity symbols, decimal point, grouping, exponent
add("\uFFFD:00:00", "\uFFFD-\uFFFD-\uFFFD", "\uFFFD:\uFFFD:\uFFFD", "-\uFFFD:0:0", "\uFFFD1:0:0", " \uFFFD:0:0", "\uFFFD", "\uFFFD\uFFFD:0:0");
add("\u221E:00:00", "\u221E-\u221E-\u221E", "\u221E:\u221E:\u221E", "-\u221E:00:00", "\u221E1:0:0", "1\u221E:0:0", "--\u221E:0:0", " \u221E:0:0", "-\u221E", "\u221E", "\u221E-05-01");
add("12.5:30:00", "12.:30:00", ".5:30:00", "2003.0-05-01", "12:30.0:00", "12:30:00.5", "1,200:00:00", "1,2:3:4", "12:30:1,0");
add("1E1:00:00", "1E:00:00", "1E-2:00:00", "1E+2:00:00", "1e2:00:00", "E2:00:00", "-E2:0:0", "1E2E3:0:0", "1E-:0:0", "1E--2:0:0", "1E 2:0:0", "2003E0-05-01", "2003-05E1-01", "2003-05-01E5", "12:30:00E", "1E\u0662:0:0", "1E\uFF12:0:0", "0E0:0:0", "-1E-1:0:0", "1E1.5:0:0", "1E1,5:0:0");
for (const e of ["9223372036854775807", "9223372036854775808", "9223372036854775806", "9223372036854775809", "9223372036854775800", "9223372036854775810", "922337203685477580", "92233720368547758070", "0000000000000000000000000001", "99999999999999999999", "1000000000000000000", "10000000000000000000", "0", "0000", "00000000000000000000000"]) {
  add("1E" + e + ":0:0", "1E-" + e + ":0:0");
}

// --- trailing garbage and longer forms
add("2003-05-01x", "2003-05-01 ", "2003-05-01T10:00:00", "2003-05-01T10:00:00Z", "12:30:00Z", "12:30:00+05:00", "12:30:00.000", "12:30:00 AM", "12:30:00abc", "2003-05-01-", "12:30:00:", "20030501", "123000", "2003-W01-1", "2003-123", "P1Y", "T12:30:00");

const esc = (s) => {
  let out = '"';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 0x22) out += '\\"';
    else if (c === 0x5c) out += "\\\\";
    else if (c >= 0x20 && c <= 0x7e) out += s[i];
    else out += "\\u" + c.toString(16).toUpperCase().padStart(4, "0");
  }
  return out + '"';
};
// keep the first occurrence of each string, in order
const seen = new Set();
const unique = cases.filter((s) => (seen.has(s) ? false : (seen.add(s), true)));
writeFileSync(new URL("./dateformat-cases.json", import.meta.url), "[\n" + unique.map((s) => "  " + esc(s)).join(",\n") + "\n]\n");
console.log(`wrote ${unique.length} cases (${cases.length - unique.length} duplicates dropped)`);
