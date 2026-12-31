/* Add a live from a picture: read the numbers, let the person check them and pick who it was, then save. */
(() => {
  'use strict';
  const { h, icon, avatar, segment, placeInk, today, addDays, dShort, full, hosts, rooms, recent, refresh } = window.KBApp;
  const CFG = window.KB_CONFIG, box = document.querySelector('#entry'), drop = document.querySelector('#drop');
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const FIELDS = [ // key, label, unit, percent
    ['hour', 'ชั่วโมงไลฟ์', 'ชม.'], ['revenue', 'รายได้', 'บาท'], ['ads', 'ค่าโฆษณา', 'บาท'], ['sold', 'ชิ้นที่ขาย', 'ชิ้น'],
    ['viewers', 'ผู้ชม', 'คน'], ['comments', 'คอมเมนต์', ''], ['ctr', 'LIVE CTR', '%', 1], ['ctor', 'CTOR', '%', 1],
    ['gmvh', 'GMV/ชม.', 'บาท'], ['impressions', 'Product impression', ''], ['clicks', 'Product click', ''], ['follow', 'Follow rate', '%', 1], ['retention', 'Retention', 'วินาที']
  ];
  const SHEET_ORDER = ['date', 'host', 'job', 'room', 'hour', 'revenue', 'viewers', 'comments', 'ads', 'sold', 'ctr', 'ctor', 'gmvh', 'impressions', 'clicks', 'follow', 'retention'];
  const MAIN = ['hour', 'revenue', 'ads', 'sold', 'viewers', 'comments', 'ctr', 'ctor', 'gmvh']; // filled for every live; the rest may stay empty
  const START_FROM = '2027-01-01', hasStart = d => d >= START_FROM; // the monthly tabs have a start time column from here on
  let cur = null, keep = { date: '', room: '' }, busy = false;

  /* ---------- reading a picture (runs on this device, the picture is not sent anywhere) ---------- */
  let engine = null;
  function loadEngine() {
    if (engine) return engine;
    const dir = new URL('assets/ocr/', document.baseURI).href;
    engine = new Promise((ok, no) => { const el = h('script', { src: dir + 'tesseract.min.js' }); el.onload = ok; el.onerror = () => no(new Error('โหลดตัวอ่านภาพไม่ได้')); document.head.append(el); })
      .then(() => window.Tesseract.createWorker(['eng', 'tha'], 1, { workerPath: dir + 'worker.min.js', corePath: dir, langPath: dir }))
      .then(async w => { await w.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' }); return w; });
    engine.catch(() => { engine = null; });
    return engine;
  }
  async function prepare(file) { // larger, and only the text kept: coloured marks, badges and backgrounds turn white
    const img = await createImageBitmap(file), scale = Math.min(3, Math.max(1, 1800 / img.width), Math.sqrt(9e6 / (img.width * img.height)));
    const c = h('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height), d = px.data, gray = new Uint8ClampedArray(d.length / 4); let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
    const dark = sum / gray.length < 115;
    if (dark) { // light text: compare with the background around it, so a photo of a screen with glare or colour still works
      const W = c.width, H = c.height, m = new Uint8ClampedArray(gray.length);
      for (let i = 0; i < m.length; i++) m[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      const cell = 24, cw = Math.ceil(W / cell), ch = Math.ceil(H / cell), low = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { // the background of a cell is its darker half
        const v = [];
        for (let yy = y * cell; yy < Math.min(H, (y + 1) * cell); yy += 3) for (let xx = x * cell; xx < Math.min(W, (x + 1) * cell); xx += 3) v.push(m[yy * W + xx]);
        low[y * cw + x] = v.sort((a, b) => a - b)[v.length >> 2] || 0;
      }
      const at = (x, y) => { let best = 255; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = low[Math.min(ch - 1, Math.max(0, y + j)) * cw + Math.min(cw - 1, Math.max(0, x + i))]; if (q < best) best = q; } return best; };
      const back = low.map((_, i) => at(i % cw, Math.floor(i / cw)));
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const b = Math.min(120, back[Math.floor(y / cell) * cw + Math.floor(x / cell)]), ink = Math.max(0, (m[i] - b) / (235 - b));
        gray[i] = 255 - ink * 255;
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 - Math.max(0, ink - .12) * 520;
      }
    } else for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = gray[i / 4] = Math.max(d[i], d[i + 1], d[i + 2]);
    g.putImageData(px, 0, 0);
    return { c, gray };
  }
  async function readImage(file) {
    const [w, { c, gray }] = [await loadEngine(), await prepare(file)];
    const { data } = await w.recognize(c, {}, { blocks: true, text: false });
    const lines = (data.blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines).map(l => l.words.map(x => ({ text: x.text, ...x.bbox })));
    const S = window.KBRead.shapes(gray, c.width, c.height);
    return window.KBRead.read(lines, S);
  }

  /* ---------- pictures in: everything dropped before saving belongs to one live ---------- */
  const blank = () => ({ date: keep.date || today(), room: keep.room, v: {}, from: {}, pics: [], raw: {} });
  function add(files) {
    const list = [...files].filter(f => f.type.startsWith('image/'));
    open();
    if (!list.length) return note('ใช้ได้เฉพาะไฟล์ภาพ เช่น JPG หรือ PNG', 'bad');
    if (cur.pics.length + list.length > 6) return note('หนึ่งไลฟ์ใส่ได้ไม่เกิน 6 ภาพ', 'bad');
    note(null);
    for (const f of list) cur.pics.push({ file: f, url: URL.createObjectURL(f), state: 'wait' });
    render(true); work(cur);
  }
  async function work(it) {
    if (it.working) return;
    it.working = true;
    for (let p; (p = it.pics.find(x => x.state === 'wait'));) {
      p.state = 'reading'; if (it === cur) render();
      try { p.got = await readImage(p.file); p.state = 'read'; } catch (e) { console.warn(e); p.state = 'failed'; }
      merge(it);
    }
    it.working = false;
    if (it === cur) render(true);
  }
  // The picture with the highest GMV is the latest one, so its numbers win. Anything typed by hand stays.
  function merge(it) {
    const read = it.pics.filter(p => p.got).map(p => p.got).sort((a, b) => (b.values.revenue || 0) - (a.values.revenue || 0));
    for (const k in it.from) { delete it.v[k]; delete it.from[k]; }
    const put = (k, v, how) => { if (it.v[k] == null) { it.v[k] = v; it.from[k] = how; } };
    for (const [k] of FIELDS) {
      const g = read.find(g => g.values[k] != null);
      if (g) put(k, g.values[k], g.unsure.includes(k) ? 'unsure' : 'auto');
    }
    const dated = read.find(g => g.date);
    if (dated && !it.dated) { it.date = dated.date; it.fromPic = true; }
    if (!it.timed) it.start = read.find(g => g.start)?.start || '';
    const pair = read.find(g => g.values.gmvh > 0 && g.values.revenue > 0);
    if (pair && pair.values.revenue / pair.values.gmvh <= 24) put('hour', window.KBRead.wholeHour(pair.values.revenue / pair.values.gmvh), 'calc');
    const gmv = [...new Set(read.map(g => g.values.revenue).filter(x => x > 0))];
    it.clash = gmv.length > 1 ? gmv : null;
    it.short = read.some(g => g.short.length);
  }
  function drop1(p) { URL.revokeObjectURL(p.url); cur.pics.splice(cur.pics.indexOf(p), 1); merge(cur); render(true); }
  const pick = fn => { const i = h('input', { type: 'file', accept: 'image/*', multiple: true }); i.addEventListener('change', () => fn(i.files)); i.click(); };

  /* ---------- the form ---------- */
  function open() { if (!cur) cur = blank(); if (!box.open) { box.showModal(); render(true); } }
  function next() { if (cur) for (const p of cur.pics) URL.revokeObjectURL(p.url); cur = blank(); if (box.open) render(true); }
  const num = t => { const s = String(t).replace(/[,\s%฿]/g, ''); return s === '' ? null : Number(s); };
  const shown = (k, pct) => { const v = cur.v[k]; return v == null ? '' : Number.isNaN(v) ? cur.raw[k] : pct ? String(Math.round(v * 1e4) / 100) : v.toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  function problems() {
    const v = cur.v, need = [], odd = [];
    if (!cur.host) need.push('ชื่อคนไลฟ์');
    if (!cur.date) need.push('วันที่');
    if (!cur.room) need.push('ห้อง');
    for (const [k, l] of FIELDS) if (Number.isNaN(v[k]) || v[k] < 0) need.push(`${l} เป็นตัวเลข`);
    if (v.hour == null) need.push('ชั่วโมงไลฟ์'); else if (v.hour <= 0 || v.hour > 24) need.push('ชั่วโมงไลฟ์ 0–24');
    if (v.revenue == null) need.push('รายได้');
    if (cur.clash) odd.push(`GMV ในภาพไม่เท่ากัน (${cur.clash.map(full).join(' กับ ')}) อาจเป็นคนละไลฟ์`);
    const empty = FIELDS.filter(f => MAIN.includes(f[0]) && v[f[0]] == null && !['hour', 'revenue', 'gmvh'].includes(f[0])).map(f => f[1]);
    if (hasStart(cur.date) && !cur.start) empty.unshift('เวลาขึ้นไลฟ์');
    if (empty.length && !need.length) odd.push(`ยังว่าง ${empty.join(', ')}`);
    if (v.ctor > .5) odd.push('CTOR สูงกว่า 50%');
    if (v.ctr > 1) odd.push('LIVE CTR เกิน 100%');
    if (v.gmvh > 0 && v.hour > 0 && v.revenue > 0 && Math.abs(v.revenue / v.hour / v.gmvh - 1) > .5) odd.push('รายได้ ÷ ชั่วโมง ไม่ใกล้กับ GMV/ชม.');
    if (v.ads > v.revenue && v.revenue > 0) odd.push('ค่าโฆษณามากกว่ารายได้');
    if (cur.date > today()) odd.push('วันที่อยู่ในอนาคต');
    const twin = cur.host && recent(cur.host).find(r => r.date === cur.date && r.room === cur.room && v.revenue > 0 && Math.abs(r.revenue / v.revenue - 1) < .02);
    if (twin) odd.push(`มีไลฟ์ของ ${cur.host} วันและห้องนี้ รายได้ ${full(twin.revenue)} ในข้อมูลแล้ว อาจซ้ำ`);
    const past = cur.host ? recent(cur.host).map(r => r.revenue || 0) : [];
    if (past.length > 9 && v.revenue > Math.max(...past) * 3) odd.push(`รายได้สูงกว่าที่ ${cur.host} เคยทำมาก`);
    return { need, odd };
  }
  let message = null;
  function note(text, tone, action) { message = text && { text, tone, action }; const el = box.querySelector('.emsg'); if (el) drawNote(el); }
  function drawNote(el) { el.className = 'emsg ' + (message ? message.tone || '' : ''); el.replaceChildren(...(message ? [h('span', {}, message.text), message.action || ''] : [])); }

  function render(reset) {
    const it = cur, active = !reset && document.activeElement?.dataset?.k, scroll = box.querySelector('.eform')?.scrollTop || 0;
    const reading = it.pics.find(p => p.state === 'reading' || p.state === 'wait'), done = it.pics.filter(p => p.state === 'read').length, count = Object.values(it.from).length;
    const status = reading ? 'กำลังอ่านตัวเลขจากภาพ' : !it.pics.length ? 'ใช้ภาพหน้าจอที่เห็นตัวเลขครบ ถ้าภาพเดียวไม่ครบ เพิ่มอีกภาพได้'
      : !done ? 'อ่านภาพไม่ได้ กรอกเองได้เลย' : count ? `อ่านได้ ${count} ช่อง` : 'ไม่พบตัวเลขที่รู้จักในภาพ กรอกเองได้เลย';
    if (reset || !it.gap) it.gap = count ? FIELDS.map(f => f[0]).filter(k => it.v[k] == null && MAIN.includes(k)) : [];
    if (it.pic && !it.pics.includes(it.pic)) it.pic = null;
    const pic = it.pic || it.pics[it.pics.length - 1];
    const who = h('button', { class: 'btn whobtn' + (it.host ? '' : ' unset'), type: 'button', 'data-k': 'host', onclick: choose }, it.host ? avatar(it.host) : icon('users'), h('span', { class: 'grow' }, it.host || 'เลือกคนไลฟ์'), icon('chevron-down'));
    const date = h('input', { type: 'date', value: it.date, max: addDays(today(), 1), 'data-k': 'date', 'aria-label': 'วันที่ไลฟ์' });
    date.addEventListener('change', () => { it.date = date.value; it.dated = true; it.fromPic = false; box.querySelector('.dth').textContent = it.date ? dShort(it.date) : ''; box.querySelector('.etime').hidden = !hasStart(it.date); check(); });
    const time = h('input', { type: 'time', value: it.start || '', 'data-k': 'start', id: 'e-start' });
    time.addEventListener('input', () => { it.start = time.value; it.timed = true; time.closest('.ef').classList.remove('auto'); check(); });
    const timeBox = h('div', { class: 'ef etime' + (it.start && !it.timed ? ' auto' : '') }, h('label', { for: 'e-start' }, 'เวลาขึ้นไลฟ์'), time);
    timeBox.hidden = !hasStart(it.date);
    const seg = (items, val, fn, a) => segment(items.map(x => [x, x]), val, fn, a);
    const roomSeg = seg(rooms(), it.room, k => { it.room = k; render(); }, 'er'), jobSeg = seg(['Full-Time', 'Freelance'], it.job, k => { it.job = k; render(); }, 'ej');
    const field = ([k, label, unit, pct]) => {
      const i = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: shown(k, pct), 'data-k': k, id: 'e-' + k });
      const wrap = h('div', { class: 'ef ' + (it.from[k] || '') }, h('label', { for: 'e-' + k }, label, ['hour', 'revenue'].includes(k) ? h('i', {}, ' *') : null), h('span', { class: 'ein' }, i, unit && h('small', {}, unit)));
      i.addEventListener('input', () => { const n = num(i.value); it.raw[k] = i.value; it.v[k] = n == null ? null : pct ? Math.round(n * 100) / 1e4 : n; delete it.from[k]; wrap.className = 'ef'; check(); });
      return wrap;
    };
    const rest = FIELDS.filter(f => !it.gap.includes(f[0]));
    const other = it.gap.includes('comments') ? 'ความคิดเห็น' : it.gap.some(k => ['ctr', 'ctor', 'ads'].includes(k)) ? 'CTR ของ LIVE' : '', nothing = other && `หน้าที่มี "${other}"`;
    box.replaceChildren(
      h('div', { class: 'ehead' }, h('h2', {}, 'เพิ่มข้อมูลไลฟ์'),
        h('div', { class: 'end' }, it.pics.length ? h('button', { class: 'btn', type: 'button', onclick: () => { note(null); next(); } }, 'เริ่มใหม่') : null, h('button', { class: 'btn icon', type: 'button', 'aria-label': 'ปิด', title: 'ปิด', onclick: () => box.close() }, icon('x')))),
      h('div', { class: 'ebody' },
        h('div', { class: 'epic' },
          pic ? h('a', { href: pic.url, target: '_blank', title: 'เปิดภาพขนาดเต็ม' }, h('img', { src: pic.url, alt: 'ภาพที่ใช้อ่านข้อมูล' }))
            : h('button', { class: 'ezone', type: 'button', onclick: () => pick(add) }, icon('image-plus'), h('b', {}, 'เลือกภาพ'), h('span', {}, 'หรือลากมาวาง หรือกด Ctrl+V')),
          h('div', { class: 'estat ' + (reading ? 'reading' : done ? 'read' : ''), role: 'status' }, reading ? icon('refresh-cw') : null, status),
          it.pics.length ? h('div', { class: 'ethumbs' }, it.pics.map((p, i) => h('span', { class: p === pic ? 'on' : '' }, h('button', { type: 'button', 'aria-label': `ดูภาพที่ ${i + 1}`, onclick: () => { it.pic = p; render(); } }, h('img', { src: p.url, alt: '' })),
            reading ? null : h('button', { class: 'erem', type: 'button', 'aria-label': `เอาภาพที่ ${i + 1} ออก`, title: 'เอาภาพนี้ออก', onclick: () => drop1(p) }, icon('x')))),
            h('button', { class: 'emore', type: 'button', onclick: () => pick(add), title: 'เพิ่มภาพของไลฟ์เดียวกัน' }, icon('image-plus'), 'เพิ่มภาพ')) : null),
        h('div', { class: 'eform' },
          count ? h('h3', {}, 'ระบุเพิ่ม') : null,
          h('div', { class: 'etop' }, h('div', { class: 'ef' }, h('label', {}, 'คนไลฟ์', h('i', {}, ' *')), who), h('div', { class: 'ef' }, h('label', {}, 'วันที่ไลฟ์ ', h('b', { class: 'dth' }, it.date ? dShort(it.date) : ''), h('i', {}, ' *')), date), timeBox),
          h('div', { class: 'ef' }, h('label', {}, 'ห้อง', h('i', {}, ' *')), roomSeg), h('div', { class: 'ef' }, h('label', {}, 'ประเภทงาน'), jobSeg),
          it.gap.length ? h('div', { class: 'egap' }, h('p', {}, 'ไม่พบในภาพ', nothing ? ` เพิ่มภาพ${nothing} หรือกรอกเอง` : ' กรอกเอง'), h('div', { class: 'egrid' }, FIELDS.filter(f => it.gap.includes(f[0])).map(field))) : null,
          count ? h('h3', {}, 'ตรวจตัวเลขที่อ่านได้') : null,
          h('div', { class: 'egrid' }, rest.map(field)),
          count ? h('p', { class: 'ehint' }, h('span', { class: 'key' }), 'อ่านจากภาพ', Object.values(it.from).includes('calc') ? [h('span', { class: 'key calc' }), 'คำนวณให้'] : null, Object.values(it.from).includes('unsure') ? [h('span', { class: 'key unsure' }), 'อ่านไม่ชัด'] : null, it.short ? h('span', {}, 'ภาพย่อเป็น K จึงได้ตัวเลขใกล้เคียง') : null) : null)),
      h('div', { class: 'efoot' }, h('div', { class: 'emsg', role: 'status' }), h('div', { class: 'echeck' }), h('button', { class: 'btn', type: 'button', id: 'ecopy', onclick: copyRow, title: 'คัดลอกเพื่อไปวางในชีต เริ่มที่คอลัมน์ B' }, icon('copy'), 'คัดลอกแถว'),
        h('button', { class: 'btn primary', type: 'button', id: 'esave', onclick: () => save(false) }, icon('save'), busy ? 'กำลังบันทึก' : 'บันทึกลงชีต')));
    drawNote(box.querySelector('.emsg'));
    check();
    box.querySelector('.eform').scrollTop = reset ? 0 : scroll;
    placeInk(roomSeg); placeInk(jobSeg);
    if (active) box.querySelector(`[data-k="${active}"]`)?.focus({ preventScroll: true });
  }
  function check() {
    const { need, odd } = problems(), el = box.querySelector('.echeck');
    if (!el) return;
    el.className = 'echeck' + (need.length ? '' : odd.length ? ' warn' : ' ok');
    el.replaceChildren(need.length ? 'ยังขาด: ' + need.join(', ') : odd.length ? 'ควรตรวจ: ' + odd.join(', ') : 'ข้อมูลครบแล้ว');
    box.querySelector('#ecopy').disabled = !!need.length;
    box.querySelector('#esave').disabled = !!need.length || busy || !!cur.working;
  }

  /* ---------- who was live ---------- */
  function choose() {
    const all = hosts(), input = h('input', { type: 'search', placeholder: 'พิมพ์ชื่อเพื่อค้นหา', 'aria-label': 'ค้นหาชื่อ' }), grid = h('div', { class: 'wgrid' });
    const dlg = h('dialog', { class: 'whodlg', 'aria-label': 'เลือกคนไลฟ์' }, h('div', { class: 'ehead' }, h('h2', {}, 'เป็นไลฟ์ของใคร'), h('div', { class: 'end' }, h('button', { class: 'btn icon', type: 'button', 'aria-label': 'ปิด', onclick: () => dlg.close() }, icon('x')))), input, grid);
    const fill = () => {
      const q = input.value.trim().toLowerCase(), list = all.filter(x => x.name.toLowerCase().includes(q));
      grid.replaceChildren(...(list.length ? list.map(x => h('button', { class: 'wcard' + (cur.host === x.name ? ' on' : ''), type: 'button', onclick: () => { cur.host = x.name; if (['Full-Time', 'Freelance'].includes(x.job)) cur.job = x.job; dlg.close(); render(); } }, avatar(x.name, 'l'), h('span', {}, x.name)))
        : [h('p', { class: 'ehint' }, 'ไม่พบชื่อนี้ เพิ่มชื่อใหม่ได้ในชีต "รายชื่อ"')]));
    };
    input.addEventListener('input', fill);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (input.value.trim()) grid.querySelector('button')?.click(); } });
    dlg.addEventListener('close', () => { dlg.remove(); box.querySelector('[data-k=host]')?.focus({ preventScroll: true }); });
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    fill(); document.body.append(dlg); dlg.showModal();
    if (matchMedia('(hover:hover)').matches) input.focus();
  }

  /* ---------- out: to the sheet, or to the clipboard ---------- */
  function rowNow() {
    const v = { ...cur.v };
    if (v.gmvh == null && v.hour > 0) v.gmvh = Math.round(v.revenue / v.hour * 100) / 100;
    return { date: cur.date, host: cur.host, job: cur.job || '', room: cur.room, ...(hasStart(cur.date) && cur.start ? { start: cur.start } : {}), ...v };
  }
  async function copyRow() {
    const r = rowNow(), rate = FIELDS.filter(f => f[3]).map(f => f[0]);
    const order = hasStart(r.date) ? SHEET_ORDER.flatMap(k => (k === 'hour' ? ['start', 'hour'] : [k])) : SHEET_ORDER;
    const text = order.map(k => r[k] == null ? '' : rate.includes(k) ? Math.round(r[k] * 1e4) / 100 + '%' : r[k]).join('\t');
    try { await navigator.clipboard.writeText(text); note(`คัดลอกแล้ว ไปที่ชีต ${MON[+r.date.slice(5, 7) - 1]} ${r.date.slice(0, 4)} แล้ววางที่คอลัมน์ B ของแถวว่าง`, 'good', h('button', { class: 'btn', type: 'button', onclick: () => { note(null); next(); } }, 'ไลฟ์ถัดไป')); }
    catch { note('เบราว์เซอร์ไม่อนุญาตให้คัดลอก', 'bad'); }
  }
  const PINKEY = 'kitbeez-pin';
  const saved = { get() { try { return localStorage.getItem(PINKEY) || ''; } catch { return this.v || ''; } }, set(v) { this.v = v; try { v ? localStorage.setItem(PINKEY, v) : localStorage.removeItem(PINKEY); } catch { /* storage blocked */ } } };
  function askPin(why) {
    return new Promise(done => {
      const i = h('input', { type: 'password', autocomplete: 'off', 'aria-label': 'รหัสบันทึกข้อมูล' });
      const dlg = h('dialog', { class: 'whodlg pin', 'aria-label': 'รหัสบันทึกข้อมูล' }, h('form', { method: 'dialog' }, h('h2', {}, 'รหัสบันทึกข้อมูล'), h('p', { class: 'ehint' }, why || 'ใส่ครั้งเดียว เครื่องนี้จะจำไว้ให้'), i, h('div', { class: 'end' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close('') }, 'ยกเลิก'), h('button', { class: 'btn primary', value: 'ok' }, 'ตกลง'))));
      dlg.addEventListener('close', () => { const v = dlg.returnValue === 'ok' ? i.value.trim() : ''; dlg.remove(); done(v); });
      document.body.append(dlg); dlg.showModal(); i.focus();
    });
  }
  async function send(body, why) {
    let pin = why ? '' : saved.get();
    if (!pin) { pin = await askPin(why); if (!pin) return null; }
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
    let reply;
    try {
      const res = await fetch(CFG.entryUrl, { method: 'POST', body: JSON.stringify({ ...body, pin }), credentials: 'omit', signal: stop.signal }); // plain text body: Apps Script cannot answer a CORS preflight
      reply = await res.json();
    } finally { clearTimeout(timer); }
    if (reply.pin) { saved.set(''); return send(body, reply.error); }
    saved.set(pin);
    return reply;
  }
  async function save(force) {
    if (busy) return;
    if (!CFG.entryUrl) return note('ยังไม่ได้เชื่อมกับชีต ใช้ปุ่ม "คัดลอกแถว" ไปวางในชีตก่อนได้', 'bad');
    const it = cur, row = rowNow();
    busy = true; note(null); render();
    let reply, failed;
    try { reply = await send({ row, force }); } catch { failed = true; }
    busy = false;
    if (failed) { render(); return note('ไม่ได้รับคำตอบจากชีต เปิดดูในชีตก่อนว่าบันทึกแล้วหรือยัง แล้วค่อยลองใหม่', 'bad'); }
    if (!reply) return render();
    if (reply.duplicate) { render(); return note(reply.error, 'bad', h('button', { class: 'btn', type: 'button', onclick: () => save(true) }, 'บันทึกซ้ำ')); }
    if (!reply.ok) { render(); return note(reply.error || 'บันทึกไม่สำเร็จ', 'bad'); }
    keep = { date: it.date, room: it.room };
    if (cur === it) next();
    note(`บันทึก ${row.host} ${dShort(row.date)} รายได้ ${full(row.revenue)} บาท แล้ว`, 'good', h('button', { class: 'btn', type: 'button', onclick: () => undo(reply) }, icon('undo-2'), 'เลิกทำ'));
    refresh();
  }
  async function undo(at) {
    note('กำลังเลิกทำ');
    let r; try { r = await send({ undo: { sheet: at.sheet, source: at.source } }); } catch { r = null; }
    note(r && r.ok ? 'ลบแถวที่เพิ่งบันทึกแล้ว' : (r && r.error) || 'เลิกทำไม่สำเร็จ ลบแถวในชีตได้โดยตรง', r && r.ok ? 'good' : 'bad');
    if (r && r.ok) refresh();
  }

  /* ---------- drop or paste anywhere on the dashboard ---------- */
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  let hide;
  addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); drop.hidden = false; (box.open ? box : document.body).append(drop); clearTimeout(hide); hide = setTimeout(() => { drop.hidden = true; }, 250); });
  addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); drop.hidden = true; add(e.dataTransfer.files); });
  addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.some(x => x.type.startsWith('image/'))) { e.preventDefault(); add(f); } });
  box.addEventListener('close', () => { message = null; });
  window.KBEntry = { open, add };
})();
