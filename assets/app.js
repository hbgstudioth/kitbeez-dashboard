(() => {
  'use strict';
  const CFG = window.KB_CONFIG, D = window.KBData;
  const $ = s => document.querySelector(s);

  /* ---------- small helpers ---------- */
  // Sheet text only ever reaches the page through textContent, never as HTML.
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(k => k != null && k !== false));
    return el;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, text) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (text != null) el.textContent = text;
    return el;
  }
  function icon(name, cls) {
    const el = s('svg', { class: 'ic ' + (cls || ''), 'aria-hidden': 'true' });
    el.append(s('use', { href: '#i-' + name }));
    return el;
  }
  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const full = n => n == null ? '–' : nf0.format(n);
  const compact = n => n == null ? '–' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : nf0.format(n);
  const tickFmt = n => n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(n);
  const pct = n => n == null ? '–' : (n * 100).toFixed(2) + '%';
  const share = n => (n * 100).toFixed(n >= .0995 || n === 0 ? 0 : 1) + '%';
  const times = n => n == null ? '–' : n.toFixed(2) + 'x';

  /* ---------- dates (ISO text, Bangkok time) ---------- */
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const utc = d => new Date(d + 'T00:00:00Z');
  const iso = d => d.toISOString().slice(0, 10);
  const addDays = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
  const span = (a, b) => Math.round((utc(b) - utc(a)) / 864e5) + 1;
  const monthStart = d => d.slice(0, 8) + '01';
  const monthEnd = d => { const x = utc(monthStart(d)); x.setUTCMonth(x.getUTCMonth() + 1); x.setUTCDate(0); return iso(x); };
  const prevMonth = d => addDays(monthStart(d), -1);
  const day = d => +d.slice(8), mon = d => MON[+d.slice(5, 7) - 1];
  const dShort = d => `${day(d)} ${mon(d)}`;
  function rangeText(a, b) {
    if (a === b) return dShort(a);
    return a.slice(0, 7) === b.slice(0, 7) ? `${day(a)}–${day(b)} ${mon(a)}` : `${dShort(a)} – ${dShort(b)}`;
  }

  const PRESETS = [
    ['today', 'วันนี้', () => [today(), today()]],
    ['yesterday', 'เมื่อวาน', () => [addDays(today(), -1), addDays(today(), -1)]],
    ['7d', '7 วันล่าสุด', () => [addDays(today(), -6), today()]],
    ['30d', '30 วันล่าสุด', () => [addDays(today(), -29), today()]],
    ['month', 'เดือนนี้', () => [monthStart(today()), monthEnd(today())]],
    ['last', 'เดือนก่อน', () => [monthStart(prevMonth(today())), prevMonth(today())]],
    ['all', 'ทั้งหมด', () => [state.rows.reduce((m, r) => r.date < m ? r.date : m, today()), today()]]
  ];

  /* ---------- state ---------- */
  const DEFAULT = { preset: 'month', from: '', to: '', host: [], room: [], job: [] };
  const state = {
    rows: [], savedAt: 0, live: false, failed: false, loading: false,
    f: structuredClone(DEFAULT), sort: { key: 'revenue', dir: -1 }, group: 'room', table: false, open: null
  };

  function range() {
    const p = PRESETS.find(x => x[0] === state.f.preset);
    return p ? p[2]() : [state.f.from, state.f.to];
  }
  function readHash() {
    const q = new URLSearchParams(location.hash.slice(1)), f = structuredClone(DEFAULT);
    const d = (q.get('d') || '').split('~'), ok = x => /^\d{4}-\d\d-\d\d$/.test(x) && !isNaN(utc(x));
    if (PRESETS.some(p => p[0] === q.get('p'))) f.preset = q.get('p');
    else if (d.length === 2 && d.every(ok) && d[0] <= d[1]) { f.preset = ''; [f.from, f.to] = d; }
    for (const k of ['host', 'room', 'job']) f[k] = q.getAll(k);
    state.f = f;
    state.open = q.get('view');
  }
  function writeHash() {
    const q = new URLSearchParams(), f = state.f;
    if (!f.preset) q.set('d', f.from + '~' + f.to); else if (f.preset !== 'month') q.set('p', f.preset);
    for (const k of ['host', 'room', 'job']) f[k].forEach(v => q.append(k, v));
    if (state.open) q.set('view', state.open);
    const t = q.toString();
    history.replaceState(null, '', t ? '#' + t : location.pathname + location.search);
  }

  /* ---------- calculations ---------- */
  function select(from, to, skipHost) {
    const f = state.f;
    return state.rows.filter(r => r.date >= from && r.date <= to &&
      (skipHost || !f.host.length || f.host.includes(r.host)) &&
      (!f.room.length || f.room.includes(r.room)) && (!f.job.length || f.job.includes(r.job)));
  }
  const SUMS = ['hour', 'revenue', 'viewers', 'comments', 'ads', 'sold'];
  const AVGS = ['ctr', 'ctor', 'gmvh', 'follow', 'retention']; // plain average per live, same as the original report
  function total(rows) {
    const t = { lives: rows.length };
    for (const k of SUMS) t[k] = 0;
    const n = {};
    for (const k of AVGS) { t[k] = 0; n[k] = 0; }
    for (const r of rows) {
      for (const k of SUMS) t[k] += r[k] || 0;
      for (const k of AVGS) if (r[k] != null) { t[k] += r[k]; n[k]++; }
    }
    for (const k of AVGS) t[k] = n[k] ? t[k] / n[k] : null;
    t.roas = t.ads ? t.revenue / t.ads : null;
    return t;
  }
  function groupBy(rows, key) {
    const m = new Map();
    for (const r of rows) { const k = r[key]; m.has(k) ? m.get(k).push(r) : m.set(k, [r]); }
    return [...m].map(([name, rs]) => ({ name, job: [...new Set(rs.map(r => r.job))].join(', '), ...total(rs) }));
  }
  // What the current range is compared with: a month against the same days of the month before,
  // anything else against the same number of days just before it.
  function previous(from, to) {
    if (state.f.preset === 'all') return null;
    const end = to < today() ? to : today();
    if (end < from) return null;
    if (from === monthStart(from) && to === monthEnd(from)) {
      const pe = prevMonth(from), ps = monthStart(pe);
      if (end === to) return [ps, pe];
      const same = addDays(ps, span(from, end) - 1);
      return [ps, same < pe ? same : pe];
    }
    const n = span(from, end);
    return [addDays(from, -n), addDays(from, -1)];
  }
  function target(from, to) {
    const f = state.f;
    if (f.host.length || f.room.length || f.job.length) return null;
    if (from !== monthStart(from) || to !== monthEnd(to)) return null;
    return CFG.monthlyTarget * ((+to.slice(0, 4) - +from.slice(0, 4)) * 12 + +to.slice(5, 7) - +from.slice(5, 7) + 1);
  }
  function buckets(rows, from, to) {
    let last = rows.reduce((m, r) => r.date > m ? r.date : m, '');
    if (today() > last) last = today();
    if (last < to) to = last;
    if (to < from) return [];
    const monthly = span(from, to) > 92, m = new Map();
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const k = monthly ? d.slice(0, 7) : d;
      if (!m.has(k)) m.set(k, { from: d, to: d, revenue: 0, ads: 0, lives: 0 }); else m.get(k).to = d;
    }
    for (const r of rows) {
      const b = m.get(monthly ? r.date.slice(0, 7) : r.date);
      if (b) { b.revenue += r.revenue || 0; b.ads += r.ads || 0; b.lives++; }
    }
    return [...m.values()].map(b => ({
      ...b, monthly, label: monthly ? mon(b.from) : String(day(b.from)),
      title: monthly ? `${mon(b.from)} ${b.from.slice(0, 4)}` : `${DOW[utc(b.from).getUTCDay()]} ${dShort(b.from)}`
    }));
  }

  /* ---------- pieces ---------- */
  const info = name => CFG.hosts[name.toLowerCase()] || {};
  const initials = name => name.replace(/[^\p{L}\p{N} ]/gu, '').slice(0, 2).toUpperCase();
  function avatar(name, cls) {
    const p = info(name).photo, blank = () => h('span', { class: 'av ' + (cls || ''), 'aria-hidden': 'true' }, initials(name));
    if (!p) return blank();
    const img = h('img', { class: 'av ' + (cls || ''), src: asset(`assets/hosts/${p}-s.webp`), alt: '', width: 32, height: 32, decoding: 'async' });
    img.addEventListener('error', () => img.replaceWith(blank()), { once: true });
    return img;
  }
  const asset = path => (window.KB_ASSETS && window.KB_ASSETS[path]) || path;

  const shown = new WeakMap(), lastValue = new Map();
  function countTo(el, id, value, fmt) {
    const from = lastValue.get(id);
    lastValue.set(id, value);
    if (value == null || from == null || from === value || matchMedia('(prefers-reduced-motion:reduce)').matches || document.hidden) { el.textContent = fmt(value); return; }
    const t0 = performance.now(), token = {};
    shown.set(el, token);
    const step = t => {
      if (shown.get(el) !== token) return;
      const p = Math.min(1, (t - t0) / 420), e = 1 - (1 - p) ** 3;
      el.textContent = fmt(p === 1 ? value : from + (value - from) * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function delta(now, before, good) {
    if (before === null) return h('span', { class: 'delta' });
    if (!before || now == null) return h('span', { class: 'delta' }, 'ไม่มีข้อมูลเทียบ');
    const d = now / before - 1, up = d >= 0, tone = !good || Math.abs(d) < .0005 ? '' : up === (good > 0) ? 'good' : 'bad';
    return h('span', { class: 'delta ' + tone }, icon(up ? 'arrow-up-right' : 'arrow-down-right'), h('b', {}, `${up ? '+' : '−'}${Math.abs(d * 100).toFixed(1)}%`));
  }
  const KPIS = [
    ['revenue', 'รายได้ (บาท)', 'wallet', full, 1], ['sold', 'ชิ้นที่ขาย', 'package', full, 1], ['viewers', 'ผู้ชม', 'eye', full, 1],
    ['comments', 'คอมเมนต์', 'message-circle', full, 1], ['ads', 'ค่าโฆษณา (บาท)', 'megaphone', full, 0], ['roas', 'ROAS', 'trending-up', times, 1]
  ];
  function kpiCards(id, t, p) {
    return KPIS.map(([k, label, ic, fmt, good]) => {
      const v = h('div', { class: 'v' });
      countTo(v, id + k, t[k], fmt);
      return h('div', { class: 'card kpi' }, h('div', { class: 'k' }, icon(ic), label), v, delta(t[k], p ? p[k] : null, good));
    });
  }

  const tip = $('#tip');
  function showTip(b, x, y) {
    const row = (c, v, l) => h('div', { class: 'r' }, h('i', { style: `background:${c}` }), h('b', {}, v), h('span', {}, l));
    tip.replaceChildren(h('div', { class: 'd' }, `${b.title} · ${b.lives} ไลฟ์`), row('#d98a63', full(b.revenue), 'รายได้'), row('#d9a441', full(b.ads), 'ค่าโฆษณา'));
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)))}px,${Math.round(Math.max(8, y - ht - 12))}px)`;
    tip.classList.add('show');
  }
  const hideTip = () => tip.classList.remove('show');

  function niceMax(v, n) {
    if (v <= 0) return [1, 1];
    const raw = v / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * mag >= raw) * mag;
    return [Math.ceil(v / step - 1e-9) * step, step];
  }
  // Two panels on one time axis: revenue on top, ads below, each with its own honest scale.
  function drawChart(box, data, onPick, animate) {
    const W = box.clientWidth, H = box.clientHeight;
    if (W < 60 || H < 60) return;
    const left = 40, bottom = 18, topPad = 14, gap = 14, plot = H - bottom - topPad - gap;
    const hR = Math.round(plot * .74), hA = plot - hR, y0R = topPad + hR, y0A = y0R + gap + hA;
    const band = (W - left) / data.length, bw = Math.max(1, Math.min(24, band * .66));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'กราฟแท่งรายได้และค่าโฆษณา' });
    const bars = data.map(() => []);
    const panel = (key, y0, ph, ticks, cls) => {
      const [max, step] = niceMax(Math.max(...data.map(d => d[key])), ticks);
      for (let v = 0; v <= max + step / 2; v += step) {
        const y = y0 - v / max * ph;
        svg.append(s('line', { class: v ? 'grid' : 'base', x1: left, x2: W, y1: y, y2: y }));
        if (v || key === 'revenue') svg.append(s('text', { x: left - 7, y: y + 4, 'text-anchor': 'end' }, tickFmt(v)));
      }
      data.forEach((d, i) => {
        const bh = Math.max(0, d[key]) / max * ph;
        if (bh <= 0) return;
        const x = left + band * i + (band - bw) / 2, r = Math.min(4, bw / 2, bh);
        const p = s('path', { class: 'bar ' + cls, d: `M${x},${y0}V${y0 - bh + r}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}V${y0}Z` });
        p.style.animationDelay = Math.min(i * 9, 260) + 'ms';
        bars[i].push(p); svg.append(p);
      });
      return max;
    };
    const maxR = panel('revenue', y0R, hR, hR > 110 ? 3 : 2, 'rev');
    panel('ads', y0A, hA, 1, 'ads');
    // Name only the best day; every other value is in the tooltip and the table.
    const top = data.reduce((m, d, i) => d.revenue > data[m].revenue ? i : m, 0);
    if (data[top].revenue > 0) {
      const x = left + band * (top + .5);
      svg.append(s('text', { x: Math.max(left + 22, Math.min(W - 22, x)), y: y0R - data[top].revenue / maxR * hR - 4, 'text-anchor': 'middle', style: 'fill:var(--ink);font-weight:500' }, compact(data[top].revenue)));
    }
    const every = Math.ceil(26 / band);
    data.forEach((d, i) => { if (i % every === 0) svg.append(s('text', { x: left + band * (i + .5), y: H - 4, 'text-anchor': 'middle' }, !d.monthly && (i === 0 || day(d.from) === 1) && band * every > 38 ? dShort(d.from) : d.label)); });

    const hit = s('rect', { class: 'hit', x: left, y: 0, width: W - left, height: H, tabindex: 0, role: 'slider', 'aria-label': 'เลือกวัน ใช้ปุ่มลูกศร', 'aria-valuemin': 1, 'aria-valuemax': data.length, 'aria-valuenow': data.length });
    svg.append(hit);
    let cur = -1;
    const focus = i => {
      if (cur >= 0) bars[cur].forEach(b => b.classList.remove('hover'));
      cur = i; box.classList.toggle('hot', i >= 0);
      if (i < 0) return hideTip();
      bars[i].forEach(b => b.classList.add('hover'));
      hit.setAttribute('aria-valuenow', i + 1);
      hit.setAttribute('aria-valuetext', `${data[i].title} รายได้ ${full(data[i].revenue)} ค่าโฆษณา ${full(data[i].ads)}`);
      const r = svg.getBoundingClientRect();
      showTip(data[i], r.left + left + band * (i + .5), r.top + y0R - data[i].revenue / maxR * hR);
    };
    const at = e => Math.max(0, Math.min(data.length - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left - left) / band)));
    hit.addEventListener('pointermove', e => { const i = at(e); if (i !== cur) focus(i); });
    hit.addEventListener('pointerleave', () => focus(-1));
    hit.addEventListener('blur', () => focus(-1));
    hit.addEventListener('click', e => { hideTip(); onPick && onPick(data[at(e)]); });
    hit.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); focus(Math.max(0, Math.min(data.length - 1, (cur < 0 ? (step > 0 ? -1 : data.length) : cur) + step))); }
      else if (e.key === 'Enter' && cur >= 0 && onPick) onPick(data[cur]);
    });
    box.classList.toggle('grow', !!animate);
    box.replaceChildren(svg);
  }
  const charts = new Map();
  const ro = new ResizeObserver(list => list.forEach(e => { const c = charts.get(e.target); if (c && (c.w !== e.target.clientWidth || c.h !== e.target.clientHeight)) paint(e.target, false); }));
  function paint(box, animate) {
    const c = charts.get(box);
    c.w = box.clientWidth; c.h = box.clientHeight;
    drawChart(box, c.data, c.pick, animate);
  }
  function chart(parent, data, pick) {
    const old = parent.querySelector('.chart');
    if (!data.length || !data.some(d => d.lives)) { if (old) { ro.unobserve(old); charts.delete(old); } return parent.replaceChildren(empty()); }
    const box = old || h('div', { class: 'chart' });
    if (!old) { parent.replaceChildren(box); ro.observe(box); }
    const key = JSON.stringify(data), before = charts.get(box);
    if (before && before.key === key) return;
    charts.set(box, { data, pick, key });
    paint(box, true);
  }
  function empty() {
    return h('div', { class: 'empty' }, icon('search'), h('span', {}, 'ไม่มีไลฟ์ในช่วงที่เลือก'), h('button', { class: 'btn', type: 'button', onclick: reset }, icon('rotate-ccw'), 'ล้างตัวกรอง'));
  }

  /* ---------- views ---------- */
  function table(cols, rows, foot, opt = {}) {
    const cell = (c, r, i) => h('td', {}, c.cell ? c.cell(r, i) : c.fmt(r[c.key]));
    return h('table', {},
      h('thead', {}, h('tr', {}, cols.map(c => {
        const on = opt.sort && opt.sort.key === c.key;
        return h('th', { scope: 'col', 'aria-sort': on ? (opt.sort.dir < 0 ? 'descending' : 'ascending') : null },
          opt.onSort ? h('button', { type: 'button', 'data-k': c.key, onclick: () => opt.onSort(c.key) }, c.label, icon(on && opt.sort.dir > 0 ? 'arrow-up' : 'arrow-down')) : h('span', {}, c.label));
      }))),
      h('tbody', {}, rows.map((r, i) => h('tr', opt.onRow ? { class: 'go' + (opt.selected && opt.selected(r) ? ' sel' : ''), tabindex: 0, 'aria-label': r.name, onclick: () => opt.onRow(r), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opt.onRow(r); } } } : {}, cols.map(c => cell(c, r, i))))),
      foot && h('tfoot', {}, h('tr', {}, cols.map(c => h('td', {}, c.foot != null ? c.foot : c.fmt ? c.fmt(foot[c.key]) : '')))));
  }
  function put(el, node) { // keep the scroll position and keyboard focus when numbers refresh
    const top = el.scrollTop, a = el.contains(document.activeElement) && document.activeElement;
    const k = a && a.dataset && a.dataset.k;
    el.replaceChildren(node); el.scrollTop = top;
    if (k) { const b = [...el.querySelectorAll('[data-k]')].find(x => x.dataset.k === k); if (b) b.focus({ preventScroll: true }); }
  }
  const bar = (v, max) => h('span', { class: 'track' }, h('i', { style: `width:${max ? Math.max(2, v / max * 100) : 0}%` }));

  function renderKpis(rows, from, to) {
    const t = total(rows), pr = previous(from, to), p = pr && total(select(...pr)), goal = target(from, to);
    const cards = kpiCards('top-', t, p), main = cards[0];
    main.classList.add('main');
    const side = h('div', { class: 'goal' });
    const cmp = pr && p.lives ? `เทียบ ${rangeText(...pr)}` : '';
    if (goal) {
      const d = t.revenue / goal;
      side.append(h('div', { class: 'row' }, h('span', {}, 'เป้าหมาย ' + tickFmt(goal)), h('b', {}, (d * 100).toFixed(1) + '%')),
        h('div', { class: 'meter' + (d >= 1 ? ' done' : ''), role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(1, d) * 100), 'aria-label': 'ความคืบหน้าเทียบเป้าหมาย' }, h('span', { style: `width:${Math.min(100, d * 100)}%` })),
        h('div', { class: 'row' }, d >= 1 ? h('span', { class: 'delta good' }, icon('check'), h('b', {}, `เกินเป้า ${compact(t.revenue - goal)}`)) : h('span', {}, `ขาดอีก ${compact(goal - t.revenue)}`)));
    } else {
      const days = new Set(rows.map(r => r.date)).size;
      side.append(h('div', { class: 'row' }, h('span', {}, 'เฉลี่ยต่อวัน'), h('b', {}, compact(days ? t.revenue / days : 0))),
        h('div', { class: 'row' }, h('span', {}, 'เฉลี่ยต่อไลฟ์'), h('b', {}, compact(t.lives ? t.revenue / t.lives : 0))));
    }
    const col = h('div', {}, [...main.children]);
    col.lastChild.append(cmp ? ' ' + cmp : '');
    main.replaceChildren(col, side);
    $('#kpis').replaceChildren(...cards);
    return t;
  }

  const HOST_COLS = [
    { key: 'name', label: 'โฮสต์', foot: 'รวม', cell: (r, i) => h('span', { class: 'who' }, h('span', { class: 'rk' }, i + 1), avatar(r.name, 's'), r.name) },
    { key: 'hour', label: 'ชั่วโมง', fmt: full }, { key: 'sold', label: 'ชิ้น', fmt: full }, { key: 'revenue', label: 'รายได้', fmt: full },
    { key: 'ctr', label: 'LIVE CTR', fmt: pct }, { key: 'ctor', label: 'CTOR', fmt: pct }, { key: 'gmvh', label: 'GMV/ชม.', fmt: full },
    { key: 'ads', label: 'ค่าโฆษณา', fmt: full }, { key: 'roas', label: 'ROAS', fmt: times }
  ];
  const byKey = ({ key, dir }) => (a, b) => {
    const x = a[key], y = b[key];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; // blanks last
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir;
  };

  function renderLead(hosts, sum) {
    const top = [...hosts].sort((a, b) => b.revenue - a.revenue).slice(0, 5), max = top.length ? top[0].revenue : 0;
    if (!top.length || !max) return $('#lead').replaceChildren(empty());
    $('#lead').replaceChildren(h('div', { class: 'lead' }, top.map(r => h('button', { class: 'lr', type: 'button', title: `รายได้ ${full(r.revenue)} · ค่าโฆษณา ${full(r.ads)}`, onclick: () => openHost(r.name) },
      avatar(r.name), h('span', { class: 'nm' }, r.name),
      h('span', { class: 'bars' }, h('i', { style: `width:${r.revenue / max * 100}%` }), h('i', { class: 'a', style: `width:${r.ads / max * 100}%` })),
      h('span', { class: 'rv' }, compact(r.revenue)), h('span', { class: 'sh' }, share(r.revenue / sum.revenue))))));
  }

  function renderHosts(hosts, sum) {
    if (!hosts.length) return $('#hosts').replaceChildren(empty());
    $('#hostSub').textContent = `${hosts.length} คน · กดชื่อเพื่อดูรายละเอียด`;
    put($('#hosts'), table(HOST_COLS, [...hosts].sort(byKey(state.sort)), sum, {
      sort: state.sort, onRow: r => openHost(r.name),
      onSort: k => { state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : k === 'name' ? 1 : -1 }; renderHosts(hosts, sum); $('#hosts').scrollTop = 0; }
    }));
  }

  function renderGroups(rows, sum) {
    const k = state.group, list = groupBy(rows, k).sort((a, b) => b.revenue - a.revenue);
    $('#grpTitle').textContent = k === 'room' ? 'อันดับห้อง' : 'อันดับประเภทงาน';
    if (!list.length) return $('#groups').replaceChildren(empty());
    const max = list[0].revenue;
    put($('#groups'), table([
      { key: 'name', label: k === 'room' ? 'ห้อง' : 'ประเภทงาน', foot: 'รวม', cell: r => h('b', { style: 'font-weight:500' }, r.name) },
      { key: 'revenue', label: 'รายได้', fmt: compact },
      { key: 'share', label: 'สัดส่วน', foot: '100%', cell: r => h('span', { class: 'cellbar' }, bar(r.revenue, max), h('span', { style: 'min-width:34px' }, share(sum.revenue ? r.revenue / sum.revenue : 0))) },
      { key: 'hour', label: 'ชม.', fmt: full }, { key: 'sold', label: 'ชิ้น', fmt: full }, { key: 'viewers', label: 'ผู้ชม', fmt: compact },
      { key: 'comments', label: 'คอมเมนต์', fmt: compact }, { key: 'ads', label: 'ค่าโฆษณา', fmt: compact }
    ], list, sum, { onRow: r => toggle(k, r.name), selected: r => state.f[k].includes(r.name) }));
  }

  function renderDaily(rows, from, to) {
    const data = buckets(rows, from, to), el = $('#daily'), b = $('#asTable');
    $('#dailyTitle').textContent = 'รายได้และค่าโฆษณา' + (data[0]?.monthly ? 'รายเดือน' : 'รายวัน');
    b.setAttribute('aria-pressed', state.table); b.classList.toggle('on', state.table);
    b.title = state.table ? 'ดูเป็นกราฟ' : 'ดูเป็นตาราง'; b.setAttribute('aria-label', b.title);
    b.firstElementChild.firstElementChild.setAttribute('href', state.table ? '#i-chart-column' : '#i-table-2');
    el.classList.toggle('scroll', state.table);
    if (!state.table) return chart(el, data, d => setRange(d.from, d.to));
    put(el, table([{ key: 'title', label: 'วันที่', foot: 'รวม', cell: r => r.title }, { key: 'lives', label: 'ไลฟ์', fmt: full }, { key: 'revenue', label: 'รายได้', fmt: full }, { key: 'ads', label: 'ค่าโฆษณา', fmt: full }], [...data].reverse(), total(rows)));
  }

  /* ---------- one host ---------- */
  const dlg = $('#dlg');
  function openHost(name) { state.open = name; writeHash(); renderHost(); }
  function closeHost() { state.open = null; writeHash(); if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', () => { if (state.open) { state.open = null; writeHash(); } hideTip(); });
  dlg.addEventListener('click', e => { if (e.target === dlg) closeHost(); });
  function renderHost() {
    const name = state.open;
    if (!name) return;
    if (!state.rows.some(r => r.host === name)) { if (state.rows.length) closeHost(); return; }
    const [from, to] = range(), all = select(from, to, true), rows = all.filter(r => r.host === name), pr = previous(from, to);
    const order = groupBy(all, 'host').sort((a, b) => b.revenue - a.revenue).map(g => g.name), at = order.indexOf(name);
    const go = n => { const x = order[(at + n + order.length) % order.length]; if (x) openHost(x); };
    const data = buckets(rows, from, to);
    const m = info(name), pic = m.photo ? h('img', { class: 'pic', src: asset(`assets/hosts/${m.photo}.webp`), alt: name }) : h('div', { class: 'pic', 'aria-hidden': 'true' }, initials(name));
    if (m.photo) pic.addEventListener('error', () => pic.replaceWith(h('div', { class: 'pic' }, initials(name))), { once: true });
    const job = [...new Set(state.rows.filter(r => r.host === name).slice(-1).map(r => r.job))][0];
    const body = h('div', { class: 'body' });
    const focusId = dlg.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    const ib = (f, ic, label, fn, off) => h('button', { class: 'btn icon', type: 'button', 'data-f': f, title: label, 'aria-label': label, onclick: fn, disabled: off }, icon(ic));
    const same = dlg.open && dlg.dataset.name === name;
    const sheet = h('div', { class: 'sheet', style: dlg.open ? 'animation:none' : '' },
      h('div', { class: 'hero' + (same ? '' : ' fade') }, pic,
        h('div', {}, h('h2', { id: 'dlgName' }, m.alias || name),
          h('div', { class: 'tags' }, [m.alias && `ในชีต: ${name}`, m.level, job, at >= 0 && `อันดับ ${at + 1} จาก ${order.length}`, rangeText(from, to)].filter(Boolean).map(t => h('span', { class: 'tag' }, t)))),
        h('div', { class: 'end' }, ib('prev', 'chevron-left', 'คนก่อนหน้า', () => go(at < 0 ? 0 : -1), order.length < 2), ib('next', 'chevron-right', 'คนถัดไป', () => go(1), order.length < 2), ib('close', 'x', 'ปิด', closeHost))),
      h('div', { class: 'kpis' }, kpiCards('host-', total(rows), pr && total(select(...pr, true).filter(r => r.host === name)))),
      h('section', { class: 'card panel' }, h('div', { class: 'ph' }, h('h2', {}, 'รายได้และค่าโฆษณา' + (data[0]?.monthly ? 'รายเดือน' : 'รายวัน')), h('div', { class: 'end legend' }, h('span', {}, h('i', { style: 'background:var(--clay)' }), 'รายได้'), h('span', {}, h('i', { style: 'background:var(--gold)' }), 'ค่าโฆษณา'))), body),
      h('section', { class: 'card panel' }, h('div', { class: 'ph' }, h('h2', {}, 'ผลงานแยกตามห้อง')), h('div', { class: 'scroll' }, rows.length ? table([
        { key: 'name', label: 'ห้อง', foot: 'รวม', cell: r => r.name }, { key: 'hour', label: 'ชั่วโมง', fmt: full }, { key: 'ctr', label: 'LIVE CTR', fmt: pct }, { key: 'ctor', label: 'CTOR', fmt: pct },
        { key: 'sold', label: 'ชิ้น', fmt: full }, { key: 'revenue', label: 'รายได้', fmt: full }, { key: 'ads', label: 'ค่าโฆษณา', fmt: full },
        { key: 'follow', label: 'Follow rate', fmt: pct }, { key: 'retention', label: 'Retention (วิ)', fmt: full }
      ], groupBy(rows, 'room').sort((a, b) => b.revenue - a.revenue), total(rows)) : null)));
    for (const box of charts.keys()) if (dlg.contains(box)) { ro.unobserve(box); charts.delete(box); }
    dlg.dataset.name = name;
    dlg.replaceChildren(sheet);
    if (!dlg.open) dlg.showModal();
    const f = sheet.querySelector(`[data-f="${focusId || 'close'}"]`);
    if (f && !f.disabled) f.focus({ preventScroll: true });
    if (data.length && rows.length) chart(body, data, null);
    else body.replaceChildren(h('div', { class: 'empty' }, 'ไม่มีไลฟ์ในช่วงที่เลือก'));
  }
  dlg.addEventListener('keydown', e => {
    if (e.target.classList.contains('hit')) return;
    if (e.key === 'ArrowLeft') dlg.querySelector('[data-f=prev]').click();
    if (e.key === 'ArrowRight') dlg.querySelector('[data-f=next]').click();
  });

  /* ---------- filters ---------- */
  let openMenu = null;
  function closeMenu(focus) {
    if (!openMenu) return;
    openMenu.btn.setAttribute('aria-expanded', 'false');
    openMenu.menu.remove();
    if (focus) openMenu.btn.focus();
    openMenu = null;
  }
  document.addEventListener('pointerdown', e => { if (openMenu && !openMenu.box.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', e => {
    if (!openMenu) return;
    if (e.key === 'Escape') { e.preventDefault(); return closeMenu(true); }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!d || e.target.type === 'date') return;
    const items = [...openMenu.menu.querySelectorAll('.opt')], i = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(i + d + items.length) % items.length]?.focus();
  });
  function setupMenu(sel, ic, build) {
    const box = $(sel), label = h('span', { class: 'lbl' });
    const btn = h('button', { class: 'btn', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, icon(ic), label, icon('chevron-down', 'chev'));
    btn.addEventListener('click', () => {
      const again = openMenu && openMenu.btn === btn;
      closeMenu();
      if (again) return;
      const menu = h('div', { class: 'menu' });
      build(menu);
      box.append(menu);
      btn.setAttribute('aria-expanded', 'true');
      openMenu = { btn, menu, box };
      const f = menu.querySelector('input:not([type=date])');
      if (f && matchMedia('(hover:hover)').matches) f.focus();
    });
    box.append(btn);
    return (text, on) => { label.textContent = text; btn.classList.toggle('on', on); };
  }
  const option = (label, on, fn, lead, note, role) => h('button', { class: 'opt', type: 'button', role: role || 'menuitemcheckbox', 'aria-checked': on, onclick: fn }, lead, h('span', { class: 'grow' }, label), note && h('small', {}, note), icon('check', 'tick'));

  const setDateLabel = setupMenu('#f-date', 'calendar', menu => {
    for (const [id, label, fn] of PRESETS) menu.append(option(label, state.f.preset === id, () => { state.f.preset = id; closeMenu(true); update(); }, null, rangeText(...fn()), 'menuitemradio'));
    const [a, b] = range();
    const from = h('input', { type: 'date', value: a }), to = h('input', { type: 'date', value: b });
    const apply = () => { if (from.value && to.value) setRange(...[from.value, to.value].sort()); };
    from.addEventListener('change', apply); to.addEventListener('change', apply);
    menu.append(h('hr'), h('div', { class: 'range' }, h('label', {}, 'ตั้งแต่', from), h('label', {}, 'ถึง', to)));
  });
  function listMenu(key, all) {
    return menu => {
      const list = h('div', { class: 'list' }), names = [...new Set(state.rows.map(r => r[key]))];
      const [from, to] = range(), inRange = new Map();
      for (const r of state.rows) if (r.date >= from && r.date <= to) inRange.set(r[key], (inRange.get(r[key]) || 0) + 1);
      names.sort((x, y) => key === 'host' ? (inRange.get(y) || 0) - (inRange.get(x) || 0) || x.localeCompare(y) : x.localeCompare(y));
      const draw = q => {
        const hit = names.filter(n => !q || (n + ' ' + (info(n).alias || '')).toLowerCase().includes(q));
        list.replaceChildren(...(q ? [] : [option(all, !state.f[key].length, () => { state.f[key] = []; draw(''); update(); })]),
          ...hit.map(n => option(n, state.f[key].includes(n), e => { const el = e.currentTarget; toggle(key, n); el.setAttribute('aria-checked', state.f[key].includes(n)); if (!q) list.firstChild.setAttribute('aria-checked', !state.f[key].length); }, key === 'host' ? avatar(n, 's') : null, `${inRange.get(n) || 0} ไลฟ์`)));
        if (!hit.length) list.append(h('p', { style: 'padding:14px;color:var(--ink2)' }, 'ไม่พบชื่อนี้'));
      };
      if (key === 'host') menu.append(h('label', { class: 'find' }, icon('search'), h('input', { type: 'text', placeholder: 'ค้นหาชื่อ', 'aria-label': 'ค้นหาชื่อโฮสต์', oninput: e => draw(e.target.value.trim().toLowerCase()) })));
      menu.append(list);
      draw('');
    };
  }
  const setLabel = { host: setupMenu('#f-host', 'users', listMenu('host', 'ทุกคน')), room: setupMenu('#f-room', 'door-open', listMenu('room', 'ทุกห้อง')), job: setupMenu('#f-job', 'briefcase', listMenu('job', 'ทุกประเภท')) };
  const NAMES = { host: ['โฮสต์', 'คน'], room: ['ห้อง', 'ห้อง'], job: ['ประเภทงาน', 'ประเภท'] };

  function toggle(key, v) {
    const l = state.f[key];
    state.f[key] = l.includes(v) ? l.filter(x => x !== v) : [...l, v];
    update();
  }
  function setRange(a, b) { state.f.preset = ''; state.f.from = a; state.f.to = b; update(); }
  function reset() { closeMenu(); state.f = structuredClone(DEFAULT); update(); }
  $('#reset').addEventListener('click', reset);
  $('#asTable').addEventListener('click', () => { state.table = !state.table; const el = $('#daily'), c = el.querySelector('.chart'); if (c) { ro.unobserve(c); charts.delete(c); } el.replaceChildren(); render(); });

  const seg = $('#grpSeg'), ink = h('span', { class: 'ink' });
  seg.append(ink, ...[['room', 'ห้อง'], ['job', 'ประเภทงาน']].map(([k, t]) => h('button', { type: 'button', 'data-g': k, onclick: () => { state.group = k; $('#groups').scrollTop = 0; render(); } }, t)));
  function moveInk() {
    for (const b of seg.querySelectorAll('button')) {
      const on = b.dataset.g === state.group;
      b.setAttribute('aria-pressed', on);
      if (on) { ink.style.width = b.offsetWidth + 'px'; ink.style.transform = `translateX(${b.offsetLeft}px)`; }
    }
  }
  addEventListener('resize', moveInk);
  document.fonts?.ready.then(moveInk);

  /* ---------- render ---------- */
  function update() { writeHash(); render(); }
  function render() {
    const [from, to] = range(), f = state.f, preset = PRESETS.find(p => p[0] === f.preset);
    setDateLabel(preset ? `${preset[1]} · ${rangeText(from, to)}` : rangeText(from, to), f.preset !== 'month');
    for (const k in setLabel) setLabel[k](!f[k].length ? NAMES[k][0] : f[k].length === 1 ? f[k][0] : `${f[k].length} ${NAMES[k][1]}`, !!f[k].length);
    $('#reset').hidden = f.preset === 'month' && !f.host.length && !f.room.length && !f.job.length;
    const rows = select(from, to), sum = renderKpis(rows, from, to), hosts = groupBy(rows, 'host');
    renderDaily(rows, from, to); renderLead(hosts, sum); renderHosts(hosts, sum); renderGroups(rows, sum);
    if (!hosts.length) $('#hostSub').textContent = '';
    moveInk(); renderHost();
  }
  function renderStatus() {
    const el = $('#status'), t = state.savedAt && new Date(state.savedAt);
    const time = t && new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }).format(t);
    const date = t && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(t);
    const when = t ? (date === today() ? time : `${dShort(date)} ${time}`) : '';
    el.className = 'status ' + (state.failed ? 'stale' : state.live ? 'live' : '');
    el.lastElementChild.textContent = state.failed ? (t ? `ใช้ข้อมูลเมื่อ ${when}` : 'โหลดข้อมูลไม่ได้') : state.live ? `อัปเดต ${when}` : 'กำลังโหลดข้อมูลสด';
    el.title = state.failed ? 'ยังเชื่อมต่อ Google Sheet ไม่ได้ ระบบจะลองใหม่ให้เอง' : '';
    $('#refresh').classList.toggle('spin', state.loading);
  }

  /* ---------- loading: saved copy first, then live ---------- */
  const KEY = 'kitbeez-v1';
  function accept(rows, savedAt) {
    const changed = rows.length !== state.rows.length || JSON.stringify(D.pack(rows)) !== JSON.stringify(D.pack(state.rows));
    state.rows = rows; state.savedAt = savedAt;
    return changed;
  }
  function loadSaved() {
    const found = [window.KB_SNAPSHOT];
    try { found.push(JSON.parse(localStorage.getItem(KEY))); } catch { /* storage blocked or damaged */ }
    const best = found.filter(x => x && Array.isArray(x.rows) && x.rows.length).sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt))[0];
    if (best) accept(D.unpack(best.rows), +new Date(best.savedAt));
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function viaScript() {
    return new Promise((ok, no) => {
      const el = document.createElement('script'), done = fn => x => { clearTimeout(timer); el.remove(); fn(x); };
      const timer = setTimeout(() => done(no)(new Error('Timed out')), 20000);
      window.kbSheet = done(ok);
      el.onerror = done(() => no(new Error('Could not reach Google Sheet')));
      el.src = D.jsonUrl('kbSheet');
      document.head.append(el);
    }).then(D.parseJSON);
  }
  async function viaFetch(signal) {
    const res = await fetch(D.CSV_URL, { signal, cache: 'no-store', credentials: 'omit' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return D.parseSheet(await res.text());
  }
  async function getLive() {
    let last;
    for (let i = 0; i < 3; i++) {
      if (i) await wait(1500 * 2 ** (i - 1) + Math.random() * 800);
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
      try {
        const rows = await (location.protocol === 'file:' ? viaScript() : viaFetch(stop.signal));
        // A sudden big drop means a half-loaded or half-edited sheet: keep the good copy.
        if (rows.length < state.rows.length * .7) throw new Error(`Only ${rows.length} rows, had ${state.rows.length}`);
        return rows;
      } catch (e) { last = e; } finally { clearTimeout(timer); }
    }
    throw last;
  }
  let lastTry = 0;
  async function refresh() {
    if (state.loading) return;
    state.loading = true; lastTry = Date.now(); renderStatus();
    try {
      const changed = accept(await getLive(), Date.now());
      state.live = true; state.failed = false;
      if (changed) render();
      try { if (changed || !localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify({ savedAt: state.savedAt, rows: D.pack(state.rows) })); } catch { /* storage full */ }
    } catch (e) {
      console.warn('Live data unavailable:', e.message);
      state.failed = true;
      if (!state.rows.length) render();
    }
    state.loading = false; renderStatus();
  }
  $('#refresh').addEventListener('click', refresh);
  const every = CFG.refreshMinutes * 60000;
  setInterval(() => { if (!document.hidden && Date.now() - lastTry >= (state.failed ? 60000 : every)) refresh(); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastTry > 60000) refresh(); });
  addEventListener('online', refresh);
  addEventListener('hashchange', () => { readHash(); if (!state.open && dlg.open) dlg.close(); render(); });
  addEventListener('scroll', hideTip, true);

  readHash();
  loadSaved();
  if (state.rows.length) render();
  renderStatus();
  refresh();
})();
