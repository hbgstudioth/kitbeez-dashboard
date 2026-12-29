/* ตัวรับข้อมูลของแดชบอร์ด KITBEEZ
   วิธีติดตั้งอยู่ใน README หัวข้อ "เชื่อมกับชีตแยกเดือน"
   1) เปลี่ยนรหัสในบรรทัดถัดไป  2) กด Deploy > New deployment > Web app
      Execute as: Me    Who has access: Anyone */
const PIN = 'เปลี่ยนรหัสตรงนี้';

const NAMES = 'รายชื่อ';
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
// ชื่อช่องที่แดชบอร์ดส่งมา -> หัวคอลัมน์ในชีต
const COLS = {
  date: 'DDMMYY', host: 'LIVE HOST', job: 'JOB TITLE', room: 'ROOM', hour: 'HOUR', revenue: 'REVENUE(THB)', viewers: 'VIEWERS',
  comments: 'COMMENT(N)', ads: 'ADS SPENT (THB)', sold: 'SOLD ITEMS', ctr: 'LIVE CTR', ctor: 'CTOR', gmvh: 'GMV/H',
  impressions: 'PRODUCT IMPRESSION', clicks: 'PRODUCT CLICK', follow: 'FOLLOW RATE', retention: 'RETENTION(S)', source: 'ที่มา'
};
const READ = ['date', 'host', 'job', 'room', 'hour', 'revenue', 'viewers', 'comments', 'ads', 'sold', 'ctr', 'ctor', 'gmvh', 'follow', 'retention'];
const NUMBERS = ['hour', 'revenue', 'viewers', 'comments', 'ads', 'sold', 'ctr', 'ctor', 'gmvh', 'impressions', 'clicks', 'follow', 'retention'];
const RATES = ['ctr', 'ctor', 'follow'];
const NEW_FILE_FROM = '2027-01-01'; // ก่อนวันนี้ แดชบอร์ดใช้ไฟล์เดิม และรับเฉพาะแถวที่บันทึกจากหน้าเว็บ

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function norm_(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function monthName_(iso) { return MONTHS[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4); }
// หาแถวหัวตารางเอง หัวแต่ละช่องมีชื่อไทยบรรทัดบน ชื่อที่ใช้จับคู่อยู่บรรทัดล่าง
function columns_(sheet) {
  const top = sheet.getRange(1, 1, Math.min(10, sheet.getLastRow()), sheet.getLastColumn()).getValues().map(r => r.map(h => norm_(String(h).split('\n').pop()).toUpperCase()));
  const line = top.findIndex(r => r.indexOf(COLS.date) >= 0 && r.indexOf(COLS.host) >= 0), head = top[line] || [], at = {};
  Object.keys(COLS).forEach(k => { at[k] = head.indexOf(COLS[k]); });
  ['date', 'host', 'room', 'hour', 'revenue'].forEach(k => { if (at[k] < 0) throw new Error('ไม่พบคอลัมน์ ' + COLS[k] + ' ในชีต ' + sheet.getName()); });
  Object.defineProperty(at, 'first', { value: line + 2 }); // แถวแรกของข้อมูล
  return at;
}
function people_(ss) {
  const v = ss.getSheetByName(NAMES).getDataRange().getValues().slice(1);
  return { names: v.filter(r => norm_(r[0])).map(r => [norm_(r[0]), norm_(r[1])]), rooms: v.map(r => norm_(r[3])).filter(String) };
}

function doGet() {
  try {
    const cache = CacheService.getScriptCache(), hit = cache.get('rows');
    if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
    const ss = SpreadsheetApp.getActiveSpreadsheet(), zone = ss.getSpreadsheetTimeZone(), rows = [];
    ss.getSheets().forEach(sheet => {
      const m = sheet.getName().match(/^(\S+) (\d{4})$/);
      if (!m || MONTHS.indexOf(m[1]) < 0) return;
      const at = columns_(sheet);
      if (sheet.getLastRow() < at.first) return;
      sheet.getRange(at.first, 1, sheet.getLastRow() - at.first + 1, sheet.getLastColumn()).getValues().forEach(r => {
        if (!(r[at.date] instanceof Date) || !norm_(r[at.host])) return;
        const date = Utilities.formatDate(r[at.date], zone, 'yyyy-MM-dd');
        if (date < NEW_FILE_FROM && !(at.source >= 0 && norm_(r[at.source]))) return;
        rows.push(READ.map(k => k === 'date' ? date : at[k] < 0 || r[at[k]] === '' ? null : NUMBERS.indexOf(k) < 0 ? norm_(r[at[k]]) : typeof r[at[k]] === 'number' ? r[at[k]] : null));
      });
    });
    const text = JSON.stringify(Object.assign({ ok: true, rows: rows }, people_(ss)));
    if (text.length < 30000) cache.put('rows', text, 60); // แคชรับได้ไม่เกิน 100 KB
    return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
  } catch (e) { return out_({ ok: false, error: String(e.message || e) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const q = JSON.parse(e.postData.contents), cache = CacheService.getScriptCache(), wrong = +(cache.get('wrong') || 0);
    if (PIN === 'เปลี่ยนรหัสตรงนี้' || PIN.length < 6) return out_({ ok: false, error: 'ยังไม่ได้ตั้งรหัสใน Apps Script (อย่างน้อย 6 ตัว)' });
    if (wrong >= 10) return out_({ ok: false, error: 'ใส่รหัสผิดหลายครั้ง รอ 10 นาทีแล้วลองใหม่' });
    if (String(q.pin) !== PIN) { cache.put('wrong', String(wrong + 1), 600); return out_({ ok: false, pin: true, error: 'รหัสไม่ถูกต้อง' }); }
    lock.waitLock(20000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const reply = q.undo ? undo_(ss, q.undo) : add_(ss, q.row, q.force);
    SpreadsheetApp.flush();
    cache.remove('rows');
    return out_(reply);
  } catch (err) { return out_({ ok: false, error: String(err.message || err) }); }
  finally { lock.releaseLock(); }
}

function add_(ss, row, force) {
  const zone = ss.getSpreadsheetTimeZone(), date = String(row.date || '');
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new Error('วันที่ไม่ถูกต้อง');
  const sheet = ss.getSheetByName(monthName_(date));
  if (!sheet) throw new Error('ไม่มีชีตของเดือน ' + monthName_(date));
  const list = people_(ss), host = norm_(row.host), room = norm_(row.room), job = norm_(row.job);
  const known = list.names.map(n => n[0]).filter(n => n.toLowerCase() === host.toLowerCase())[0];
  if (!known) throw new Error('ไม่มีชื่อ "' + host + '" ในชีต ' + NAMES);
  if (list.rooms.indexOf(room) < 0) throw new Error('ไม่มีห้อง "' + room + '" ในชีต ' + NAMES);
  if (job && ['Full-Time', 'Freelance'].indexOf(job) < 0) throw new Error('ประเภทงานไม่ถูกต้อง');
  const value = { host: known, room: room, job: job };
  NUMBERS.forEach(k => {
    const n = row[k];
    if (n == null || n === '') { value[k] = ''; return; }
    if (typeof n !== 'number' || !isFinite(n) || n < 0 || (k === 'hour' && n > 24) || (RATES.indexOf(k) >= 0 && n > 5)) throw new Error('ค่าของ ' + COLS[k] + ' ไม่ถูกต้อง');
    value[k] = n;
  });
  if (value.hour === '' || value.revenue === '') throw new Error('ต้องมีชั่วโมงและรายได้');
  value.date = Utilities.parseDate(date + ' 00:00', zone, 'yyyy-MM-dd HH:mm');
  value.source = 'เว็บ ' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss') + ' ' + Utilities.getUuid().slice(0, 6);

  const at = columns_(sheet), height = Math.max(sheet.getLastRow(), 2), data = sheet.getRange(1, 1, height, sheet.getLastColumn()).getValues();
  let last = at.first - 2;
  for (let i = at.first - 1; i < data.length; i++) {
    const r = data[i];
    if (Object.keys(at).some(k => at[k] >= 0 && r[at[k]] !== '')) last = i;
    if (!force && r[at.date] instanceof Date && Utilities.formatDate(r[at.date], zone, 'yyyy-MM-dd') === date && norm_(r[at.host]).toLowerCase() === known.toLowerCase() && norm_(r[at.room]) === room && +r[at.revenue] === value.revenue)
      return { ok: false, duplicate: true, error: 'มีไลฟ์นี้อยู่แล้วในแถว ' + (i + 1) };
  }
  const line = last + 2;
  if (line > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 50);
  Object.keys(at).forEach(k => { if (at[k] >= 0 && value[k] !== '') sheet.getRange(line, at[k] + 1).setValue(value[k]); });
  return { ok: true, sheet: sheet.getName(), line: line, source: value.source };
}

// ลบได้เฉพาะแถวที่หน้าเว็บเพิ่งบันทึก ตรวจจากรหัสในคอลัมน์ "ที่มา"
function undo_(ss, u) {
  const sheet = ss.getSheetByName(String(u.sheet)), at = sheet && columns_(sheet);
  if (!sheet || at.source < 0 || !u.source) throw new Error('ไม่พบแถวที่จะเลิกทำ');
  const marks = sheet.getRange(1, at.source + 1, sheet.getLastRow(), 1).getValues(), i = marks.findIndex(r => r[0] === u.source);
  if (i < at.first - 1) throw new Error('ไม่พบแถวที่จะเลิกทำ');
  Object.keys(at).forEach(k => { if (at[k] >= 0) sheet.getRange(i + 1, at[k] + 1).clearContent(); });
  return { ok: true };
}
