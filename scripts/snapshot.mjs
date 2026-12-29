// Saves a copy of the sheet to data/snapshot.js. The page shows this copy first, then loads live data.
import { readFile, writeFile } from 'node:fs/promises';
import '../assets/data.js';

globalThis.window = globalThis;
await import('../assets/config.js');

const { CSV_URL, parseSheet, parseScript, combine, pack, unpack } = globalThis.KBData;
const out = new URL('../data/snapshot.js', import.meta.url);

async function fetchSheet() {
  let last;
  for (let i = 0; i < 4; i++) {
    if (i) await new Promise(r => setTimeout(r, 2000 * 2 ** i));
    try {
      const res = await fetch(CSV_URL, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const rows = parseSheet(await res.text()), url = globalThis.KB_CONFIG.entryUrl;
      if (!url) return rows;
      const more = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!more.ok) throw new Error('Monthly file: HTTP ' + more.status);
      return combine(rows, parseScript(await more.json()));
    } catch (e) { last = e; console.warn(`Attempt ${i + 1}: ${e.message}`); }
  }
  throw last;
}

let previous = 0;
try {
  const text = await readFile(out, 'utf8');
  previous = unpack(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).rows).length;
} catch { /* first run */ }

try {
  const rows = await fetchSheet();
  if (rows.length < previous * 0.7) throw new Error(`Only ${rows.length} rows, was ${previous}`);
  await writeFile(out, 'window.KB_SNAPSHOT=' + JSON.stringify({ savedAt: new Date().toISOString(), rows: pack(rows) }) + ';\n');
  console.log(`Saved ${rows.length} rows`);
} catch (e) {
  // Keep the previous copy so a bad moment at Google never breaks the site.
  if (!previous) { console.error(e.message); process.exit(1); }
  console.warn(`::warning::Kept the previous copy (${previous} rows): ${e.message}`);
}
