// Builds stars.bin from the HYG star catalog. Uses only Node built-ins.
//   node tools/build-stars.mjs [path/to/hygdata_v41.csv] [mag limit]
// With no path (or "-"), it downloads the catalog.
//
// Output: one Float32Array, 5 floats per star, sorted brightest first:
//   x, y, z  unit direction in the ICRF frame (x to RA 0h, z to north pole)
//   mag      apparent visual magnitude (smaller is brighter)
//   ci       B-V color index (small is blue, large is red)
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const URL_HYG =
  "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv";
// Faintest magnitude to keep. 6.5 is the naked-eye limit. Past 9, the catalog has gaps.
const MAG_LIMIT = +(process.argv[3] ?? 9);

const src = process.argv[2] && process.argv[2] !== "-" ? process.argv[2] : null;
const text = src ? await readFile(src, "utf8") : await (await fetch(URL_HYG)).text();

// Split one CSV line. Fields can be in quotes.
function split(line) {
  const out = [];
  let cur = "", quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const lines = text.split("\n");
const head = split(lines[0]);
const col = (name) => head.indexOf(name);
const RA = col("rarad"), DEC = col("decrad"), MAG = col("mag"), CI = col("ci"), DIST = col("dist");

const rows = [];
for (let i = 1; i < lines.length; i++) {
  if (!lines[i]) continue;
  const f = split(lines[i]);
  const mag = +f[MAG];
  if (+f[DIST] === 0 || !(mag <= MAG_LIMIT)) continue; // Skip the Sun and faint stars.
  const ra = +f[RA], dec = +f[DEC];
  const c = Math.cos(dec);
  rows.push([c * Math.cos(ra), c * Math.sin(ra), Math.sin(dec), mag, f[CI] === "" ? 0.65 : +f[CI]]);
}
rows.sort((a, b) => a[3] - b[3]);

const out = new Float32Array(rows.flat());
const dst = join(import.meta.dirname, "..", "stars.bin");
await writeFile(dst, new Uint8Array(out.buffer));
console.log(`${rows.length} stars, ${out.byteLength} bytes -> ${dst}`);
