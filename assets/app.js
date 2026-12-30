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
  const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const full = n => n == null ? '–' : nf0.format(n);
  const compact = n => n == null ? '–' : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : nf0.format(n);
  const tickFmt = n => n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(n);
  const pct = n => n == null ? '–' : (n * 100).toFixed(2) + '%';
  const share = n => (n * 100).toFixed(n >= .0995 || n === 0 ? 0 : 1) + '%';
  const pct1 = n => n == null ? '–' : (n * 100).toFixed(1) + '%';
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

  // Every abbreviation on the page: short Thai gloss shown under it, and the full meaning for the glossary.
  const TERMS = {
    gmvh: ['GMV/ชม.', 'รายได้ต่อชั่วโมง', 'รายได้เฉลี่ยต่อการไลฟ์ 1 ชั่วโมง (GMV = ยอดขายรวม)', 'ทำยอดต่อชั่วโมง', 'ต่อชั่วโมง'],
    ctr: ['LIVE CTR', 'ดูไลฟ์แล้วกดดูสินค้า', 'คนเข้ามาดูไลฟ์ 100 ครั้ง กดดูสินค้ากี่ครั้ง ยิ่งสูงแปลว่าคนดูสนใจสินค้าที่โชว์', 'ชวนกดดูสินค้า', 'กดดูสินค้า'],
    ctor: ['CTOR', 'กดดูแล้วซื้อ', 'กดดูสินค้า 100 ครั้ง กลายเป็นคำสั่งซื้อกี่ครั้ง ยิ่งสูงแปลว่าปิดการขายเก่ง', 'ปิดการขาย', 'กดแล้วซื้อ'],
    adShare: ['% แอด', 'ค่าแอดต่อยอดขาย', 'ค่าโฆษณาคิดเป็นกี่ % ของยอดขาย ยิ่งต่ำยิ่งประหยัด', '', 'ของยอดขาย'],
    roas: ['ROAS', 'ยอดขายต่อค่าแอด', 'ค่าโฆษณา 1 บาท ได้ยอดขายกลับมากี่บาท เช่น 9x = ได้ 9 บาท ยิ่งสูงยิ่งคุ้ม', 'คุ้มค่าแอด', 'ยอดต่อแอด'],
    follow: ['Follow rate', 'ดูแล้วกดติดตาม', 'คนดูไลฟ์ 100 คน กดติดตามร้านกี่คน'],
    retention: ['Retention', 'ดูนานกี่วินาที', 'คนดูอยู่ในไลฟ์เฉลี่ยกี่วินาที']
  };
  const gloss = (k, tight) => TERMS[k] && h('small', { class: 'ex' }, (tight && TERMS[k][4]) || TERMS[k][1]);
  const CMP_BY = [['host', 'คนไลฟ์'], ['room', 'ห้อง']];
  const CMP_VS = [['room', 'ห้อง'], ['week', 'รายวีค'], ['month', 'รายเดือน'], ['dow', 'วันในสัปดาห์']];
  const CMP_M = [['revenue', 'รายได้', compact], ['hour', 'ชั่วโมง', n => n == null ? '–' : nf1.format(n)], ['gmvh', 'GMV/ชม.', compact], ['ctor', 'CTOR', pct1], ['adShare', '% แอด', pct1], ['roas', 'ROAS', n => n == null ? '–' : n.toFixed(1) + 'x']];

  /* ---------- state ---------- */
  const DEFAULT = { preset: 'month', from: '', to: '', host: [], room: [], job: [] };
  const state = {
    rows: [], savedAt: 0, live: false, failed: false, loading: false,
    f: structuredClone(DEFAULT), sort: { key: 'revenue', dir: -1 }, group: 'room', table: false, chart: 'line', open: null, page: 'overview', rank: 'revenue', cmp: { by: 'host', vs: 'room', m: 'gmvh', sort: null }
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
    state.page = ['hosts', 'compare', 'forecast'].includes(q.get('page')) ? q.get('page') : 'overview';
    const pick = (k, list, or) => list.some(x => x[0] === q.get(k)) ? q.get(k) : or;
    state.cmp = { by: pick('by', CMP_BY, 'host'), vs: pick('vs', CMP_VS, 'room'), m: pick('m', CMP_M, 'gmvh'), sort: null };
    if (state.cmp.by === 'room' && state.cmp.vs === 'room') state.cmp.vs = 'week';
  }
  function writeHash(push) {
    const q = new URLSearchParams(), f = state.f;
    if (!f.preset) q.set('d', f.from + '~' + f.to); else if (f.preset !== 'month') q.set('p', f.preset);
    for (const k of ['host', 'room', 'job']) f[k].forEach(v => q.append(k, v));
    if (state.page !== 'overview') q.set('page', state.page);
    if (state.page === 'compare') for (const k of ['by', 'vs', 'm']) q.set(k, state.cmp[k]);
    if (state.open) q.set('view', state.open);
    const t = q.toString();
    history[push ? 'pushState' : 'replaceState'](null, '', t ? '#' + t : location.pathname + location.search);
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
    let paid = 0; // revenue from lives that have an ad cost, so a blank cost cannot inflate ROAS
    for (const k of AVGS) { t[k] = 0; n[k] = 0; }
    for (const r of rows) {
      for (const k of SUMS) t[k] += r[k] || 0;
      if (r.ads > 0) paid += r.revenue || 0;
      for (const k of AVGS) if (r[k] != null) { t[k] += r[k]; n[k]++; }
    }
    for (const k of AVGS) t[k] = n[k] ? t[k] / n[k] : null;
    t.adShare = t.ads && t.revenue ? t.ads / t.revenue : null;
    t.roas = t.ads ? paid / t.ads : null;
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
      const p = Math.min(1, (t - t0) / 1100), e = p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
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
      return h('div', { class: 'card kpi' }, h('div', { class: 'k' }, icon(ic), label), v,
        k === 'ads' && t.adShare != null && h('div', { class: 'adp' }, h('b', {}, pct1(t.adShare)), ' ของยอดขาย'), k === 'roas' && h('div', { class: 'adp', title: TERMS.roas[2] }, 'ต่อค่าแอด 1 บาท'), delta(t[k], p ? p[k] : null, good));
    });
  }

  const tip = $('#tip');
  function showTip(b, x, y) {
    tipAt(`${b.title} · ${b.lives} ไลฟ์`, [['#d98a63', full(b.revenue), 'รายได้'], ['#d9a441', full(b.ads), b.revenue ? `ค่าโฆษณา (${pct1(b.ads / b.revenue)})` : 'ค่าโฆษณา']], x, y);
  }
  function tipAt(title, list, x, y) {
    tip.replaceChildren(h('div', { class: 'd' }, title), ...list.map(([c, v, l]) => h('div', { class: 'r' }, h('i', { style: `background:${c}` }), h('b', {}, v), h('span', {}, l))));
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    tip.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)))}px,${Math.round(Math.max(8, y - ht - 12))}px)`;
    tip.classList.add('show');
  }
  const hideTip = () => tip.classList.remove('show');

  const short = n => n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 2 : 1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n < 1e4 ? 1 : 0) + 'K' : nf0.format(n);
  const ruler = document.createElement('canvas').getContext('2d');
  const widthOf = (t, size) => { ruler.font = `500 ${size}px Prompt, sans-serif`; return ruler.measureText(t).width; };
  let clearHover = () => {};
  // Two rows on one time axis: revenue on top, ads below, each with its own scale.
  // Values are written on the points, so no scale lines are needed.
  function drawChart(box, data, onPick, animate) {
    const W = box.clientWidth, H = box.clientHeight;
    if (W < 60 || H < 60) return;
    const daily = !data[0].monthly, small = W < 480, left = small ? 4 : 62, right = small ? 4 : 8, bottom = daily ? 31 : 19;
    const topPad = small ? 34 : 18, gap = small ? 38 : 24, plot = H - bottom - topPad - gap;
    const hR = Math.round(plot * .68), hA = plot - hR, y0R = topPad + hR, y0A = y0R + gap + hA;
    const band = (W - left - right) / data.length, size = small ? 10.5 : Math.max(10, Math.min(12, 10 * (band - 1.5) / widthOf(daily ? '888K' : '88.8M', 10)));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `กราฟ${state.chart === 'bar' ? 'แท่ง' : 'เส้น'}รายได้และค่าโฆษณา` });
    const dots = data.map(() => []), best = data.reduce((m, d, i) => d.revenue > data[m].revenue ? i : m, 0);
    const mid = i => left + band * (i + .5);
    if (daily) data.forEach((d, i) => { const w = utc(d.from).getUTCDay(); if (w === 0 || w === 6) svg.append(s('rect', { class: 'wk', x: left + band * i, y: topPad - 14, width: band + .5, height: H - topPad + 14 })); });
    data.forEach((d, i) => { if (i) svg.append(s('line', { class: 'col', x1: left + band * i, x2: left + band * i, y1: topPad - 14, y2: H })); });
    const cross = s('line', { class: 'cross', y1: topPad - 10, y2: y0A });
    svg.append(cross);
    const panel = (key, y0, ph, cls, name) => {
      const max = Math.max(1, ...data.map(d => d[key])), used = data.filter(d => d.lives), avg = used.reduce((t, d) => t + d[key], 0) / (used.length || 1);
      const Y = d => y0 - Math.max(0, d[key]) / max * ph, ya = y0 - avg / max * ph;
      svg.append(s('line', { class: 'base', x1: left, x2: W, y1: y0, y2: y0 }), s('line', { class: 'avg', x1: left, x2: W, y1: ya, y2: ya }));
      // Days without a live are gaps in the line, not zeros.
      const bars = state.chart === 'bar', runs = [];
      if (bars) data.forEach((d, i) => {
        const bh = y0 - Y(d);
        if (bh <= 0) return;
        const bw = Math.max(2, Math.min(daily ? 30 : 56, band * .68)), x = mid(i) - bw / 2, q = Math.min(4, bw / 2, bh);
        const c = s('path', { class: 'bar ' + cls, d: `M${x},${y0}V${y0 - bh + q}q0,${-q} ${q},${-q}h${bw - 2 * q}q${q},0 ${q},${q}V${y0}Z` });
        c.style.animationDelay = Math.min(i * 18, 520) + 'ms';
        dots[i].push(c); svg.append(c);
      });
      else {
      data.forEach((d, i) => { if (!d.lives) return; const l = runs[runs.length - 1]; l && l[l.length - 1] === i - 1 ? l.push(i) : runs.push([i]); });
      for (const run of runs) {
        const pts = run.map(i => `${mid(i).toFixed(1)},${Y(data[i]).toFixed(1)}`).join('L');
        if (run.length > 1) svg.append(s('path', { class: 'area ' + cls, d: `M${mid(run[0])},${y0}L${pts}L${mid(run[run.length - 1])},${y0}Z` }), s('path', { class: 'line ' + cls, d: 'M' + pts, pathLength: 1 }));
      }
      data.forEach((d, i) => { if (d.lives) { const c = s('circle', { class: 'dot ' + cls + (small && daily && i !== best ? ' quiet' : ''), cx: mid(i), cy: Y(d), r: band < 16 ? 2 : 3.5 }); dots[i].push(c); svg.append(c); } });
      }
      if (small) {
        const t = s('text', { x: 2, y: y0 - ph - 20 });
        t.append(s('tspan', { class: 'nm' }, name), s('tspan', { dx: 6 }, 'เฉลี่ย ' + short(avg)));
        svg.append(t);
      } else {
        const ny = Math.min(ya, y0 - 17);
        svg.append(s('text', { x: 0, y: ny - 1, class: 'nm' }, name), s('text', { x: 0, y: ny + 13 }, 'เฉลี่ย ' + short(avg)));
      }
      // Largest values get their label first; a label that would touch another one is left to the tooltip.
      // A narrow screen labels only the turning points: peaks above the line, dips below it.
      const placed = [], v0 = i => data[i] && data[i].lives ? data[i][key] : null;
      const turn = i => { const a = v0(i - 1), b = v0(i + 1), v = v0(i); return (a == null || v >= a) && (b == null || v >= b) || a != null && b != null && v < a && v < b; };
      data.map((d, i) => [d[key], i]).filter(x => x[0] > 0 && (!small || !daily || turn(x[1]))).sort((a, b) => b[0] - a[0]).forEach(([v, i]) => {
        const t = short(v), w = widthOf(t, size), y1 = Y(data[i]), x = Math.max(left + w / 2, Math.min(W - w / 2, mid(i)));
        const near = [data[i - 1], data[i + 1]].filter(d => d && d.lives), dip = !bars && near.length && near.every(d => d[key] > v) && y1 + size + 7 < y0;
        const y = dip ? y1 + size + 4 : y1 - (bars ? 4 : 7);
        if (small && !bars && !dip && near.length === 2 && near.every(d => d[key] > v)) return;
        // On a phone the label is wider than its bar, so only bars that top their neighbours get one
        if (small && bars && near.some(d => d[key] > v)) return;
        if (placed.some(q => Math.abs(q.x - x) < (q.w + w) / 2 + (small ? 5 : 0) && Math.abs(q.y - y) < size + 1)) return;
        placed.push({ x, y, w });
        svg.append(s('text', { class: 'val' + (key === 'revenue' && i === best ? ' top' : ''), x, y, 'text-anchor': 'middle', style: `font-size:${size}px` }, t));
      });
      return Y;
    };
    const Y = panel('revenue', y0R, hR, 'rev', 'รายได้');
    panel('ads', y0A, hA, 'ads', 'โฆษณา');
    const every = Math.ceil((small ? 21 : 17) / band);
    data.forEach((d, i) => {
      if (i % every) return;
      svg.append(s('text', { x: mid(i), y: y0A + 15, 'text-anchor': 'middle', class: 'dn' }, d.label));
      if (daily) svg.append(s('text', { x: Math.max(left + 8, mid(i)), y: y0A + 28, 'text-anchor': 'middle', style: 'font-size:10px' }, i === 0 || day(d.from) === 1 ? mon(d.from) : band * every > 20 ? DOW[utc(d.from).getUTCDay()] : ''));
    });

    const hit = s('rect', { class: 'hit', x: left, y: 0, width: W - left - right, height: H, tabindex: 0, role: 'slider', 'aria-label': 'เลือกวัน ใช้ปุ่มลูกศร', 'aria-valuemin': 1, 'aria-valuemax': data.length, 'aria-valuenow': data.length });
    svg.append(hit);
    let cur = -1, touch = false;
    const focus = i => {
      if (cur >= 0) dots[cur].forEach(b => b.classList.remove('hover'));
      cur = i; cross.classList.toggle('on', i >= 0); box.classList.toggle('hot', i >= 0);
      if (i < 0) return hideTip();
      clearHover = () => focus(-1);
      dots[i].forEach(b => b.classList.add('hover'));
      cross.setAttribute('x1', mid(i)); cross.setAttribute('x2', mid(i));
      hit.setAttribute('aria-valuenow', i + 1);
      hit.setAttribute('aria-valuetext', `${data[i].title} รายได้ ${full(data[i].revenue)} ค่าโฆษณา ${full(data[i].ads)}`);
      const r = svg.getBoundingClientRect();
      showTip(data[i], r.left + mid(i), r.top + (small ? topPad - 8 : Y(data[i])));
    };
    const at = e => Math.max(0, Math.min(data.length - 1, Math.floor((e.clientX - svg.getBoundingClientRect().left - left) / band)));
    // With a finger, a tap or drag reads the values; with a mouse, hovering reads and a click opens that day.
    hit.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; if (touch) focus(at(e)); });
    hit.addEventListener('pointermove', e => { const i = at(e); if (i !== cur) focus(i); });
    hit.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') focus(-1); });
    hit.addEventListener('blur', () => focus(-1));
    hit.addEventListener('click', e => { if (touch) return; hideTip(); onPick && onPick(data[at(e)]); });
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
    if (c.draw) return c.draw(box, animate);
    drawChart(box, c.data, c.pick, animate);
  }
  function chart(parent, data, pick) {
    const old = parent.querySelector('.chart');
    if (!data.length || !data.some(d => d.lives)) { if (old) { ro.unobserve(old); charts.delete(old); } return parent.replaceChildren(empty()); }
    const box = old || h('div', { class: 'chart' });
    if (!old) { parent.replaceChildren(box); ro.observe(box); }
    const key = state.chart + JSON.stringify(data), before = charts.get(box);
    if (before && before.key === key) return;
    charts.set(box, { data, pick, key });
    paint(box, true);
  }
  document.fonts?.ready.then(() => { for (const b of charts.keys()) paint(b, false); }); // label widths depend on the font
  function empty() {
    return h('div', { class: 'empty' }, icon('search'), h('span', {}, 'ไม่มีไลฟ์ในช่วงที่เลือก'), h('button', { class: 'btn', type: 'button', onclick: reset }, icon('rotate-ccw'), 'ล้างตัวกรอง'));
  }

  /* ---------- views ---------- */
  function table(cols, rows, foot, opt = {}) {
    const cell = (c, r, i) => h('td', { class: c.wide ? 'wide' : null }, c.cell ? c.cell(r, i) : c.fmt(r[c.key]));
    return h('table', {},
      h('thead', {}, h('tr', {}, cols.map(c => {
        const on = opt.sort && opt.sort.key === c.key;
        return h('th', { class: c.wide ? 'wide' : null, scope: 'col', 'aria-sort': on ? (opt.sort.dir < 0 ? 'descending' : 'ascending') : null },
          opt.onSort ? h('button', { type: 'button', 'data-k': c.key, onclick: () => opt.onSort(c.key) }, h('span', { class: 'tl', title: TERMS[c.key] ? TERMS[c.key][2] : null }, c.label, gloss(c.key, true)), icon(on && opt.sort.dir > 0 ? 'arrow-up' : 'arrow-down')) : h('span', { title: TERMS[c.key] ? TERMS[c.key][2] : null }, h('span', { class: 'tl' }, c.label, gloss(c.key, true))));
      }))),
      h('tbody', {}, rows.map((r, i) => h('tr', opt.onRow ? { class: 'go' + (opt.selected && opt.selected(r) ? ' sel' : ''), tabindex: 0, 'aria-label': r.name, onclick: () => opt.onRow(r), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opt.onRow(r); } } } : {}, cols.map(c => cell(c, r, i))))),
      foot && h('tfoot', {}, h('tr', {}, cols.map(c => h('td', { class: c.wide ? 'wide' : null }, c.foot != null ? c.foot : c.fmt ? c.fmt(foot[c.key]) : '')))));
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
    { key: 'name', label: 'โฮสต์', foot: 'รวม', cell: (r, i) => h('span', { class: 'who' }, h('span', { class: 'rk' }, i + 1), avatar(r.name, 'm'), r.name) },
    { key: 'hour', wide: true, label: 'ชั่วโมง', fmt: full }, { key: 'sold', wide: true, label: 'ชิ้น', fmt: full }, { key: 'revenue', label: 'รายได้', fmt: full },
    { key: 'ctr', wide: true, label: 'LIVE CTR', fmt: pct }, { key: 'ctor', wide: true, label: 'CTOR', fmt: pct }, { key: 'gmvh', label: 'GMV/ชม.', fmt: full },
    { key: 'ads', wide: true, label: 'ค่าโฆษณา', fmt: full }, { key: 'adShare', wide: true, label: '% แอด', fmt: pct1 }, { key: 'roas', label: 'ROAS', fmt: times }
  ];
  const byKey = ({ key, dir }) => (a, b) => {
    const x = a[key], y = b[key];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; // blanks last
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir;
  };

  // Large photo, or large initials when there is no photo yet.
  function portrait(name) {
    const m = info(name), blank = () => h('span', { class: 'pt blank', 'aria-hidden': 'true' }, initials(name));
    if (!m.photo) return blank();
    const img = h('img', { class: 'pt', src: asset(`assets/hosts/${m.photo}.webp`), alt: '', decoding: 'async', style: `object-position:${m.face || '50% 30%'}` });
    img.addEventListener('error', () => img.replaceWith(blank()), { once: true });
    return img;
  }
  function renderLead(hosts, sum) {
    const top = [...hosts].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
    if (!top.length || !top[0].revenue) return $('#lead').replaceChildren(empty());
    $('#lead').replaceChildren(h('div', { class: 'lead' }, top.map((r, i) => h('button', { class: 'lc', type: 'button', title: `รายได้ ${full(r.revenue)} · ค่าโฆษณา ${full(r.ads)}`, onclick: () => openHost(r.name) },
      h('span', { class: 'ph0' }, portrait(r.name), h('span', { class: 'rank' }, i + 1)),
      h('span', { class: 'nm' }, r.name), h('span', { class: 'rv' }, compact(r.revenue)), h('span', { class: 'sh' }, share(r.revenue / sum.revenue)), h('span', { class: 'lb' }, h('i', { style: `width:${r.revenue / top[0].revenue * 100}%` }))))),
      h('button', { class: 'btn more', type: 'button', onclick: () => { goPage('hosts'); scrollTo(0, 0); } }, `ดูครบ ${hosts.length} คน`, icon('chevron-right')));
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
      { key: 'hour', wide: true, label: 'ชั่วโมง', fmt: full }, { key: 'sold', wide: true, label: 'ชิ้น', fmt: full }, { key: 'viewers', wide: true, label: 'ผู้ชม', fmt: compact },
      { key: 'ads', wide: true, label: 'ค่าโฆษณา', fmt: compact }, { key: 'adShare', label: '% แอด', fmt: pct1 }
    ], list, sum, { onRow: r => toggle(k, r.name), selected: r => state.f[k].includes(r.name) }));
  }

  const dailyTitle = data => ['รายได้', h('span', { class: 'extra' }, 'และค่าโฆษณา'), data[0]?.monthly ? 'รายเดือน' : 'รายวัน'];
  function renderDaily(rows, from, to) {
    const data = buckets(rows, from, to), el = $('#daily');
    $('#dailyTitle').replaceChildren(...dailyTitle(data));
    el.classList.toggle('scroll', state.table);
    if (state.table) for (const c of el.querySelectorAll('.chart')) { ro.unobserve(c); charts.delete(c); }
    if (!state.table) return chart(el, data, d => setRange(d.from, d.to));
    put(el, table([{ key: 'title', label: 'วันที่', foot: 'รวม', cell: r => r.title }, { key: 'lives', label: 'ไลฟ์', fmt: full }, { key: 'revenue', label: 'รายได้', fmt: full }, { key: 'ads', label: 'ค่าโฆษณา', fmt: full }, { key: 'adShare', wide: true, label: '% แอด', fmt: pct1 }], [...data].reverse().map(d => ({ ...d, adShare: d.revenue ? d.ads / d.revenue : null })), total(rows)));
  }

  /* ---------- hosts: everyone, then one person ---------- */
  function openHost(name) { state.open = name; writeHash(true); render(); scrollTo(0, 0); }
  function closeHost() { state.open = null; writeHash(true); render(); }
  function goPage(p) { state.page = p; state.open = null; writeHash(true); render(); }

  const SKILLS = [['gmvh', 'GMV/ชม.', compact], ['ctr', 'LIVE CTR', pct], ['ctor', 'CTOR', pct], ['roas', 'ROAS', times]];
  // How far above or below the whole team, for the same dates and filters.
  const versus = (t, team, k) => t[k] == null || !team[k] ? null : t[k] / team[k] - 1;
  const tone = d => d >= .05 ? 'good' : d <= -.05 ? 'bad' : 'near'; // within 5% counts as the same as the team
  function strengths(t, team) {
    if (t.lives < 3) return ['ไลฟ์ยังน้อย', ''];
    const top = SKILLS.map(([k]) => [versus(t, team, k), TERMS[k][3]]).filter(x => x[0] != null && x[0] >= .05).sort((a, b) => b[0] - a[0]);
    return top.length ? ['เด่น ' + top.slice(0, 2).map(x => x[1]).join(', '), 'good'] : ['ยังไม่มีด้านที่เด่นกว่าทีม', ''];
  }
  const signed = d => `${d >= 0 ? '+' : '−'}${Math.abs(d * 100).toFixed(0)}%`;
  const WORD = { good: 'สูงกว่าทีม', bad: 'ต่ำกว่าทีม', near: 'ใกล้เคียงทีม' };
  const mark = d => d == null || tone(d) === 'near' ? null : h('span', { class: 'mk ' + tone(d) }, icon(d >= 0 ? 'arrow-up' : 'arrow-down'), h('span', { class: 'sr' }, WORD[tone(d)]));

  const RANKS = [['revenue', 'รายได้'], ['hour', 'ชั่วโมง'], ...SKILLS.map(([k, t]) => [k, t])];
  function renderGallery(rows, from, to) {
    const el = $('#p-hosts'), team = total(select(from, to, true)), pr = previous(from, to), before = new Map(pr ? groupBy(select(...pr), 'host').map(g => [g.name, g]) : []);
    const list = groupBy(rows, 'host').sort(byKey({ key: state.rank, dir: -1 }));
    const old = el.querySelector('.gal'), top = old ? old.scrollTop : 0, held = document.activeElement?.dataset?.r;
    const bar = segment(RANKS, state.rank, k => { state.rank = k; el.querySelector('.gal').scrollTop = 0; render(); }, 'r');
    el.replaceChildren(
      h('div', { class: 'gbar' }, h('h2', {}, `โฮสต์ ${list.length} คน`), h('span', { class: 'sub' + (TERMS[state.rank] ? ' tell' : '') }, TERMS[state.rank] ? `${TERMS[state.rank][0]} = ${TERMS[state.rank][2]}` : 'ลูกศรเทียบกับค่าเฉลี่ยทีม'), h('div', { class: 'end' }, h('span', { class: 'sub' }, 'เรียงตาม'), bar)),
      list.length ? h('div', { class: 'gal scroll' }, list.map((g, i) => {
        const p = before.get(g.name), [text, good] = strengths(g, team);
        return h('button', { class: 'card gc', type: 'button', onclick: () => openHost(g.name) },
          h('span', { class: 'ph0' }, portrait(g.name), h('span', { class: 'rank' }, i + 1)),
          h('span', { class: 'gi' },
            h('span', { class: 'gn' }, h('b', {}, g.name), h('small', { class: 'hrs' }, h('b', {}, `${nf1.format(g.hour)} ชม.`), ` · ${g.lives} ไลฟ์`)),
            h('span', { class: 'gr' }, h('b', {}, compact(g.revenue)), pr ? (p && p.revenue ? delta(g.revenue, p.revenue, 1) : h('small', {}, 'ไม่มีช่วงก่อนหน้า')) : null),
            state.rank !== 'revenue' && h('span', { class: 'gk' }, SKILLS.filter(x => x[0] === state.rank).map(([k, t, f]) => [`${t} `, h('b', {}, f(g[k])), mark(versus(g, team, k))]).flat()),
            h('span', { class: 'gs' }, SKILLS.map(([k, t, f]) => h('span', { title: TERMS[k][2] }, h('small', {}, t), gloss(k), h('span', { class: 'num' }, f(g[k]), mark(versus(g, team, k)))))),
            h('span', { class: 'gw ' + good }, text)));
      })) : h('div', { class: 'card body' }, empty()));
    const now = el.querySelector('.gal');
    if (now) now.scrollTop = top;
    if (held) el.querySelector(`[data-r="${held}"]`)?.focus({ preventScroll: true });
    placeInk(bar);
  }

  /* ---------- compare: people or rooms down the side, rooms or time across ---------- */
  const monday = d => addDays(d, -((utc(d).getUTCDay() + 6) % 7));
  function comparePlan(from, to) {
    const { vs } = state.cmp, end = to < today() ? to : today();
    if (vs === 'week' || vs === 'month') {
      const cols = [], first = state.rows.reduce((m, r) => r.date < m ? r.date : m, end);
      let a = vs === 'week' ? monday(end) : monthStart(end);
      for (let i = 0; i < (vs === 'week' ? 8 : 7); i++) {
        const z = vs === 'week' ? addDays(a, 6) : monthEnd(a), last = z < end ? z : end, start = a;
        if (z < first) break;
        cols.unshift({ from: a, to: last, label: vs === 'week' ? rangeText(a, last) : mon(a), title: rangeText(a, last), has: r => r.date >= start && r.date <= last });
        a = vs === 'week' ? addDays(a, -7) : monthStart(prevMonth(a));
      }
      // The full period before the oldest one shown, so that one gets a change too.
      const lead = a >= first ? [a, addDays(cols[0].from, -1)] : null;
      const now = cols[cols.length - 1], was = cols[cols.length - 2];
      // The newest period may still be running, so compare it with the same number of days of the one before.
      const cut = was && [was.from, [addDays(was.from, span(now.from, now.to) - 1), was.to].sort()[0]];
      if (cut && now.to === (vs === 'week' ? addDays(now.from, 6) : monthEnd(now.from))) cut[1] = was.to;
      return { cols, rows: select(cols[0].from, end), lead, cut, now, time: true };
    }
    const rows = select(from, to);
    // Campaign days (10.10, 11.11, 12.12) would make whichever weekday they fall on look strong.
    if (vs === 'dow') return { rows: rows.filter(r => r.date.slice(5, 7) !== r.date.slice(8)), cols: [1, 2, 3, 4, 5, 6, 0].map(n => ({ label: DOW[n], title: 'วัน' + DOW[n], has: r => utc(r.date).getUTCDay() === n })) };
    return { rows, cols: [...new Set(rows.filter(r => r.revenue > 0).map(r => r.room))].sort().map(n => ({ label: n, title: n, has: r => r.room === n })) };
  }
  function renderCompare(from, to) {
    const el = $('#p-compare'), c = state.cmp, [, name, fmt] = CMP_M.find(x => x[0] === c.m), rate = c.m !== 'revenue' && c.m !== 'hour';
    const { cols, rows, lead, cut, now, time } = comparePlan(from, to);
    const early = lead ? select(...lead) : [];
    const split = (rs, pre) => ({ lives: rs.length, all: total(rs), ...moves(cols.map(k => total(rs.filter(k.has))), rs, pre) });
    // Each period against the one before; the newest, if still running, against the same number of days.
    const moves = (cells, rs, pre) => ({ cells, moves: !time ? [] : cells.map((t, i) => gap(t, i && i === cols.length - 1 && cut ? total(rs.filter(r => r.date >= cut[0] && r.date <= cut[1])) : i ? cells[i - 1] : total(pre))) });
    const gap = (a, b) => ({ d: a[c.m] && b[c.m] ? a[c.m] / b[c.m] - 1 : null, dim: rate && (a.lives < 3 || b.lives < 3) });
    const by = new Map();
    for (const r of rows) by.has(r[c.by]) ? by.get(r[c.by]).push(r) : by.set(r[c.by], [r]);
    let list = [...by].map(([n, rs]) => ({ name: n, ...split(rs, early.filter(r => r[c.by] === n)) }));
    if (c.by === 'room') list = list.filter(x => x.all.revenue > 0);
    if (time) list = list.filter(x => x.cells.slice(-3).some(t => t.lives));
    const few = t => rate && t.lives < 3, val = t => t.lives ? t[c.m] : null;
    const sort = c.sort || { key: 'all', dir: -1 };
    const at = x => { const t = sort.key === 'all' ? x.all : x.cells[+sort.key.slice(1)]; return sort.key === 'name' ? x.name : val(t); };
    const thin = x => sort.key !== 'name' && few(sort.key === 'all' ? x.all : x.cells[+sort.key.slice(1)]);
    list = list.map(x => ({ ...x, k: at(x), z: thin(x) && at(x) != null })).sort((a, b) => a.z !== b.z && a.k != null && b.k != null ? a.z - b.z : byKey({ key: 'k', dir: sort.dir })(a, b));
    const seen = list.flatMap(x => x.cells).filter(t => val(t) != null && !few(t)).map(val).sort((a, b) => a - b), top = seen.length ? seen[Math.floor((seen.length - 1) * .95)] : 0;
    const heat = t => { const v = val(t); return h('span', { class: 'ht' + (few(t) ? ' few' : ''), title: t.lives ? `${t.lives} ไลฟ์ · ${full(t.hour)} ชม. · รายได้ ${full(t.revenue)}` : 'ไม่มีไลฟ์', style: v && top && !few(t) ? `background:rgba(168,82,45,${(.04 + .4 * Math.min(1, v / top)).toFixed(3)})` : null }, fmt(v)); };
    const change = ({ d, dim }) => d == null ? null : h('span', { class: 'delta ' + (dim ? 'few' : c.m === 'adShare' || c.m === 'hour' || Math.abs(d) < .0005 ? '' : d > 0 ? 'good' : 'bad') }, Math.abs(d) >= .005 && icon(d >= 0 ? 'arrow-up-right' : 'arrow-down-right'), h('b', {}, Math.abs(d) < .005 ? '0%' : d > 9.99 ? '>999%' : signed(d)));
    const sum = split(rows, early), old = i => time && i < cols.length - 3;
    const T = [{ key: 'name', label: c.by === 'host' ? 'คนไลฟ์' : 'ห้อง', foot: 'ทั้งทีม', cell: x => c.by === 'host' ? h('span', { class: 'who' }, avatar(x.name, 's'), h('span', {}, x.name)) : x.name },
      ...cols.map((k, i) => ({ key: 'c' + i, wide: old(i), label: k.label, foot: time ? h('span', { class: 'tc' }, h('span', { class: 'ht' }, fmt(val(sum.cells[i]))), h('span', { class: 'mv' }, change(sum.moves[i]))) : fmt(val(sum.cells[i])),
        cell: x => time ? h('span', { class: 'tc' }, heat(x.cells[i]), h('span', { class: 'mv' }, change(x.moves[i]))) : heat(x.cells[i]) })),
      { key: 'all', wide: time, label: rate ? 'เฉลี่ย' : 'รวม', foot: fmt(val(sum.all)), cell: x => fmt(val(x.all)) }];
    if (c.m === 'adShare' || c.m === 'roas') T[T.length - 1].label = 'รวม';
    const set = (k, v) => { c[k] = v; c.sort = null; if (c.by === 'room' && c.vs === 'room') c.vs = k === 'by' ? 'week' : 'room', k === 'vs' && (c.by = 'host'); update(); };
    const running = cut && now.to === today();
    const best = cols.map((k, i) => [val(sum.cells[i]), k.label, sum.cells[i]]).filter(x => x[0] != null && x[2].lives >= 3 && !(running && x[2] === sum.cells[cols.length - 1])).sort((a, b) => b[0] - a[0]);
    const note = best.length > 1 ? `ทั้งทีม ${name} สูงสุด ${best[0][1]} (${fmt(best[0][0])}) ต่ำสุด ${best[best.length - 1][1]} (${fmt(best[best.length - 1][0])})` : '';
    const held = document.activeElement?.dataset, hold = held && ['x', 'y', 'z', 'k'].map(a => held[a] && `[data-${a}="${held[a]}"]`).find(Boolean), was = el.querySelector('.scroll'), y = was ? was.scrollTop : 0;
    const segs = [segment(CMP_BY, c.by, k => set('by', k), 'x'), segment(CMP_VS, c.vs, k => set('vs', k), 'y'), segment(CMP_M.map(x => x.slice(0, 2)), c.m, k => set('m', k), 'z')];
    el.replaceChildren(
      h('div', { class: 'gbar cbar' }, h('label', {}, h('span', {}, 'เทียบ'), segs[0]), h('label', {}, h('span', {}, 'แยกตาม'), segs[1]), h('label', { class: 'last' }, h('span', {}, 'ดูค่า'), segs[2])),
      h('section', { class: 'card panel cmp n' + cols.length + (time ? ' time' : '') },
        h('div', { class: 'ph' }, h('h2', {}, `${name}${TERMS[c.m] ? ` (${TERMS[c.m][1]})` : ''} ${c.by === 'host' ? 'ของคนไลฟ์' : 'ของแต่ละห้อง'} แยกตาม${{ room: 'ห้อง', week: 'สัปดาห์', month: 'เดือน', dow: 'วันในสัปดาห์' }[c.vs]}`), h('span', { class: 'sub' }, note)),
        list.length ? h('div', { class: 'scroll' }, table(T, list, sum.all, { sort, onSort: k => { c.sort = { key: k, dir: sort.key === k ? -sort.dir : k === 'name' ? 1 : -1 }; render(); }, onRow: c.by === 'host' ? x => openHost(x.name) : null })) : empty(),
        h('p', { class: 'hint' }, [TERMS[c.m] && `${name} = ${TERMS[c.m][2]}`, c.m === 'adShare' ? 'สีเข้ม = ใช้แอดมากเมื่อเทียบยอดขาย' : 'สีเข้ม = ค่าสูง', rate && 'ตัวเลขจาง = ไลฟ์ไม่ถึง 3 ครั้ง', time && '% = เทียบกับช่วงก่อนหน้า', cut && now.to === today() && `ช่วงล่าสุดยังไม่จบ จึงเทียบ ${rangeText(now.from, now.to)} กับ ${rangeText(...cut)}`, time && c.by === 'host' && 'แสดงคนที่ไลฟ์ใน 3 ช่วงล่าสุด', c.vs === 'dow' && 'ไม่รวมวันแคมเปญ เช่น 12.12'].filter(Boolean).join(' · '))));
    const box = el.querySelector('.scroll');
    if (box) box.scrollTop = y;
    segs.forEach(x => placeInk(x));
    if (hold) el.querySelector(hold)?.focus({ preventScroll: true });
  }

  /* ---------- forecast ---------- */
  // Level of the last 28 days x weekday shape of the last 84 x half of the long-run growth, with campaign days
  // (10.10, 11.11 ...) handled apart. This mix had the smallest error when replayed on past dates.
  const campaign = d => d.slice(5, 7) === d.slice(8), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const quant = (a, q) => { const b = [...a].sort((x, y) => x - y), i = (b.length - 1) * q, k = Math.floor(i); return b[k] + ((b[k + 1] ?? b[k]) - b[k]) * (i - k); };
  function forecaster(rows, end) {
    const open = new Set(state.rows.map(r => r.date)), first = rows.reduce((m, r) => r.date < m ? r.date : m, end), days = [], at = new Map();
    for (let d = first; d <= end; d = addDays(d, 1)) { at.set(d, days.length); days.push({ d, v: 0, w: utc(d).getUTCDay(), c: campaign(d), on: open.has(d) }); }
    for (const r of rows) { const i = at.get(r.date); if (i != null) days[i].v += r.revenue || 0; }
    const lift = days.map((x, i) => x.c && x.on ? x.v / (avg(days.slice(Math.max(0, i - 7), i + 8).filter(y => y !== x && y.on).map(y => y.v)) || Infinity) : null);
    // Forecast seen from day number o; nothing after o is used.
    const from = o => {
      const plain = n => days.slice(Math.max(0, o + 1 - n), o + 1).filter(x => x.on && !x.c), near = plain(28), far = plain(84), all = plain(9999);
      const level = avg(near.map(x => x.v)), base = avg(far.map(x => x.v)) || 1;
      const shape = [0, 1, 2, 3, 4, 5, 6].map(w => { const z = far.filter(x => x.w === w); return z.length ? avg(z.map(x => x.v)) / base : 1; });
      const n = all.length, mx = (n - 1) / 2, logs = all.map(x => Math.log(x.v + 1e4)), my = avg(logs);
      let a = 0, b = 0; logs.forEach((y, i) => { a += (i - mx) * (y - my); b += (i - mx) ** 2; });
      const grow = Math.max(-.01, Math.min(.01, b ? a / b : 0)) / 2, ups = lift.slice(0, o - 6).filter(x => x), up = ups.length ? avg(ups) : 1;
      return (d, k) => level * shape[utc(d).getUTCDay()] * Math.exp(grow * (14 + k)) * (campaign(d) && d.slice(5) !== '01-01' ? up : 1);
    };
    // Replay: forecast the next n days from many past dates and compare with what really happened.
    const replay = n => {
      const out = [];
      for (let o = 56; o + n < days.length; o += 3) {
        const f = from(o); let p = 0, a = 0;
        for (let k = 1; k <= n; k++) if (days[o + k].on) { p += f(days[o + k].d, k); a += days[o + k].v; }
        if (p > 0) out.push(a / p);
      }
      return out;
    };
    return { days, f: from(days.length - 1), replay };
  }
  function forecast() {
    const now = today(), rows = select('2000-01-01', now), last = state.rows.reduce((m, r) => r.date > m && r.date <= now ? r.date : m, '');
    if (!rows.length) return null;
    const end = [addDays(now, -1), last].sort()[0], m = forecaster(rows.filter(r => r.date <= end), end);
    if (m.days.length < 90) return null;
    const got = rows.filter(r => r.date === now).reduce((a, r) => a + (r.revenue || 0), 0), hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hour12: false }).format(new Date()) % 24;
    const list = [], stop = [addDays(now, 30), monthEnd(now)].sort()[1];
    for (let d = addDays(end, 1), k = 1; d <= stop; d = addDays(d, 1), k++) { const v = m.f(d, k); list.push({ d, v: d === now ? got + v * (1 - (hour + .5) / 24) : v }); }
    const sum = a => a.reduce((t, x) => t + x.v, 0);
    const guess = part => {
      const p = sum(part), z = part.length ? m.replay(part.length) : [];
      return { sum: p, lo: z.length > 7 ? p * quant(z, .1) : null, hi: z.length > 7 ? p * quant(z, .9) : null, off: z.length ? avg(z.map(x => Math.abs(1 / (x || 1e-9) - 1)).map(x => Math.min(x, 9))) : null, tries: z.length };
    };
    const ms = monthStart(now), past = m.days.filter(x => x.d >= ms), rest = list.filter(x => x.d <= monthEnd(now)), left = rest.filter(x => x.d > now);
    const done = sum(past) + sum(rest.filter(x => x.d < now)) + got, g = guess(left), tail = sum(rest) - sum(left) - got - sum(rest.filter(x => x.d < now)) ;
    const next = guess(list.filter(x => x.d > now && x.d <= addDays(now, 30)));
    return { now, days: m.days, list, past, rest, left, done, month: { sum: done + tail + g.sum, lo: g.lo == null ? null : done + g.lo, hi: g.hi == null ? null : done + tail + g.hi }, next, before: sum(m.days.slice(-30)) };
  }
  let lastForecast = { key: null };
  function renderForecast() {
    const el = $('#p-forecast'), key = JSON.stringify([today(), new Date().getHours(), state.savedAt, state.rows.length, state.f.host, state.f.room, state.f.job]);
    if (lastForecast.key === key && el.firstChild) return;
    lastForecast = { key };
    for (const box of charts.keys()) if (el.contains(box)) { ro.unobserve(box); charts.delete(box); }
    const x = state.rows.length ? forecast() : null;
    if (!x) return el.replaceChildren(h('div', { class: 'card body' }, h('div', { class: 'empty' }, icon('search'), h('span', {}, 'ข้อมูลยังไม่พอสำหรับพยากรณ์ ต้องมีอย่างน้อย 90 วัน'))));
    const goal = target(monthStart(x.now), monthEnd(x.now)), range = g => g.lo == null ? null : `ช่วงที่เป็นไปได้ ${compact(g.lo)} – ${compact(g.hi)}`, gap = goal && x.month.sum - goal;
    const card = (ic, k, v, ...more) => h('div', { class: 'card kpi fk' }, h('div', { class: 'k' }, icon(ic), k), h('div', { class: 'v' }, v), ...more.filter(Boolean).map(t => t.nodeType ? t : h('div', { class: 'fs' }, t)));
    const daily = h('div', { class: 'chart' }), run = h('div', { class: 'chart' }), off = x.next.off;
    el.replaceChildren(
      h('div', { class: 'fcs' },
        card('calendar', `คาดยอดสิ้นเดือน ${mon(x.now)}`, compact(x.month.sum), x.left.length ? range(x.month) : 'วันนี้เป็นวันสุดท้ายของเดือน',
          goal && (gap >= 0 ? h('div', { class: 'fs good' }, `เกินเป้า ${compact(goal)} อยู่ ${compact(gap)}`) : h('div', { class: 'fs bad' }, `ต่ำกว่าเป้า ${compact(-gap)}` + (x.left.length ? ` ต้องทำวันละ ${compact(Math.max(0, goal - x.done) / x.left.length)}` : '')))),
        card('trending-up', `คาดยอด 30 วันข้างหน้า (${rangeText(addDays(x.now, 1), addDays(x.now, 30))})`, compact(x.next.sum), range(x.next), h('div', { class: 'fs' }, `เฉลี่ยวันละ ${compact(x.next.sum / 30)} · `, x.before ? `${signed(x.next.sum / x.before - 1)} เทียบ 30 วันก่อน` : '')),
        card('check', 'ความแม่นยำของ 30 วัน', off == null ? '–' : `คลาดเฉลี่ย ${(off * 100).toFixed(0)}%`, `ลองพยากรณ์ย้อนหลัง ${x.next.tries} ครั้ง แล้วเทียบยอดจริง`, off > .35 ? h('div', { class: 'fs bad' }, 'ข้อมูลชุดนี้แกว่งมาก ใช้ดูทิศทางเท่านั้น') : 'ผลจริงอยู่ในช่วงที่เป็นไปได้ 8 ใน 10 ครั้ง')),
      h('div', { class: 'fcg' },
        h('section', { class: 'card panel' }, h('div', { class: 'ph' }, h('h2', {}, 'รายได้รายวันและที่คาดไว้'), h('span', { class: 'sub end lg' }, h('i', {}), 'จริง', h('i', { class: 'd' }), 'คาด')), h('div', { class: 'body' }, daily), h('p', { class: 'hint' }, 'คิดจากยอด 28 วันล่าสุด วันในสัปดาห์ การเติบโต และวันแคมเปญ ยังไม่คิดผลพิเศษของ 1.1 เพราะไม่มีข้อมูลเดิม')),
        h('section', { class: 'card panel' }, h('div', { class: 'ph' }, h('h2', {}, `ยอดสะสมเดือน ${mon(x.now)}`)), h('div', { class: 'body' }, run))));
    const real = x.days.slice(-45).map(d => ({ d: d.d, v: d.v })), all = [...real, ...x.list.filter(d => d.d <= addDays(x.now, 30)).map(d => ({ ...d, est: true }))];
    let a = 0, b = 0;
    const cum = [...x.past.map(d => ({ d: d.d, v: a += d.v }))]; b = a;
    x.rest.forEach(d => cum.push({ d: d.d, v: b += d.v, est: true }));
    const add = (box, pts, opt) => { charts.set(box, { draw: (e, go) => drawTrend(e, pts, opt, go) }); ro.observe(box); paint(box, true); };
    add(daily, all, { name: 'รายได้', now: x.now });
    add(run, cum, { name: 'ยอดสะสม', goal, now: x.now, end: x.left.length ? x.month : null, area: true });
  }
  function drawTrend(box, pts, opt, animate) {
    const W = box.clientWidth, H = box.clientHeight;
    if (!W || !H || !pts.length) return;
    const L = 44, R = opt.end ? 14 : 8, T = 16, B = 22, max = Math.max(...pts.map(p => p.v), opt.goal || 0, (opt.end && opt.end.hi) || 0) * 1.08 || 1;
    const X = i => L + (W - L - R) * (pts.length > 1 ? i / (pts.length - 1) : .5), Y = v => H - B - (H - B - T) * v / max;
    const svg = s('svg', { width: W, height: H, role: 'img', 'aria-label': `กราฟ${opt.name} จริงและที่คาดไว้` });
    const raw = max / 4, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p10).find(k => k >= raw);
    for (let v = 0; v <= max; v += step) svg.append(s('line', { class: 'col', x1: L, x2: W - R, y1: Y(v), y2: Y(v) }), s('text', { class: 'ax', x: L - 7, y: Y(v) + 4, 'text-anchor': 'end' }, tickFmt(v)));
    const gapX = Math.ceil(pts.length / Math.max(2, Math.floor((W - L) / 62)));
    pts.forEach((p, i) => { if (i % gapX === 0 && (i < pts.length - gapX / 2)) svg.append(s('text', { class: 'ax', x: X(i), y: H - 5, 'text-anchor': i ? 'middle' : 'start' }, dShort(p.d))); });
    const cut = pts.findIndex(p => p.est), solid = cut < 0 ? pts.length : cut, path = (from, to) => pts.slice(from, to).map((p, i) => `${i ? 'L' : 'M'}${X(from + i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
    if (cut >= 0 && pts.length - cut > 1) svg.append(s('rect', { class: 'soon', x: X(Math.max(0, cut - .5)), y: T - 6, width: Math.max(0, W - R - X(Math.max(0, cut - .5))), height: H - B - T + 6 }));
    if (opt.goal) svg.append(s('line', { class: 'goalline', x1: L, x2: W - R, y1: Y(opt.goal), y2: Y(opt.goal) }), s('text', { class: 'val', x: L + 6, y: Y(opt.goal) - 6 }, `เป้า ${tickFmt(opt.goal)}`));
    if (opt.area && solid > 1) svg.append(s('path', { class: 'area rev', d: `${path(0, solid)}L${X(solid - 1)},${Y(0)}L${X(0)},${Y(0)}Z` }));
    if (solid > 1) svg.append(s('path', { class: 'line rev', pathLength: 1, d: path(0, solid) }));
    if (cut >= 0) svg.append(s('path', { class: 'est', d: path(Math.max(0, cut - 1), pts.length) }));
    if (opt.end && opt.end.lo != null) { const x = X(pts.length - 1); svg.append(s('line', { class: 'whisk', x1: x, x2: x, y1: Y(opt.end.lo), y2: Y(opt.end.hi) }), s('circle', { class: 'dot rev', cx: x, cy: Y(opt.end.sum), r: 4 })); }
    if (opt.end) svg.append(s('text', { class: 'val', x: W - R - 2, y: Math.min(H - B - 6, Math.max(Y(opt.end.sum), Y(opt.end.lo ?? opt.end.sum)) + 46), 'text-anchor': 'end' }, `คาด ${compact(opt.end.sum)}`));
    else if (!opt.area) for (const est of [false, true]) { // name the highest day on each side
      const i = pts.reduce((m, p, k) => !!p.est === est && (m < 0 || p.v > pts[m].v) ? k : m, -1);
      if (i >= 0) svg.append(s('text', { class: 'val', x: Math.max(L + 40, Math.min(W - R - 40, X(i))), y: Math.max(11, Y(pts[i].v) - 7), 'text-anchor': 'middle' }, `${dShort(pts[i].d)} ${short(pts[i].v)}`));
    }
    const cross = s('line', { class: 'cross', y1: T - 6, y2: H - B }), dot = s('circle', { class: 'dot rev', r: 4, visibility: 'hidden' }), hit = s('rect', { class: 'hit', x: 0, y: 0, width: W, height: H, tabindex: 0, 'aria-label': 'ใช้ปุ่มลูกศรเพื่ออ่านค่ารายวัน' });
    svg.append(cross, dot, hit);
    let cur = -1;
    const show = i => {
      cur = i; cross.classList.toggle('on', i >= 0); dot.setAttribute('visibility', i < 0 ? 'hidden' : 'visible');
      if (i < 0) return hideTip();
      const p = pts[i], b = box.getBoundingClientRect();
      cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); dot.setAttribute('cx', X(i)); dot.setAttribute('cy', Y(p.v));
      tipAt(`${DOW[utc(p.d).getUTCDay()]} ${dShort(p.d)}`, [['#d98a63', full(p.v), opt.name + (p.est ? 'ที่คาด' : '')]], b.left + X(i), b.top + Y(p.v));
    };
    const near = e => Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - box.getBoundingClientRect().left - L) / (W - L - R) * (pts.length - 1))));
    hit.addEventListener('pointerdown', e => show(near(e)));
    hit.addEventListener('pointermove', e => { const i = near(e); if (i !== cur) show(i); });
    hit.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') show(-1); });
    hit.addEventListener('blur', () => show(-1));
    hit.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); show(Math.max(0, Math.min(pts.length - 1, (cur < 0 ? solid - 1 : cur) + k))); } });
    box.classList.toggle('grow', !!animate);
    box.replaceChildren(svg);
  }

  function renderPerson(from, to) {
    const el = $('#p-person'), name = state.open, all = select(from, to, true), rows = all.filter(r => r.host === name), pr = previous(from, to);
    const t = total(rows), team = total(all), list = groupBy(all, 'host').sort((a, b) => b.revenue - a.revenue), at = list.findIndex(g => g.name === name);
    const data = buckets(rows, from, to), m = info(name), [text, good] = strengths(t, team), body = h('div', { class: 'body' });
    const last = state.rows.reduce((x, r) => r.host === name && (!x || r.date >= x.date) ? r : x, null);
    const step = n => { const x = list[(at + n + list.length) % list.length]; if (x) openHost(x.name); };
    const nav = (id, ic, label, fn) => h('button', { class: 'btn icon', type: 'button', 'data-f': id, title: label, 'aria-label': label, onclick: fn, disabled: !list.length }, icon(ic));
    const held = document.activeElement?.dataset?.f, oldStrip = el.querySelector('.faces'), left = oldStrip ? oldStrip.scrollLeft : 0, same = el.dataset.name === name;
    for (const box of charts.keys()) if (el.contains(box)) { ro.unobserve(box); charts.delete(box); }
    el.dataset.name = name;
    el.replaceChildren(
      h('div', { class: 'strip' }, h('button', { class: 'btn', type: 'button', 'data-f': 'back', 'aria-label': 'กลับ', onclick: closeHost }, icon('arrow-left'), h('span', {}, 'กลับ')),
        h('div', { class: 'faces scroll' }, list.map(g => h('button', { class: 'fc', type: 'button', 'aria-current': g.name === name ? 'true' : null, 'data-f': 'h-' + g.name, title: g.name, onclick: () => openHost(g.name) }, avatar(g.name, 'l'), h('span', {}, g.name)))),
        nav('prev', 'chevron-left', 'คนก่อนหน้า', () => step(at < 0 ? 0 : -1)), nav('next', 'chevron-right', 'คนถัดไป', () => step(1))),
      h('div', { class: 'person' },
        h('div', { class: 'card bio' + (same ? '' : ' fade') }, portrait(name),
          h('div', { class: 'bt' }, h('h2', {}, m.alias || name),
            h('div', { class: 'tags' }, [m.alias && `ในชีต: ${name}`, m.level, last && last.job].filter(Boolean).map(x => h('span', { class: 'tag' }, x))),
            h('div', { class: 'facts' }, h('div', {}, h('b', {}, at < 0 ? '–' : String(at + 1)), h('span', {}, `อันดับรายได้ จาก ${list.length}`)),
              h('div', {}, h('b', {}, compact(t.lives ? t.revenue / t.lives : null)), h('span', {}, 'รายได้เฉลี่ยต่อไลฟ์')),
              h('div', {}, h('b', {}, nf1.format(t.hour)), h('span', {}, 'ชั่วโมงไลฟ์รวม')), h('div', {}, h('b', {}, full(t.lives)), h('span', {}, 'จำนวนไลฟ์'))),
            rows.length ? h('span', { class: 'gw ' + good }, text) : null)),
        h('div', { class: 'pm' },
          h('div', { class: 'kpis' }, kpiCards('host-' + name, t, pr && total(select(...pr, true).filter(r => r.host === name)))),
          h('div', { class: 'pr' },
            h('section', { class: 'card panel' }, h('div', { class: 'ph' }, h('h2', {}, dailyTitle(data)), h('div', { class: 'end' }, fillSegment(h('div', { class: 'seg icons', 'aria-label': 'รูปแบบกราฟ' }), CHARTS, state.chart, pickView, 'f'))), body),
            h('section', { class: 'card panel' }, h('div', { class: 'ph' }, h('h2', {}, 'เทียบกับทีม'), h('span', { class: 'sub end' }, 'เส้นกลาง = ค่าเฉลี่ยทีม')),
              h('div', { class: 'vs' }, SKILLS.map(([k, label, f]) => {
                const d = versus(t, team, k), half = d == null ? 0 : Math.min(1, Math.abs(d)) * 50;
                return h('div', { class: 'vr' }, h('div', { class: 'vt', title: TERMS[k][2] }, h('span', {}, label, ' ', gloss(k)), h('b', { class: 'num' }, f(t[k])), d == null ? null : h('span', { class: 'dv ' + tone(d), title: WORD[tone(d)] }, tone(d) === 'near' ? null : icon(d >= 0 ? 'arrow-up' : 'arrow-down'), signed(d))),
                  h('div', { class: 'vb' }, d == null ? null : h('i', { class: tone(d), style: `width:${half}%;${d >= 0 ? 'left' : 'right'}:50%` })), h('small', {}, `ทีม ${f(team[k])}`));
              })))),
          h('section', { class: 'card panel rooms' }, h('div', { class: 'ph' }, h('h2', {}, 'ผลงานแยกตามห้อง')), h('div', { class: 'scroll' }, rows.length ? table([
            { key: 'name', label: 'ห้อง', foot: 'รวม', cell: r => r.name }, { key: 'lives', wide: true, label: 'ไลฟ์', fmt: full }, { key: 'hour', wide: true, label: 'ชั่วโมง', fmt: full }, { key: 'revenue', label: 'รายได้', fmt: full }, { key: 'sold', wide: true, label: 'ชิ้น', fmt: full },
            { key: 'gmvh', label: 'GMV/ชม.', fmt: full }, { key: 'ctr', wide: true, label: 'LIVE CTR', fmt: pct }, { key: 'ctor', wide: true, label: 'CTOR', fmt: pct }, { key: 'ads', wide: true, label: 'ค่าโฆษณา', fmt: full }, { key: 'adShare', wide: true, label: '% แอด', fmt: pct1 }, { key: 'roas', label: 'ROAS', fmt: times },
            ...(t.follow == null ? [] : [{ key: 'follow', wide: true, label: 'Follow rate', fmt: pct }]), ...(t.retention == null ? [] : [{ key: 'retention', wide: true, label: 'Retention', fmt: full }])
          ], groupBy(rows, 'room').sort((a, b) => b.revenue - a.revenue), t) : null)))));
    if (rows.length && data.length) chart(body, data, null);
    else body.replaceChildren(h('div', { class: 'empty' }, 'ไม่มีไลฟ์ในช่วงที่เลือก'));
    const strip = el.querySelector('.faces'), me = strip.querySelector('[aria-current]');
    strip.scrollLeft = left;
    if (me && !same) strip.scrollLeft = me.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + me.offsetWidth / 2;
    placeInk(el.querySelector('.icons'));
    if (held) [...el.querySelectorAll('[data-f]')].find(x => x.dataset.f === held)?.focus({ preventScroll: true });
  }
  document.addEventListener('keydown', e => {
    if (!state.open || openMenu || e.target.closest?.('input,.hit')) return;
    if (e.key === 'ArrowLeft') $('#p-person [data-f=prev]')?.click();
    else if (e.key === 'ArrowRight') $('#p-person [data-f=next]')?.click();
    else if (e.key === 'Escape') closeHost();
  });

  /* ---------- filters ---------- */
  let openMenu = null;
  function closeMenu(focus) {
    if (!openMenu) return;
    openMenu.btn.setAttribute('aria-expanded', 'false');
    const gone = openMenu.menu;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) gone.remove();
    else { gone.classList.add('out'); gone.inert = true; setTimeout(() => gone.remove(), 330); }
    if (focus) openMenu.btn.focus();
    openMenu = null;
  }
  document.addEventListener('pointerdown', e => { if (openMenu && !openMenu.box.contains(e.target)) closeMenu(); });
  // On phones the dimmed area belongs to the menu's box. Closing on click keeps that tap from reaching the page below.
  document.addEventListener('click', e => { if (openMenu && e.target === openMenu.box) closeMenu(); });
  document.addEventListener('keydown', e => {
    if (!openMenu) return;
    if (e.key === 'Escape') { e.preventDefault(); return closeMenu(true); }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!d || e.target.type === 'date') return;
    const items = [...openMenu.menu.querySelectorAll('.opt')], i = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(i + d + items.length) % items.length]?.focus();
  });
  function setupMenu(sel, ic, title, build) {
    const box = $(sel), label = h('span', { class: 'lbl' });
    const btn = h('button', { class: 'btn', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, icon(ic), label, icon('chevron-down', 'chev'));
    btn.addEventListener('click', () => {
      const again = openMenu && openMenu.btn === btn;
      closeMenu();
      if (again) return;
      for (const m of document.querySelectorAll('.menu.out')) m.remove();
      const menu = h('div', { class: 'menu' }, h('div', { class: 'mh' }, h('b', {}, title), h('button', { class: 'btn', type: 'button', onclick: () => closeMenu(true) }, 'เสร็จ')));
      build(menu);
      box.append(menu);
      btn.setAttribute('aria-expanded', 'true');
      openMenu = { btn, menu, box };
      const f = menu.querySelector('input:not([type=date])');
      if (f && matchMedia('(hover:hover)').matches) f.focus();
    });
    box.append(btn);
    return (text, on, extra) => { label.replaceChildren(text, extra ? h('span', { class: 'extra' }, extra) : ''); btn.classList.toggle('on', on); };
  }
  const option = (label, on, fn, lead, note, role) => h('button', { class: 'opt', type: 'button', role: role || 'menuitemcheckbox', 'aria-checked': on, onclick: fn }, lead, h('span', { class: 'grow' }, label), note && h('small', {}, note), icon('check', 'tick'));

  const setHelp = setupMenu('#f-help', 'circle-help', 'ความหมายของคำย่อ', menu => {
    const row = (a, b) => h('div', {}, h('dt', {}, a), h('dd', {}, b));
    menu.append(h('dl', { class: 'terms' }, Object.values(TERMS).map(t => row(t[0], t[2])),
      row('K, M', 'K = พัน, M = ล้าน เช่น 485K = 485,000 และ 1.64M = 1,640,000'),
      row('S / B / D level', 'ระดับของโฮสต์ ตามที่ระบุไว้ในรีพอร์ตเดิม'),
      row('ลูกศรและ %', 'เทียบกับช่วงก่อนหน้า ส่วนในการ์ดรายคน ลูกศรข้างค่าต่างๆ เทียบกับค่าเฉลี่ยทีม')));
  });
  setHelp('คำย่อ', false);
  $('#f-help .btn').title = 'ความหมายของคำย่อ';

  const setDateLabel = setupMenu('#f-date', 'calendar', 'ช่วงวันที่', menu => {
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
          ...hit.map(n => option(n, state.f[key].includes(n), e => { const el = e.currentTarget; toggle(key, n); el.setAttribute('aria-checked', state.f[key].includes(n)); if (!q) list.firstChild.setAttribute('aria-checked', !state.f[key].length); }, key === 'host' ? avatar(n) : null, `${inRange.get(n) || 0} ไลฟ์`)));
        if (!hit.length) list.append(h('p', { style: 'padding:14px;color:var(--ink2)' }, 'ไม่พบชื่อนี้'));
      };
      if (key === 'host') menu.append(h('label', { class: 'find' }, icon('search'), h('input', { type: 'text', placeholder: 'ค้นหาชื่อ', 'aria-label': 'ค้นหาชื่อโฮสต์', oninput: e => draw(e.target.value.trim().toLowerCase()) })));
      menu.append(list);
      draw('');
    };
  }
  const setLabel = { host: setupMenu('#f-host', 'users', 'โฮสต์', listMenu('host', 'ทุกคน')), room: setupMenu('#f-room', 'door-open', 'ห้อง', listMenu('room', 'ทุกห้อง')), job: setupMenu('#f-job', 'briefcase', 'ประเภทงาน', listMenu('job', 'ทุกประเภท')) };
  const setAll = setupMenu('#f-all', 'sliders-horizontal', 'ตัวกรอง', menu => {
    const keys = [['host', 'โฮสต์'], ['room', 'ห้อง'], ['job', 'ประเภทงาน']].filter(k => k[0] !== 'host' || !state.open);
    const part = h('div', { class: 'part' });
    let tabs;
    const show = k => {
      const next = fillSegment(h('div', { class: 'seg' }), keys, k, show, 'v');
      tabs ? tabs.replaceWith(next) : menu.append(next);
      tabs = next;
      part.replaceChildren();
      listMenu(k, { host: 'ทุกคน', room: 'ทุกห้อง', job: 'ทุกประเภท' }[k])(part);
      requestAnimationFrame(() => placeInk(tabs));
    };
    show(keys[0][0]);
    menu.append(part, h('button', { class: 'btn clear', type: 'button', onclick: () => { for (const [k] of keys) state.f[k] = []; closeMenu(true); update(); } }, icon('rotate-ccw'), 'ล้างตัวกรอง'));
  });
  const NAMES = { host: ['โฮสต์', 'คน'], room: ['ห้อง', 'ห้อง'], job: ['ประเภทงาน', 'ประเภท'] };

  function toggle(key, v) {
    const l = state.f[key];
    state.f[key] = l.includes(v) ? l.filter(x => x !== v) : [...l, v];
    update();
  }
  function setRange(a, b) { state.f.preset = ''; state.f.from = a; state.f.to = b; update(); }
  function reset() { closeMenu(); state.f = structuredClone(DEFAULT); update(); }
  $('#reset').addEventListener('click', reset);
const CHARTS = [['line', 'เส้น', 'chart-line'], ['bar', 'แท่ง', 'chart-column']];
  try { if (localStorage.getItem('kitbeez-chart') === 'bar') state.chart = 'bar'; } catch { /* storage blocked */ }
  function pickView(v) {
    state.table = v === 'table';
    if (!state.table) { state.chart = v; try { localStorage.setItem('kitbeez-chart', v); } catch { /* storage blocked */ } }
    render();
  }

  function fillSegment(el, items, cur, pick, attr) {
    el.append(h('span', { class: 'ink' }), ...items.map(([k, t, ic]) => h('button', { type: 'button', ['data-' + attr]: k, 'data-v': k, 'aria-pressed': String(k === cur), onclick: () => pick(k), title: ic ? t : null }, ic && icon(ic), h('span', { class: 't' }, t))));
    return el;
  }
  function segment(...a) { return fillSegment(h('div', { class: 'seg' }), ...a); }
  function placeInk(el, cur) {
    for (const b of el.querySelectorAll('button')) {
      if (cur !== undefined) b.setAttribute('aria-pressed', String(b.dataset.v === cur));
      if (b.getAttribute('aria-pressed') === 'true' && b.offsetWidth) { el.firstChild.style.width = b.offsetWidth + 'px'; el.firstChild.style.transform = `translateX(${b.offsetLeft}px)`; }
    }
  }
  const seg = fillSegment($('#grpSeg'), [['room', 'ห้อง'], ['job', 'ประเภทงาน']], state.group, k => { state.group = k; $('#groups').scrollTop = 0; render(); }, 'g');
  const viewSeg = fillSegment($('#viewSeg'), [...CHARTS, ['table', 'ตาราง', 'table-2']], 'line', pickView, 'w');
  const nav = fillSegment($('#nav'), [['overview', 'ภาพรวม', 'layout-dashboard'], ['hosts', 'รายคน', 'users'], ['compare', 'เปรียบเทียบ', 'scale'], ['forecast', 'แนวโน้ม', 'trending-up'], ...(window.KB_ASSETS ? [] : [['add', 'เพิ่มข้อมูล', 'image-plus']])], 'overview', p => p === 'add' ? window.KBEntry.open() : goPage(p), 'p');
  function moveInk() {
    placeInk(seg, state.group);
    placeInk(viewSeg, state.table ? 'table' : state.chart);
    const own = $('#p-person .icons');
    if (own) placeInk(own, state.chart);
    placeInk(nav, state.open && state.page === 'overview' ? 'hosts' : state.page);
    for (const g of document.querySelectorAll('#p-hosts .seg,#p-compare .seg')) placeInk(g);
  }
  addEventListener('resize', moveInk);
  document.fonts?.ready.then(moveInk);

  /* ---------- render ---------- */
  function update() { writeHash(); render(); }
  function render() {
    const [from, to] = range(), f = state.f, preset = PRESETS.find(p => p[0] === f.preset);
    setDateLabel(preset ? preset[1] : rangeText(from, to), f.preset !== 'month', preset && ` · ${rangeText(from, to)}`);
    for (const k in setLabel) setLabel[k](!f[k].length ? NAMES[k][0] : f[k].length === 1 ? f[k][0] : `${f[k].length} ${NAMES[k][1]}`, !!f[k].length);
    const active = ['host', 'room', 'job'].filter(k => f[k].length && !(k === 'host' && state.open)).length;
    setAll(active ? `ตัวกรอง ${active}` : 'ตัวกรอง', !!active);
    $('#reset').hidden = f.preset === 'month' && !f.host.length && !f.room.length && !f.job.length;
    if (state.open && state.rows.length && !state.rows.some(r => r.host === state.open)) { state.open = null; writeHash(); }
    const view = state.open ? 'person' : state.page;
    for (const p of ['overview', 'hosts', 'compare', 'forecast', 'person']) $('#p-' + p).hidden = p !== view;
    $('#f-host').hidden = view === 'person';
    moveInk(); hideTip();
    if (view === 'person') { $('#f-date').hidden = false; return renderPerson(from, to); }
    $('#f-date').hidden = view === 'forecast';
    if (view === 'forecast') return renderForecast();
    if (view === 'compare') return renderCompare(from, to);
    const rows = select(from, to);
    if (view === 'hosts') return renderGallery(rows, from, to);
    const sum = renderKpis(rows, from, to), hosts = groupBy(rows, 'host');
    renderDaily(rows, from, to); renderLead(hosts, sum); renderHosts(hosts, sum); renderGroups(rows, sum);
    if (!hosts.length) $('#hostSub').textContent = '';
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
  // New names in the "รายชื่อ" tab show up in the entry form before their first live. Not needed for anything else.
  async function loadNames() {
    try {
      const res = await fetch(D.NAMES_URL, { cache: 'no-store', credentials: 'omit' });
      if (res.ok) state.people = D.parseNames(await res.text());
    } catch { /* the form still lists everyone who has gone live */ }
  }
  let lastTry = 0;
  async function refresh() {
    if (state.loading) return;
    state.loading = true; lastTry = Date.now(); renderStatus();
    try {
      const changed = accept(await getLive(), Date.now());
      state.live = true; state.failed = false;
      loadNames();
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
  addEventListener('popstate', () => { readHash(); render(); });
  addEventListener('hashchange', () => { readHash(); render(); });
  addEventListener('scroll', () => clearHover(), true);
  document.addEventListener('pointerdown', e => { if (!e.target.closest?.('.hit')) clearHover(); });

  // What the entry form (assets/entry.js) needs from this page.
  window.KBApp = {
    h, icon, avatar, segment, placeInk, today, addDays, dShort, full, refresh,
    hosts() {
      const last = new Map();
      for (const r of state.rows) { const x = last.get(r.host); if (!x || r.date >= x.date) last.set(r.host, { name: r.host, date: r.date, job: r.job }); }
      for (const [name, job] of state.people || []) if (![...last.keys()].some(k => k.toLowerCase() === name.toLowerCase())) last.set(name, { name, date: '', job: job || '-' });
      return [...last.values()].sort((a, b) => a.date.slice(0, 7) !== b.date.slice(0, 7) ? (a.date < b.date ? 1 : -1) : a.name.localeCompare(b.name));
    },
    rooms: () => [...new Set(['Room1', 'Room2', 'Room3', 'Room4', 'Room5', ...state.rows.map(r => r.room)])].filter(x => x !== '-').sort(),
    recent: name => state.rows.filter(r => r.host === name).slice(-30)
  };

  readHash();
  loadSaved();
  if (state.rows.length) render();
  renderStatus();
  refresh();
})();
