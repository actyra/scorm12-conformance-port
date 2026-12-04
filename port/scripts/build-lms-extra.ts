/**
 * Builds the port's extra-checks course, ExtraLMSChecks.zip: one SCO that checks the two things ADL's LMS
 * test does not (src/lms/extra-checks.ts). Every file in it is the port's; nothing of ADL's is in it.
 *
 *   node --experimental-strip-types --no-warnings scripts/build-lms-extra.ts <out folder>
 *
 * The zip holds imsmanifest.xml (web/lms/extra/), extra/extra.htm (web/lms/extra/, with the version) and
 * extra/extra.js (web/lms/extra-page.ts, bundled as the course pages' scripts are). The same sources give the
 * same bytes on the same Node and esbuild versions.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { zipEntries } from "../web/verify/zipdir.ts";
import { bundle } from "./build-lms-courses.ts";

const port = join(dirname(fileURLToPath(import.meta.url)), "..");
const version: string = JSON.parse(readFileSync(join(port, "package.json"), "utf8")).version;

export const EXTRA_COURSE = "ExtraLMSChecks";

/** the files of the course, by their path in the zip */
export function extraCourseFiles(): Map<string, Uint8Array> {
  const src = join(port, "web", "lms", "extra");
  return new Map<string, Uint8Array>([
    ["imsmanifest.xml", readFileSync(join(src, "imsmanifest.xml"))],
    ["extra/extra.htm", Buffer.from(readFileSync(join(src, "extra.htm"), "utf8").replaceAll("__VERSION__", version), "utf8")],
    ["extra/extra.js", bundle("web/lms/extra-page.ts")],
  ]);
}

export function buildExtraCourse(): Buffer {
  return zipEntries([...extraCourseFiles()].map(([name, data]) => ({ name, data })));
}

/** writes <out>/ExtraLMSChecks.zip and returns its path */
export function writeExtraCourse(out: string): string {
  mkdirSync(out, { recursive: true });
  const p = join(out, `${EXTRA_COURSE}.zip`);
  writeFileSync(p, buildExtraCourse());
  return p;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2];
  if (out === undefined) {
    console.error("usage: build-lms-extra.ts <out folder>");
    process.exit(2);
  }
  console.log(writeExtraCourse(out));
}
