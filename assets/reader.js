/* Finds the live's numbers in the words read from a picture.
   Works on positions: every known label is paired with the number next to it. */
(function (root) {
  'use strict';
  const LABELS = [ // most specific first
    ['roi', /^roi|^roas/],
    ['followers', /ผู้ติดตามใหม่|newfollowers?/],
    ['shown', /^ยอดการแสดงผล$|^(live)?impressions?$/],
    ['views', /^ยอดเข้าชม|^(live)?views$|^totalviews/],
    ['gmvh', /ต่อชั่วโมง|gmv\/h|gmvper(live)?hour|hourlygmv|(gmv|รายได้|ยอดขาย)(\(.*\))?ต่อชั่วโมง/],
    ['ctor', /ctor|click-?to-?order|คลิกเพื่อสั่งซื้อ|คลิกเป็นคำสั่งซื้อ/],
    ['follow', /followrate|อัตราการติดตาม|อัตราผู้ติดตาม/],
    ['retention', /(avg|average).*(view|watch).*(duration|time)|average(view|watch)|retention|(ระยะเวลา|เวลา).*(รับชม|ดู|ชม).*เฉล|(เฉลี่ย).*(รับชม|ดู)/],
    ['impressions', /productimpression|การแสดงผลสินค้า|การแสดงสินค้า|จำนวนการมองเห็นสินค้า|อิมเพรสชันสินค้า/],
    ['clicks', /^productc\W?[l1i|]|productclicks?$|productclicks?[^t]|คลิกสินค้า|คลิกผลิตภัณฑ์/],
    ['ctr', /^(live)?ctr(?!.*ผลิตภัณฑ์)|livectr|อัตราการคลิกผ่าน|tap-?throughrate/],
    ['ads', /ads?(spent|spend|cost)|^cost|spent|ค่าโฆษณา|ต้นทุน/],
    ['sold', /(items?|units?|products?)sold|solditems?|(สินค้า|ชิ้น|จำนวน).*ขาย|ขายได้/],
    ['comments', /^comments?(\(n\))?$|totalcomments|ความคิดเห็น|คอมเมนต์|คอมเม้นท์/],
    ['viewers', /viewers?|^(live)?views?$|totalviews|ผู้ชม|ยอดวิว|จำนวนการดู/],
    ['hour', /^(live)?(duration|length)|liveduration|ระยะเวลา(ไลฟ์|live|ถ่ายทอดสด)|ความยาวไลฟ์|^ระยะเวลา$/],
    ['revenue', /gmv|revenue|totalsales|รายได้|ยอดขาย/]
  ];
  const SKIP = /peak|currentviewer|ผู้ชมปัจจุบัน|ผู้ชมขณะนี้|orderrate|^shares$|highest|concurrent|พร้อมกัน|สูงสุด|commentrate|อัตราความคิดเห็น|likerate|sharerate|ordersrate|newviewer|gpm|gmvmax$|^gmvmax|อัตราการสั่งซื้อ|การแชร์/;
  const KIND = { ctr: 'pct', ctor: 'pct', follow: 'pct', hour: 'time', retention: 'time' };
  const squash = t => String(t).toLowerCase().replace(/[\s:：|]+/g, '').replace(/\u0e4d\u0e32/g, '\u0e33');

  function seconds(t) {
    let m = t.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
    if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
    m = t.match(/^(\d{1,3}):(\d{2})$/);
    if (m) return +m[1] * 60 + +m[2];
    const s = t.replace(/ชั่วโมง|ชม\.?|hours?|hrs?/g, 'h').replace(/นาที|mins?/g, 'm').replace(/วินาที|วิ\.?|secs?/g, 's');
    m = s.match(/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m)?(?:(\d+(?:\.\d+)?)s)?$/);
    return m && (m[1] || m[2] || m[3]) ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : null;
  }
  // Text of one number -> { pct | time | num }, or null when it is not a number.
  function value(text) {
    let t = squash0(text);
    const time = /^[^a-z]*[\d.,]+M$/.test(String(text).replace(/\s+/g, '')) ? null : seconds(t); // 12.5M is money, 12m is minutes
    if (time != null) return { time };
    t = t.replace(/^(thb|฿|b(?=\d)|\$)/, '').replace(/(thb|บาท|฿)$/, '').replace(/(?<=\d)[oO](?=[\d,.%]|$)/g, '0');
    let m = t.match(/^(\d+(?:[.,]\d+)?)%$/);
    if (m) return { pct: Math.round(+m[1].replace(',', '.') * 100) / 10000 };
    m = t.match(/^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?([km])?$/);
    if (!m) return null;
    return { num: Math.round(+(m[1].replace(/,/g, '') + (m[2] || '')) * ({ k: 1e3, m: 1e6 }[m[3]] || 1) * 100) / 100, short: !!m[3] };
  }
  const squash0 = t => String(t).toLowerCase().replace(/\s+/g, '');

  // words on one line that stand close together form one piece of text
  function pieces(lines) {
    const out = [];
    for (const words of lines) {
      let cur = null;
      for (const w of [...words].sort((a, b) => a.x0 - b.x0)) {
        const size = w.y1 - w.y0;
        const gap = cur ? w.x0 - cur.x1 : 0, number = cur && /^[฿\d]/.test(w.text) && gap > size * (/^\W?\d/.test(cur.text) ? .45 : .3); // a label and its number on one line are two pieces
        if (cur && !number && gap < Math.max(size, cur.y1 - cur.y0) * .9) {
          cur.text += ' ' + w.text; cur.x1 = Math.max(cur.x1, w.x1); cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1);
        } else out.push(cur = { ...w });
      }
    }
    return out;
  }
  // With the shapes of the picture, the big numbers come from there and the words only supply the labels.
  function read(lines, S) {
    const fix = !!S, big = S ? numbers(S) : [];
    if (S) lines = lines.map(l => l.filter(w => !big.some(n => (w.x0 + w.x1) / 2 > n.x0 && (w.x0 + w.x1) / 2 < n.x1 && Math.min(w.y1, n.y1) - Math.max(w.y0, n.y0) > (n.y1 - n.y0) * .4)));
    // TikTok's live screen shows the GMV much larger than everything else; a smaller "GMV" is the one per hour.
    const bySize = [...big].sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0)), hero = bySize.length > 3 && bySize[0].y1 - bySize[0].y0 > (bySize[1].y1 - bySize[1].y0) * 1.4 && value(bySize[0].text).num != null ? bySize[0] : null;
    const labels = [], values = big.map(n => ({ ...n, v: value(n.text) })), found = {}, at = {};
    for (const p of pieces(lines)) {
      const v = value(p.text);
      if (v) { values.push({ ...p, v }); continue; }
      const t = squash(p.text);
      if (SKIP.test(t)) continue;
      let hit = LABELS.find(([, re]) => re.test(t.replace(/[฿\d.,%]+[km]?$/, '')));
      if (!hit) continue;
      if (hero && hit[0] === 'revenue') { if (!/^gmv.*(ต่อ|ช|โม|hour)/.test(t)) continue; hit = LABELS.find(l => l[0] === 'gmvh'); }
      const tail = p.text.match(/(฿?\s?\d[\d,.:]*\s?[KMkm%]?)$/), inner = tail && value(tail[1]);
      labels.push({ ...p, field: hit[0], inner });
    }
    const fits = (f, v) => KIND[f] === 'pct' ? v.pct != null : KIND[f] === 'time' ? v.time != null || (v.num != null && !v.short) : v.num != null;
    const middle = p => (p.x0 + p.x1) / 2, tall = p => p.y1 - p.y0;
    const ways = {
      below: (l, p) => p.y0 >= l.y0 + tall(l) * .5 && p.y0 - l.y1 < tall(l) * 3.2 && near(l, p) ? p.y0 - l.y1 + Math.abs(p.x0 - l.x0) * .3 : null,
      above: (l, p) => p.y1 <= l.y1 - tall(l) * .5 && l.y0 - p.y1 < tall(l) * 3.2 && near(l, p) ? l.y0 - p.y1 + Math.abs(p.x0 - l.x0) * .3 : null,
      right: (l, p) => p.x0 >= l.x1 - 2 && Math.abs((p.y0 + p.y1) / 2 - (l.y0 + l.y1) / 2) < Math.max(tall(l), tall(p)) * .7 ? p.x0 - l.x1 : null
    };
    const near = (l, p) => (p.x0 < l.x1 && p.x1 > l.x0) || Math.abs(middle(p) - middle(l)) < tall(l) * 2;
    // A screen puts all its numbers on the same side of their labels, so try each side and keep the best one.
    const tries = Object.entries(ways).map(([name, cost]) => {
      const pairs = [], got = {}, used = new Set();
      let sum = 0;
      for (const l of labels) if (!l.inner) for (const p of values) { const c = fits(l.field, p.v) ? cost(l, p) : null; if (c != null) pairs.push([c + (fix && !p.sure ? tall(l) * 2 : 0), l, p]); }
      pairs.sort((a, b) => a[0] - b[0]);
      for (const [c, l, p] of pairs) if (!(l.field in got) && !used.has(p)) { got[l.field] = p; used.add(p); sum += c; }
      return { name, got, n: Object.keys(got).length, sum };
    }).sort((a, b) => b.n - a.n || a.sum - b.sum);
    const put = (f, v, p) => { if (!(f in found)) { found[f] = v; at[f] = p; } };
    if (hero) { const p = values.find(p => p.x0 === hero.x0 && p.y0 === hero.y0); put('revenue', p.v, p); }
    // A number right beside its label on the same line belongs to it, whatever the rest of the screen does.
    for (const l of labels) {
      const p = values.filter(p => fits(l.field, p.v) && ways.right(l, p) != null && p.x0 - l.x1 < tall(l) * 2.5).sort((a, b) => !!b.sure - !!a.sure || a.x0 - b.x0)[0];
      if (p) put(l.field, p.v, p);
    }
    for (const l of labels) if (l.inner && fits(l.field, l.inner)) put(l.field, l.inner, null);
    for (const t of tries) for (const f in t.got) if (t === tries[0] || t.name === 'right') if (![...Object.values(at)].includes(t.got[f])) put(f, t.got[f].v, t.got[f]);
    // The baht sign is often read as an 8. When every amount starts with one, it is the sign.
    const money = ['revenue', 'gmvh', 'ads'].filter(f => found[f] && !found[f].short);
    if (money.length > 1 && money.every(f => at[f] && /^8\d{1,3}(,\d{3})*(\.\d+)?$/.test(squash0(at[f].text)))) for (const f of money) found[f] = value(squash0(at[f].text).slice(1));
    const out = {}, head = header(lines);
    for (const f in found) { const n = plain(f, found[f]); if (n != null) out[f] = n; }
    if (head.hour) { out.hour = wholeHour(head.hour); at.hour = { sure: true }; }
    return { values: out, date: head.date, start: head.start, unsure: fix ? Object.keys(out).filter(f => !at[f] || !at[f].sure) : [], short: Object.keys(out).filter(f => found[f] && found[f].short) };
  }
  // "Duration 4 hr, 46 min, 44 sec   Dec 28 at 07:13:09 - ..." above the numbers
  const MONTHS = [/jan|ม\.?ค/, /feb|ก\.?พ/, /mar|มี\.?ค/, /apr|เม\.?ย/, /may|พ\.?ค/, /jun|มิ\.?ย/, /jul|ก\.?ค/, /aug|ส\.?ค/, /sep|ก\.?ย/, /oct|ต\.?ค/, /nov|พ\.?ย/, /dec|ธ\.?ค/];
  function header(lines) {
    const out = {};
    for (const l of lines) {
      const t = [...l].sort((a, b) => a.x0 - b.x0).map(w => w.text).join(' ').toLowerCase();
      const d = t.match(/(\d{1,2})\s*(?:h|ชม|ชั่วโมง)[^\d]{0,6}(\d{1,2})\s*(?:m|นาที)/);
      if (d && !out.hour) out.hour = +d[1] + +d[2] / 60;
      const m = t.match(/\b([a-z]{3,9})\.?\s*(\d{1,2})\s*(?:,\s*\d{4}\s*)?at\s*\d/), k = t.match(/(\d{1,2})\s*((?:[ก-ฮเ][ิี]?)\.?\s?[ก-ฮ]\.?)[^\d]{0,12}(?:\d{4}\D{0,6})?\d{1,2}:\d{2}/);
      const hit = m ? [m[1], +m[2]] : k ? [k[2].replace(/\s/g, ''), +k[1]] : null, i = hit ? MONTHS.findIndex(re => re.test(hit[0])) : -1;
      if (i >= 0 && hit[1] > 0 && hit[1] < 32 && !out.date) { // the picture has no year: take the latest one that is not in the future
        const now = new Date(Date.now() + 36e5 * 7), day = y => `${y}-${String(i + 1).padStart(2, '0')}-${String(hit[1]).padStart(2, '0')}`, y = now.getUTCFullYear();
        out.date = day(y) <= now.toISOString().slice(0, 10) ? day(y) : day(y - 1);
        const c = t.slice((m || k).index).match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?/); // the first time after the date is the start
        if (c && +c[1] < 24 && +c[2] < 60) out.start = String(c[3] ? +c[1] % 12 + (c[3] === 'pm' ? 12 : 0) : +c[1]).padStart(2, '0') + ':' + c[2];
      }
    }
    return out;
  }
  // One value as the sheet stores it.
  function plain(f, v) {
    if (KIND[f] === 'pct') return v.pct ?? null;
    if (f === 'retention') return v.time ?? v.num ?? null;
    if (f !== 'hour') return v.num ?? null;
    const n = v.time != null ? v.time / 3600 : v.num;
    return n > 0 && n <= 24 ? wholeHour(n) : null;
  }
  const wholeHour = n => n < .75 ? Math.round(n * 100) / 100 : Math.round(n); // the team logs whole hours

  /* ---------- the big numbers, read shape by shape ----------
     TikTok draws the decimals smaller than the whole part, which a general text reader gets wrong (2.13% became 213%).
     Its number font never changes, so each shape is compared with saved samples and the dots are found by size. */
  const GW = 10, GH = 14;
  // Dark shapes in a grey picture (dark text on white), as boxes with their own pixels.
  function shapes(gray, W, H) {
    const id = new Int32Array(W * H), out = [], stack = [];
    for (let i = 0; i < id.length; i++) {
      if (id[i] || gray[i] >= 128) continue;
      const n = out.length + 1, b = { x0: W, y0: H, x1: 0, y1: 0, ids: [n] };
      id[i] = n; stack.push(i);
      while (stack.length) {
        const p = stack.pop(), x = p % W, y = (p - x) / W;
        if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
        for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
          const q = p + dy * W + dx;
          if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && !id[q] && gray[q] < 128) { id[q] = n; stack.push(q); }
        }
      }
      out.push(b);
    }
    return { gray, W, H, id, list: out.filter(b => b.y1 - b.y0 > 1 && b.x1 - b.x0 > 1) };
  }
  function grid(S, b) { // average darkness on a small grid, stretched to the shape
    const g = new Float32Array(GW * GH + 1), n = new Float32Array(GW * GH), w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, K = 3;
    for (let gy = 0; gy < GH * K; gy++) for (let gx = 0; gx < GW * K; gx++) {
      const x = b.x0 + Math.min(w - 1, Math.floor((gx + .5) * w / (GW * K))), y = b.y0 + Math.min(h - 1, Math.floor((gy + .5) * h / (GH * K))), i = y * S.W + x, k = Math.floor(gy / K) * GW + Math.floor(gx / K);
      g[k] += S.id[i] && b.ids.includes(S.id[i]) ? 1 : 0; n[k]++;
    }
    for (let k = 0; k < n.length; k++) g[k] /= n[k];
    g[GW * GH] = w / h;
    return g;
  }
  function alike(a, b) {
    let ab = 0, aa = 0, bb = 0; const N = GW * GH; let ma = 0, mb = 0;
    for (let i = 0; i < N; i++) { ma += a[i] / N; mb += b[i] / N; }
    for (let i = 0; i < N; i++) { const x = a[i] - ma, y = b[i] - mb; ab += x * y; aa += x * x; bb += y * y; }
    return (aa && bb ? ab / Math.sqrt(aa * bb) : +(aa === bb)) - Math.abs(Math.log(a[N] / b[N])) * .5;
  }
  // The shapes of one number, left to right: dots, commas and signs.
  function parts(S, box) {
    const h = box.y1 - box.y0, list = S.list.filter(b => (b.x0 + b.x1) / 2 > box.x0 - h * .15 && (b.x0 + b.x1) / 2 < box.x1 + h * .15 && b.y0 > box.y0 - h * .35 && b.y1 < box.y1 + h * .35);
    if (!list.length) return null;
    // the general reader sometimes drops the last sign (108.52K), so follow the line to the right
    const line = list.filter(b => b.y1 - b.y0 > h * .4), feet = line.length ? line[0].y1 : box.y1;
    for (let more = true; more && list.length < 20;) {
      const end = Math.max(...list.map(b => b.x1));
      more = S.list.find(b => !list.includes(b) && b.x0 > end - 2 && b.x0 - end < h * .3 && Math.abs(b.y1 - feet) < h * .12 && b.y1 - b.y0 > h * .3);
      if (more) list.push(more);
    }
    const tall = Math.max(...list.map(b => b.y1 - b.y0 + 1)), first = list.filter(b => b.y1 - b.y0 + 1 > tall * .9)[0], base = first.y1, out = [];
    for (const b of list.filter(b => b.y1 > first.y0 + tall * .15).map(b => ({ ...b })).sort((a, b) => a.x0 - b.x0)) {
      const bh = b.y1 - b.y0 + 1;
      if (bh < tall * .25 && Math.abs(b.y1 - base) < tall * .1) { b.sign = '.'; out.push(b); continue; }
      if (bh < tall * .6 && b.y1 > base + tall * .07 && b.y0 > base - tall * .4) { b.sign = ','; out.push(b); continue; }
      const p = out.filter(o => !o.sign).pop(), over = p ? Math.min(p.x1, b.x1) - b.x0 : -1;
      if (p && over > Math.min(p.x1 - p.x0, b.x1 - b.x0) * .3) { p.ids = [...p.ids, ...b.ids]; p.x1 = Math.max(p.x1, b.x1); p.y0 = Math.min(p.y0, b.y0); p.y1 = Math.max(p.y1, b.y1); } // the three pieces of %
      else out.push(b);
    }
    return out;
  }
  // Every group of large shapes on one line that reads as a number.
  function numbers(S) {
    const all = S.list.filter(b => b.y1 - b.y0 > 7 && b.y1 - b.y0 < S.H / 3).sort((a, b) => a.x0 - b.x0), sizes = all.map(b => b.y1 - b.y0).sort((a, b) => a - b), usual = sizes[sizes.length >> 1] || 0;
    const seen = new Set(), out = [];
    for (const seed of all) {
      const h = seed.y1 - seed.y0 + 1;
      if (seen.has(seed) || h < usual * 1.35) continue;
      const box = { x0: seed.x0, y0: seed.y0, x1: seed.x1, y1: seed.y1 }; seen.add(seed);
      for (const b of S.list.filter(b => b.x0 > seed.x0 && b.y0 > seed.y0 - h * .1 && b.y1 < seed.y1 + h * .35).sort((a, b) => a.x0 - b.x0)) {
        if (b.x0 - box.x1 > h * .32) break;
        box.x1 = Math.max(box.x1, b.x1); seen.add(b);
      }
      const n = digits(S, box);
      if (n && n.worst > .42 && value(n.text)) out.push({ ...box, text: n.text, sure: n.sure > .5, glyphs: n.glyphs });
    }
    return out;
  }
  function digits(S, box, samples = SAMPLES) {
    const list = parts(S, box);
    if (!list) return null;
    const tall = Math.max(...list.map(b => b.y1 - b.y0 + 1));
    const glyphs = []; let sure = 1, worst = 1;
    for (const b of list) {
      if (b.sign) { glyphs.push([b.sign, 0]); continue; }
      let m = match(S, b, samples);
      if (!m.good && b.x1 - b.x0 > (b.y1 - b.y0) * .5) { const c = cut(S, b, tall, list, samples); if (c) m = c; }
      glyphs.push(...m.glyphs); sure = Math.min(sure, m.good ? Math.max(.6, m.fit) : .2); worst = Math.min(worst, m.fit);
    }
    // TikTok draws decimals smaller, so a drop in size between two digits is a dot even when the photo lost it.
    let text = '';
    glyphs.forEach(([c, size], i) => { const p = glyphs[i - 1]; if (p && /\d/.test(c) && /\d/.test(p[0]) && size < tall * .8 && p[1] > tall * .85 && !text.includes('.')) text += '.'; text += c; });
    return { text, sure, worst, glyphs };
  }
  function match(S, b, samples) {
    const g = grid(S, b), best = samples.map(([c, t]) => [alike(g, t), c]).sort((a, b) => b[0] - a[0]), second = best.find(x => x[1] !== best[0][1]);
    const fit = best[0][0], lead = fit - (second ? second[0] : 0);
    return { glyphs: [[best[0][1], b.y1 - b.y0 + 1, g]], fit, good: (fit > .78 && lead > .05) || (fit > .62 && lead > .12) };
  }
  // Signs that touch each other, as in a blurred photo: try the thin places and keep the split where every piece fits best.
  function cut(S, b, tall, list, samples) {
    const w = b.x1 - b.x0 + 1, sum = Array(w).fill(0), top = Array(w).fill(1e9), end = Array(w).fill(-1);
    for (let x = 0; x < w; x++) for (let y = b.y0; y <= b.y1; y++) { const i = y * S.W + b.x0 + x; if (S.id[i] && b.ids.includes(S.id[i])) { sum[x] += 255 - S.gray[i]; if (y < top[x]) top[x] = y; end[x] = y; } }
    const feet = list.filter(o => !o.sign && o.y1 - o.y0 + 1 > tall * .9)[0].y1, at = [0];
    for (let x = 3; x < w - 3; x++) if (sum[x] <= Math.min(sum[x - 1], sum[x - 2], sum[x + 1], sum[x + 2]) && sum[x] < 255 * tall * .45 && x - at[at.length - 1] > 2) at.push(x);
    at.push(w);
    if (at.length > 24) return null;
    const best = [{ score: 0, glyphs: [], fit: 1, good: true }];
    for (let j = 1; j < at.length; j++) for (let i = 0; i < j; i++) {
      if (!best[i] || at[j] - at[i] > tall * 1.1) continue;
      let y0 = 1e9, y1 = -1;
      for (let x = at[i]; x < at[j]; x++) { y0 = Math.min(y0, top[x]); y1 = Math.max(y1, end[x]); }
      if (y1 < 0) continue;
      const hh = y1 - y0 + 1, wide = at[j] - at[i];
      const m = hh < tall * .27 && wide < tall * .27 && Math.abs(y1 - feet) < tall * .12 ? { glyphs: [['.', 0]], fit: .85, good: true } : hh < tall * .4 ? null : match(S, { x0: b.x0 + at[i], x1: b.x0 + at[j] - 1, y0, y1, ids: b.ids }, samples);
      if (!m) continue;
      const score = best[i].score + wide * m.fit;
      if (!best[j] || score > best[j].score) best[j] = { score, glyphs: [...best[i].glyphs, ...m.glyphs], fit: Math.min(best[i].fit, m.fit), good: best[i].good && m.good };
    }
    return best[at.length - 1] || null;
  }
  const SAMPLES = /*SAMPLES*/[['%',1.119,'1bd5001b307edc106e10d85f20c800f81f33e300e82f3ab000ba6f3f60007fec5e27500ad5b8aff70003e2f7bc0008b1f45e001f61e35f006d21f47e00c800dbda00e3007fe3'],['0',0.752,'0029ec820005fffffe302efe68efc18ff4006ff4cfd0001ef9dfa0000cfeef80000cffef80000cffdf90000cfddfc0001efa8ff3005ff42efe56efd106ffffff40004beea300'],['1',0.454,'004cfffffc19fffffffecfffbcfffeffd506fffec92006ffff200006fffe000006fffe000006fffe000006fffe000006fffe000006fffe000006fffe000006fffe000004effc'],['2',0.732,'017cffb6001dffffffb09ffc89eff4efc2009ff74640006ff7000000aff5000007ffc000019ffe30002affd30003cffb20004eff910000bffe888886bfffffffffaffffffffe'],['3',0.734,'5fffffffe15ffffffff2278889fff200004dff910008ffe610001fffd710001fffffd1000224bff80000002dfe0330001bffcfb2003dfdaffc78dff72dffffffd0007cffc600'],['4',0.854,'0002effd10001affff20006fe9ff2001df75ff2008fd05ff204ff305ff20cf9005ff20ff965bffa7ffffffffffeffffffffe122229ff51000007ff20000007ff20000006fe20'],['5',0.717,'07fffffff809fffffff90cfc6666630cf90000000dfa4210000efffffa300effffffe2011115cffa0000002ffe0320000effcfc3003ffdaffc88dff71dffffffd0017cffc710'],['6',0.752,'00006efa100004efe200002efe300001bfe5000008ffa431002efffffd508fffeefff3dff9228ffbffd2001cfeefb1000bffcfe3003dfd5ffd88dff60affffffa0005beec600'],['7',0.691,'effffffffcfffffffffe798888befe0000002efd0000009ff7000005ffd100001cff6000008ffb100002eff400000bffa000005ffd300000dff7000007ffd100001cfe500000'],['8',0.76,'005cffc60007ffeeff701dfa129fe12ff5004ff21df8007fd006ffccff7004efffff403efd99dfe3afe2002efbefa0000bfedfc1001bfe9ff8338ff92dfffeffd2017dffd820'],['9',0.755,'005dffc6000bffffffb06ffd78dff6efe2003efdefb0002cffefd1002dffcff8229ffd4fffeefff905effffff300045aff9000006ffc100003efe300003dff600001cff80000'],['1',0.682,'02effff3002dfffff300dffffff300ffd7fff300fd25fff300d205fff3001005fff3000005fff3000005fff3000005fff3000105fff400ffffffffffffffffffffffffffffff'],['K',0.831,'df50007fe4ff7005ff90ff703efa10ff83dfc100ffcdff5000ffffff5000ffffffc100fff79ff500ff901dfc00ff7008ff40ff7002dfa0ff70008fe3ff70002efbce50000aee'],['s',0.782,'037dffe9402affffffc35ffc22bff88ff90016628ffc1000003effda310007fffffc50006aefffe5000024effd0120004fffbdc3004efeaffd77dff92cffffffa2038dfed830'],['1',0.453,'013ceffeb317effffffedffffffffffffffffffd6aaafffffc00008ffff700003ffff300008ffff30000cffff30000cffff30000cffff30000cffff30000cffff300001bfd71'],['2',0.727,'006cffea0008efffffc02efffffffa1ffb58effd022101bffc000004dff500003affc00004cffd30006dffd30028effe4000cfffff8322efffffedd8dffffffffe4cdefffec8'],['3',0.683,'0beffffeb20efffffff808affffff8000cffffe3000cffff70000fffff30000dfffff300028afffb000002bfff2751019ffebffb69effdcfffffffe60dffffff9000aefeb500'],['4',0.828,'00000cff300003cfffd00008fffff0007ffffff002ffffffa02aff8cffa07fff8dffc0affffffff7affffffffdaffffffffdcaaacfffd050000aff8030000aff50000005fc00'],['6',0.819,'00003cf6000002dfd500002dff8000028ffc000006dfff81000cfffffd503effffffe2cfffdbfffcfffd30cffefffd308fffdffe98ffff5dfffffff908ffffff93004ffff610'],['7',0.639,'3fffffffd8ffffffffff9fffffffff03557cffff00000afffc00002cfff800008effc00003dffd200029fff800015fff900004dffd300019ffd500003aff8100002cd8100000'],['8',0.754,'005dfffc2005efffffc00cfffffff30dffd3dff50afffffff20afffffff00dfffffff37ffffffffbdffa339ffefff8007ffffffe88efffaffffffffb0dffffffd0028dffb500'],['9',0.759,'003cfff80037dfffff80fffffffff7ffffc5cfffffff005fffffff30afffcfffdaffff3dffffffff05dffffffc0037ffffd30000ffff800007fff800002cff8000005ffc0000'],['K',0.811,'08d60007b80dfc00affb7dfdacffd17efffffc307efffff7008efffff700aefffff910befffffd40befd7cff90befc06efc0dff800dff5cff6005efbafe4000bff18810004cb'],['%',1.034,'09e50000006fff203f40afff70cd10efefa5f800ffdfedf300cffffff1006ffffffc501bfffffff6004dfffffb002dfffefe004fddfefd00be38fffc01db02fff70082008fd2'],['s',0.682,'005cff553007ffffffd38ffffffff5ffffffff82fffffff800cffffff8005fffffff7000fffffff500fffffffc5cfffffffffffffffffffffffffff83dffffff7003ffffc500']].map(([c, w, t]) => [c, Float32Array.from([...[...t].map(x => parseInt(x, 16) / 15), w])]);

  root.KBRead = { read, value, plain, wholeHour, shapes, digits, parts, grid, numbers };
})(globalThis);
