// Packs the whole site into one file, kitbeez-dashboard.html, that opens with a double click.
import { readFile, readdir, writeFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url), read = p => readFile(new URL(p, root), 'utf8');
const MIME = { webp: 'image/webp', woff2: 'font/woff2', svg: 'image/svg+xml' };
const uri = async p => `data:${MIME[p.split('.').pop()]};base64,` + (await readFile(new URL(p, root))).toString('base64');
const swap = (text, a, b) => { if (!text.includes(a)) throw new Error('Not found: ' + a); return text.replace(a, () => b); };

let css = await read('assets/style.css');
for (const f of new Set([...css.matchAll(/url\((fonts\/[^)]+)\)/g)].map(m => m[1]))) css = css.replaceAll(`url(${f})`, `url(${await uri('assets/' + f)})`);
const photos = {};
for (const f of await readdir(new URL('assets/hosts/', root))) if (f.endsWith('.webp')) photos['assets/hosts/' + f] = await uri('assets/hosts/' + f);

let html = await read('index.html');
html = html.replace(/<link rel="preload"[^>]*>\n/, '');
html = swap(html, '<link rel="stylesheet" href="assets/style.css">', `<style>${css}</style>`);
html = swap(html, 'href="assets/favicon.svg"', `href="${await uri('assets/favicon.svg')}"`);
html = swap(html, 'src="assets/logo.webp"', `src="${await uri('assets/logo.webp')}"`);
for (const f of ['assets/config.js', 'assets/data.js', 'data/snapshot.js', 'assets/app.js']) {
  let js = (await read(f)).replaceAll('</script', '<\\/script');
  if (f === 'assets/config.js') js += `window.KB_ASSETS=${JSON.stringify(photos)};`;
  html = swap(html, `<script src="${f}"></script>`, `<script>${js}</script>`);
}
// The entry form needs the picture reader files, so it stays on the website only.
for (const f of ['reader', 'entry']) html = swap(html, `<script src="assets/${f}.js"></script>\n`, '');
await writeFile(new URL('kitbeez-dashboard.html', root), html);
console.log(`kitbeez-dashboard.html ${(html.length / 1e6).toFixed(2)} MB`);
