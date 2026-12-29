/* Reads the Google Sheet and turns it into clean rows.
   Shared by the browser app and by scripts/snapshot.mjs, so both always agree. */
(function (root) {
  'use strict';

  const SHEET_ID = '1skhChiPVxBJ4VSVCOj1natH2AosgjfBsvUf-RMNpa-0';
  const GID = '0';
  const CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&gid=${GID}`;

  // field -> header text in the sheet. Columns are found by name, so they can be moved freely.
  const HEADERS = {
    date: 'DDMMYY', host: 'LIVE HOST', job: 'JOB TITLE', room: 'ROOM', hour: 'HOUR',
    revenue: 'REVENUE(THB)', viewers: 'VIEWERS', comments: 'COMMENT(N)', ads: 'ADS SPENT (THB)',
    sold: 'SOLD ITEMS', ctr: 'LIVE CTR', ctor: 'CTOR', gmvh: 'GMV/H',
    follow: 'FOLLOW RATE', retention: 'RETENTION(S)'
  };
  const REQUIRED = ['date', 'host', 'room', 'hour', 'revenue', 'ads'];
  const FIELDS = Object.keys(HEADERS);
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

  function parseCSV(text) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const pad = n => String(n).padStart(2, '0');

  // Accepts "1 Jun 26", "2026-06-01" and "1/6/2026" (day first).
  function parseDate(raw) {
    const s = String(raw || '').trim();
    let m = s.match(/^(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s-]+(\d{2,4})$/), y, mo, d;
    if (m) { d = +m[1]; mo = MONTHS[m[2].toLowerCase()]; y = +m[3]; }
    else if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return null;
    if (y < 100) y += 2000;
    if (y > 2500) y -= 543; // Buddhist year
    if (!mo || mo > 12 || d < 1 || d > 31) return null;
    return `${y}-${pad(mo)}-${pad(d)}`;
  }

  // Blank or unreadable cells become null, so averages skip them instead of counting a zero.
  function parseNum(raw) {
    const s = String(raw == null ? '' : raw).replace(/[,\s฿]/g, '');
    if (!s) return null;
    const pct = s.endsWith('%');
    const n = Number(pct ? s.slice(0, -1) : s);
    if (!Number.isFinite(n)) return null;
    return pct ? Math.round(n * 100) / 10000 : n;
  }

  const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

  // Same sheet as JSON, for a page opened straight from disk (file://), where fetch is not allowed.
  const jsonUrl = cb => `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=responseHandler:${cb}&gid=${GID}`;
  function parseJSON(res) {
    if (!res || !res.table) throw new Error('Google Sheet returned an error.');
    const cell = c => (!c || c.v == null ? '' : c.f != null ? c.f : String(c.v));
    return parseTable([res.table.cols.map(c => c.label), ...res.table.rows.map(r => r.c.map(cell))]);
  }

  function parseSheet(csv) {
    if (/^\s*</.test(csv)) throw new Error('Google returned a web page instead of data. Check that the sheet is shared with anyone who has the link.');
    return parseTable(parseCSV(csv));
  }

  function parseTable(table) {
    const head = (table[0] || []).map(h => norm(h).toUpperCase());
    const col = {};
    for (const f of FIELDS) col[f] = head.indexOf(HEADERS[f]);
    const missing = REQUIRED.filter(f => col[f] < 0);
    if (missing.length) throw new Error('Missing columns: ' + missing.map(f => HEADERS[f]).join(', '));

    const rows = [], spelling = new Map();
    for (let i = 1; i < table.length; i++) {
      const r = table[i], at = f => (col[f] < 0 ? '' : r[col[f]]);
      const date = parseDate(at('date')), host = norm(at('host'));
      if (!date || !host) continue; // rows prepared in advance but not filled in yet
      const o = { date, host, job: norm(at('job')) || '-', room: norm(at('room')) || '-' };
      for (const f of FIELDS.slice(4)) o[f] = parseNum(at(f));
      rows.push(o);
      const key = host.toLowerCase();
      if (!spelling.has(key)) spelling.set(key, new Map());
      const c = spelling.get(key);
      c.set(host, (c.get(host) || 0) + 1);
    }
    // "kao" and "Kao" are the same person: use the spelling that appears most often.
    const best = new Map([...spelling].map(([k, c]) => [k, [...c].sort((a, b) => b[1] - a[1])[0][0]]));
    for (const o of rows) o.host = best.get(o.host.toLowerCase());
    if (!rows.length) throw new Error('The sheet has no filled-in rows.');
    return rows;
  }

  const pack = rows => rows.map(o => FIELDS.map(f => o[f]));
  const unpack = list => list.map(a => Object.fromEntries(FIELDS.map((f, i) => [f, a[i]])));

  // The monthly file (through its Apps Script) joins the original sheet: each month from CUT on comes from
  // the monthly file as soon as it has rows there; before CUT it only adds lives saved from the website.
  const CUT = '2027-01-01';
  function parseScript(res) {
    if (!res || !res.ok || !Array.isArray(res.rows)) throw new Error((res && res.error) || 'The monthly file did not answer.');
    return res.rows.filter(a => /^\d{4}-\d\d-\d\d$/.test(a[0]) && a[1]).map(a => {
      const o = Object.fromEntries(FIELDS.map((f, i) => [f, a[i]]));
      for (const f of ['host', 'job', 'room']) o[f] = norm(o[f]) || '-';
      for (const f of FIELDS.slice(4)) if (typeof o[f] !== 'number') o[f] = null;
      return o;
    });
  }
  function combine(rows, extra) {
    if (!extra.length) return rows;
    const moved = new Set(extra.filter(r => r.date >= CUT).map(r => r.date.slice(0, 7))), name = new Map(rows.map(r => [r.host.toLowerCase(), r.host]));
    return [...rows.filter(r => r.date < CUT || !moved.has(r.date.slice(0, 7))), ...extra.map(r => ({ ...r, host: name.get(r.host.toLowerCase()) || r.host }))];
  }

  root.KBData = { parseScript, combine, CSV_URL, FIELDS, jsonUrl, parseJSON, parseSheet, pack, unpack };
})(globalThis);
