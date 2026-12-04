/**
 * ระบบยืนยันการสั่งเสื้อ + แจ้งโอนค่าเสื้อ (หลังบ้านของเว็บยืนยันการสั่งเสื้อ)
 *
 * ภาพรวม
 *   - รายชื่อและรายการเสื้อดึงจาก Google Sheet ใบสั่งเสื้อ (ใส่ลิงก์ในแท็บ "ตั้งค่า" ช่อง B4)
 *     ชีตนี้มีสำเนาในแท็บ "รายการสั่งเสื้อ" พร้อมยอดเงินและสถานะการโอน อัปเดตเองเมื่อมีคนเปิดเว็บ
 *   - นักเรียนแจ้งโอนพร้อมสลิปจากเว็บ → แถวใหม่ในแท็บ "แจ้งโอน" รูปสลิปเก็บในโฟลเดอร์ Drive ของครู
 *   - ครูดูสลิป แล้วเปลี่ยนช่อง "สถานะ" เป็น ยืนยันแล้ว หรือ ไม่ถูกต้อง (ใส่เหตุผลในช่องหมายเหตุ)
 *     นักเรียนเห็นสถานะบนเว็บทันที
 *
 * ติดตั้ง (ดูละเอียดใน README.md)
 *   1) วางโค้ดนี้ใน Apps Script แล้วกดบันทึก
 *   2) เลือกฟังก์ชัน setup แล้วกด Run (ครั้งแรก Google จะขอสิทธิ์ Sheets และ Drive)
 *   3) ใส่ลิงก์ชีตใบสั่งเสื้อในแท็บ "ตั้งค่า" ช่อง B4 ตรวจราคาและช่องทางโอน แล้ว Run syncOrders
 *   4) Deploy > New deployment > Web app: Execute as Me, Who has access: Anyone
 *      แล้วนำลิงก์ /exec ไปใส่ใน config.js ของเว็บ
 * แก้โค้ดภายหลัง: Deploy > Manage deployments > ✏️ > Version: New version > Deploy (ลิงก์เดิมใช้ต่อได้)
 */

const TAB_ORDERS = 'รายการสั่งเสื้อ';
const TAB_PAY = 'แจ้งโอน';
const TAB_SETTINGS = 'ตั้งค่า';
const DEFAULT_PRICE = 380;
const SLIP_FOLDER_NAME = 'สลิปค่าเสื้อฟุตซอล';

const ST_WAIT = 'รอตรวจ';
const ST_OK = 'ยืนยันแล้ว';
const ST_BAD = 'ไม่ถูกต้อง';

// แท็บตั้งค่า: คอลัมน์ A ชื่อ, B ค่า, C คำอธิบาย
const SETTINGS = [
  ['เปิดรับแจ้งโอน', 'ติ๊กออก = ปิดรับ นักเรียนส่งสลิปไม่ได้ (ยังดูสถานะได้)'],
  ['ราคาต่อตัว (บาท)', 'ยอดที่ต้องโอน = จำนวนตัว × ราคานี้'],
  ['ช่องทางโอน (แสดงบนเว็บ)', 'เช่น ธนาคาร เลขบัญชี ชื่อบัญชี หรือพร้อมเพย์ (ขึ้นบรรทัดใหม่ในช่องด้วย Ctrl+Enter)'],
  ['ลิงก์ชีตใบสั่งเสื้อ', 'วางลิงก์ Google Sheet ใบสั่งเสื้อ (ลิงก์ที่มี gid= จะใช้แท็บนั้น) แก้รายการเสื้อที่ไฟล์นั้น'],
  ['โฟลเดอร์เก็บสลิป', 'สร้างให้อัตโนมัติ เปิดดูรูปสลิปทั้งหมดได้ที่ลิงก์นี้'],
];

// แท็บแจ้งโอน
const PAY_HEADERS = ['เวลาแจ้ง', 'ชื่อ-นามสกุล', 'ชั้นเรียน', 'จำนวน (ตัว)', 'ยอดที่ต้องโอน', 'ยอดที่โอน',
  'วันเวลาที่โอน', 'สลิป', 'สถานะ', 'หมายเหตุจากครู', 'ข้อความจากผู้สั่ง', 'รหัสผู้สั่ง'];
const PC = { paid: 6, slip: 8, status: 9, note: 10, key: 12 }; // เลขคอลัมน์ (A = 1)

// แท็บรายการสั่งเสื้อ (สำเนา): A–J จากใบสั่ง + K ยอดเงิน, L สถานะการโอน, M รหัสผู้สั่ง
const ORDER_FIELDS = ['no', 'name', 'room', 'nick', 'screen', 'number', 'shirt', 'pants', 'qty', 'note'];
const ORDER_HEADERS = ['ลำดับ', 'ชื่อ–นามสกุล', 'ชั้นเรียน', 'ชื่อเล่น', 'ชื่อสกรีนหลังเสื้อ', 'เบอร์เสื้อ',
  'ไซซ์เสื้อ', 'ไซซ์กางเกง', 'จำนวน (ตัว)', 'หมายเหตุ', 'ยอดเงิน (บาท)', 'สถานะการโอน', 'รหัสผู้สั่ง'];

// จับคอลัมน์ในใบสั่งจากชื่อหัวตาราง (ลำดับคอลัมน์ในใบสั่งเปลี่ยนได้)
const HEAD_RULES = {
  no: function (h) { return /ลำดับ/.test(h); },
  name: function (h) { return /นามสกุล/.test(h); },
  room: function (h) { return /ชั้น/.test(h); },
  nick: function (h) { return /ชื่อเล่น/.test(h); },
  screen: function (h) { return /สกรีน/.test(h); },
  number: function (h) { return /เบอร์/.test(h) && !/โทร/.test(h); },
  shirt: function (h) { return /ไซซ์|ไซส์|size/i.test(h) && !/กางเกง/.test(h); },
  pants: function (h) { return /กางเกง/.test(h); },
  qty: function (h) { return /จำนวน/.test(h); },
  note: function (h) { return /หมายเหตุ/.test(h); },
};

// ===================== ฟังก์ชันที่ครูกด Run ได้ =====================

/** ครั้งแรก: สร้างแท็บ โฟลเดอร์สลิป และดึงรายการจากใบสั่ง (ถ้าใส่ลิงก์แล้ว) */
function setup() {
  const sh = ensureSheets_();
  const folder = slipFolder_();
  sh.settings.getRange('B5').setValue(folder.getUrl());
  const st = readSettings_(sh.settings);
  let msg = 'พร้อมใช้งาน\nราคาต่อตัว: ' + st.price + ' บาท\nโฟลเดอร์สลิป: ' + folder.getUrl();
  if (st.sourceId) msg += '\n' + syncNow_(sh, st);
  else msg += '\nยังไม่ได้ใส่ลิงก์ชีตใบสั่งเสื้อ (แท็บ ตั้งค่า ช่อง B4) ใส่แล้ว Run syncOrders';
  Logger.log(msg);
}

/** ดึงรายการจากใบสั่งมาที่แท็บ "รายการสั่งเสื้อ" ทันที (ปกติเว็บดึงให้เองทุกครั้งที่มีคนเปิด) */
function syncOrders() {
  const sh = ensureSheets_();
  Logger.log(syncNow_(sh, readSettings_(sh.settings)));
}

function syncNow_(sh, st) {
  const rows = readSource_(st);
  if (!rows.length) throw new Error('ไม่พบรายการในชีตใบสั่งเสื้อ');
  syncCopy_(sh.orders, rows, true);
  CacheService.getScriptCache().removeAll([cacheKey_(st), RESP_KEY]);
  return 'ดึงรายการสั่งได้ ' + rows.length + ' แถว (' + groupPeople_(rows, st.price).length + ' คน)';
}

// ===================== เว็บเรียก =====================

// คำตอบของ GET เก็บไว้ชั่วคราว → คนเปิดเว็บพร้อมกันหลายคนไม่ต้องอ่านชีตใหม่ทุกครั้ง (เร็วขึ้น)
// มีคนแจ้งโอนสำเร็จ หรือกด syncOrders → ล้างทันที / ครูเปลี่ยนสถานะในชีต → เห็นบนเว็บภายใน RESP_TTL วินาที
const RESP_KEY = 'resp1';
const RESP_TTL = 30;

/** GET → รายชื่อ รายการเสื้อ ยอดเงิน และสถานะการโอนของแต่ละคน */
function doGet(e) {
  try {
    const cache = CacheService.getScriptCache();
    const hit = cache.get(RESP_KEY);
    if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
    const ctx = load_(true);
    const body = JSON.stringify({
      ok: true, open: ctx.st.open, price: ctx.st.price, payInfo: ctx.st.payInfo, stale: ctx.stale,
      people: ctx.people.map(function (p) {
        return {
          id: p.id, name: p.name, room: p.room, qty: p.qty, amount: p.amount, items: p.items,
          status: p.status, paid: p.paid, remaining: p.remaining, note: p.note, lastAt: p.lastAt,
        };
      }),
    });
    // ข้อมูลสำรอง (อ่านใบสั่งไม่ได้) ไม่เก็บ จะได้ลองอ่านใบสั่งใหม่ทุกครั้ง
    if (!ctx.stale) { try { cache.put(RESP_KEY, body, RESP_TTL); } catch (err) { /* ใหญ่เกิน cache */ } }
    return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return json_({ ok: false, error: errMsg_(err) });
  }
}

// บันทึกผลการแจ้งโอนแต่ละครั้งไว้ดูในหน้า "การดำเนินการ" (Executions) ของ Apps Script (ไม่บันทึกรูปสลิป)
function payFail_(code, id) {
  console.log('แจ้งโอนไม่สำเร็จ: ' + code + (id ? ' | ' + id : ''));
  return json_({ ok: false, error: code });
}

/** POST (JSON แบบ text/plain) → แจ้งโอนพร้อมสลิป */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (err) {
    return payFail_('busy', '');
  }
  let id = '';
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    id = String(d.id || '');
    const ctx = load_(false);
    if (!ctx.st.open) return payFail_('closed', id);

    const p = ctx.people.filter(function (x) { return x.id === id; })[0];
    if (!p) return payFail_('not_found', id);
    if (p.status === 'ok') return payFail_('already_ok', id);

    const amount = Math.round(Number(d.amount) * 100) / 100;
    if (!(amount > 0 && amount <= 100000)) return payFail_('bad_amount', id);
    const paidAt = paidAtText_(d.paidAt);
    if (!paidAt) return payFail_('bad_time', id);

    const type = String(d.slipType || '');
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' }[type];
    if (!d.slip || !ext) return payFail_('no_slip', id);
    let bytes;
    try { bytes = Utilities.base64Decode(String(d.slip)); } catch (err) { return payFail_('no_slip', id); }
    if (bytes.length < 500) return payFail_('no_slip', id);
    if (bytes.length > 8 * 1024 * 1024) return payFail_('slip_too_big', id);

    const tz = Session.getScriptTimeZone();
    const fname = (Utilities.formatDate(new Date(), tz, 'yyyyMMdd-HHmmss') + '_' + p.room + '_' + p.name)
      .replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '-').slice(0, 120) + '.' + ext;
    const file = slipFolder_().createFile(Utilities.newBlob(bytes, type, fname));

    const pay = ctx.sh.pay;
    pay.appendRow([new Date(), clean_(p.name, 80), clean_(p.room, 30), p.qty, p.amount, amount, paidAt,
      file.getUrl(), ST_WAIT, '', clean_(d.message, 300), clean_(p.id, 120)]);
    pay.getRange(pay.getLastRow(), 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    SpreadsheetApp.flush();
    CacheService.getScriptCache().remove(RESP_KEY);
    console.log('แจ้งโอนสำเร็จ: ' + id + ' | ' + amount + ' บาท | แถว ' + pay.getLastRow());
    return json_({ ok: true });
  } catch (err) {
    return payFail_(errMsg_(err), id);
  } finally {
    lock.releaseLock();
  }
}

// ===================== ข้อมูล =====================

function load_(allowSync) {
  const sh = ensureSheets_();
  const st = readSettings_(sh.settings);
  let rows;
  let stale = false;
  try {
    rows = sourceRows_(st, sh, allowSync);
  } catch (err) {
    // อ่านใบสั่งไม่ได้ → ใช้สำเนาล่าสุดในแท็บรายการสั่งเสื้อแทน (ไม่ลบสำเนาเด็ดขาด)
    if (sh.orders.getLastRow() < 2) throw err;
    rows = parseOrders_(sh.orders.getDataRange().getDisplayValues());
    if (!rows.length) throw err;
    stale = true;
    Logger.log('ใช้สำเนาแทน: ' + errMsg_(err));
  }
  const people = groupPeople_(rows, st.price);
  const pays = payIndex_(sh.pay);
  people.forEach(function (p) { applyStatus_(p, pays[p.id]); });
  return { sh: sh, st: st, people: people, stale: stale };
}

function cacheKey_(st) { return 'src1:' + st.sourceId + ':' + st.sourceGid; }

function sourceRows_(st, sh, allowSync) {
  if (!st.sourceId) throw new Error('no_source');
  const cache = CacheService.getScriptCache();
  const key = cacheKey_(st);
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const rows = readSource_(st);
  if (!rows.length) throw new Error('ไม่พบรายการในชีตใบสั่งเสื้อ');
  try { cache.put(key, JSON.stringify(rows), 60); } catch (err) { /* ใหญ่เกิน cache ก็อ่านใหม่ทุกครั้ง */ }
  if (allowSync) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(0)) {
      try { syncCopy_(sh.orders, rows, false); } catch (err) { Logger.log('sync: ' + errMsg_(err)); } finally { lock.releaseLock(); }
    }
  }
  return rows;
}

function readSource_(st) {
  if (!st.sourceId) throw new Error('no_source');
  const ss = SpreadsheetApp.openById(st.sourceId);
  let sheet = null;
  if (st.sourceGid) {
    sheet = ss.getSheets().filter(function (s) { return String(s.getSheetId()) === st.sourceGid; })[0] || null;
  }
  if (!sheet) sheet = ss.getSheetByName(TAB_ORDERS) || ss.getSheets()[0];
  return parseOrders_(sheet.getDataRange().getDisplayValues());
}

/** แปลงตารางใบสั่งเป็นรายการแถวละ 1 รายการ
 *  แถวหัวตาราง = แถวแรกที่มีช่อง "นามสกุล" และตรงชื่อหัวตารางอื่นอีกอย่างน้อย 2 ช่อง
 *  (กันไปเจอข้อความอธิบายอย่าง "กรอกชื่อ–นามสกุล 1 คนต่อแถว") */
function parseOrders_(values) {
  let hr = -1;
  for (let i = 0; i < Math.min(values.length, 15) && hr < 0; i++) {
    const cells = values[i].map(function (c) { return String(c).trim(); });
    const hits = ORDER_FIELDS.filter(function (f) { return cells.some(function (h) { return h && HEAD_RULES[f](h); }); });
    if (hits.indexOf('name') >= 0 && hits.length >= 3) hr = i;
  }
  if (hr < 0) throw new Error('ไม่พบหัวตาราง "ชื่อ–นามสกุล" ในชีตใบสั่งเสื้อ');
  const head = values[hr].map(function (c) { return String(c).trim(); });
  const col = {};
  ORDER_FIELDS.forEach(function (f) {
    col[f] = head.findIndex(function (h) { return h && HEAD_RULES[f](h); });
  });
  const rows = [];
  for (let i = hr + 1; i < values.length; i++) {
    const r = values[i];
    const get = function (f) { return col[f] >= 0 ? String(r[col[f]] == null ? '' : r[col[f]]).replace(/\s+/g, ' ').trim() : ''; };
    const name = get('name');
    if (!name) continue;
    const q = parseInt(get('qty'), 10);
    const o = {
      no: get('no'), name: name, room: get('room'), nick: get('nick'), screen: get('screen'), number: get('number'),
      shirt: get('shirt'), pants: get('pants'), qty: q > 0 ? q : 1, note: get('note'),
    };
    o.key = normRoom_(o.room) + '#' + normName_(name);
    rows.push(o);
  }
  return rows;
}

/** รวมแถวของคนเดียวกัน (ชื่อ + ชั้นเรียน) เป็น 1 คน */
function groupPeople_(rows, price) {
  const map = {};
  const list = [];
  rows.forEach(function (r) {
    let p = map[r.key];
    if (!p) {
      p = map[r.key] = { id: r.key, name: r.name, room: r.room, qty: 0, items: [] };
      list.push(p);
    }
    p.qty += r.qty;
    p.items.push({ no: r.no, nick: r.nick, screen: r.screen, number: r.number, shirt: r.shirt, pants: r.pants, qty: r.qty, note: r.note });
  });
  list.forEach(function (p) { p.amount = p.qty * price; });
  return list;
}

/** สรุปการแจ้งโอนรายคน จากแท็บแจ้งโอน */
function payIndex_(pay) {
  const out = {};
  const last = pay.getLastRow();
  if (last < 2) return out;
  pay.getRange(2, 1, last - 1, PAY_HEADERS.length).getValues().forEach(function (r) {
    const key = String(r[PC.key - 1] || '');
    if (!key) return;
    const s = String(r[PC.status - 1] || '').trim();
    const o = out[key] || (out[key] = { paid: 0, ok: 0, wait: 0, bad: 0, note: '', lastAt: null });
    if (s === ST_OK) { o.ok++; o.paid += Number(r[PC.paid - 1]) || 0; }
    else if (s === ST_BAD) { o.bad++; o.note = String(r[PC.note - 1] || ''); }
    else o.wait++; // รอตรวจ หรือช่องว่าง
    const t = r[0] instanceof Date ? r[0] : null;
    if (t && (!o.lastAt || t > o.lastAt)) o.lastAt = t;
  });
  return out;
}

// สถานะ: ok จ่ายครบ | wait รอครูตรวจ | partial จ่ายแล้วบางส่วน | bad สลิปไม่ถูกต้อง | none ยังไม่แจ้งโอน
function applyStatus_(p, o) {
  o = o || { paid: 0, ok: 0, wait: 0, bad: 0, note: '', lastAt: null };
  p.paid = o.paid;
  p.remaining = Math.max(0, p.amount - o.paid);
  if (o.ok && (p.amount <= 0 || o.paid >= p.amount)) p.status = 'ok';
  else if (o.wait) p.status = 'wait';
  else if (o.paid > 0) p.status = 'partial';
  else if (o.bad) p.status = 'bad';
  else p.status = 'none';
  p.note = p.status === 'bad' ? o.note : '';
  p.lastAt = o.lastAt ? o.lastAt.toISOString() : '';
}

/** เขียนสำเนาใบสั่งลงแท็บรายการสั่งเสื้อ (เฉพาะตอนข้อมูลเปลี่ยน) */
function syncCopy_(sheet, rows, force) {
  if (!rows.length) return false; // ห้ามล้างสำเนาเพราะอ่านได้ 0 แถว
  const hash = Utilities.base64Encode(Utilities.computeDigest(
    Utilities.DigestAlgorithm.MD5, JSON.stringify(rows), Utilities.Charset.UTF_8));
  const props = PropertiesService.getScriptProperties();
  if (!force && props.getProperty('SRC_HASH') === hash && sheet.getLastRow() > 1) return false;
  const n = rows.length;
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, ORDER_HEADERS.length).clearContent();
  sheet.getRange(2, 1, n, ORDER_FIELDS.length).setValues(rows.map(function (r) {
    return ORDER_FIELDS.map(function (f) { return r[f]; });
  }));
  const f = [];
  for (let i = 0; i < n; i++) f.push([amountFormula_(i + 2), statusFormula_(i + 2)]);
  sheet.getRange(2, 11, n, 2).setFormulas(f);
  sheet.getRange(2, 13, n, 1).setValues(rows.map(function (r) { return [r.key]; }));
  props.setProperty('SRC_HASH', hash);
  return true;
}

function amountFormula_(r) {
  return '=IF(I' + r + '="","",I' + r + "*'" + TAB_SETTINGS + "'!$B$2)";
}

// ตรรกะเดียวกับ applyStatus_ (คิดรวมทุกแถวของคนเดียวกันจากรหัสผู้สั่งคอลัมน์ M)
function statusFormula_(r) {
  const P = "'" + TAB_PAY + "'!";
  const key = 'M' + r;
  const paidOk = 'SUMIFS(' + P + 'F:F,' + P + 'L:L,' + key + ',' + P + 'I:I,"' + ST_OK + '")';
  const due = 'SUMIFS(K:K,M:M,' + key + ')';
  return '=IF(' + key + '="","",' +
    'IF(AND(' + due + '>0,' + paidOk + '>=' + due + '),"✅ จ่ายครบ",' +
    'IF(COUNTIFS(' + P + 'L:L,' + key + ',' + P + 'I:I,"' + ST_WAIT + '")>0,"⏳ รอครูตรวจ",' +
    'IF(' + paidOk + '>0,"จ่ายแล้วบางส่วน",' +
    'IF(COUNTIF(' + P + 'L:L,' + key + ')>0,"❌ สลิปไม่ถูกต้อง","ยังไม่แจ้งโอน")))))';
}

// ===================== ชีต =====================

// ปกติสคริปต์ที่สร้างจากเมนู ส่วนขยาย > Apps Script ในชีตจะรู้จักชีตเอง
// ถ้าสร้างแยก ให้ไปที่ ตั้งค่าโปรเจกต์ (⚙️) > Script properties เพิ่ม SHEET_ID = รหัสชีต (ส่วนใน URL หลัง /d/)
function getSs_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('ไม่พบชีต: ใส่ SHEET_ID ใน Script properties');
  return SpreadsheetApp.openById(id);
}

function ensureSheets_() {
  const ss = getSs_();

  let settings = ss.getSheetByName(TAB_SETTINGS);
  if (!settings) settings = ss.insertSheet(TAB_SETTINGS);
  if (settings.getRange('A2').getValue() !== SETTINGS[1][0]) buildSettings_(settings);

  let orders = ss.getSheetByName(TAB_ORDERS);
  if (!orders) {
    orders = ss.insertSheet(TAB_ORDERS, 0);
    orders.getRange('A:H').setNumberFormat('@'); // ข้อความ กัน "4/2" หรือเบอร์ "07" เพี้ยน
    orders.getRange('J:J').setNumberFormat('@');
    orders.getRange('M:M').setNumberFormat('@');
    orders.getRange(1, 1, 1, ORDER_HEADERS.length).setValues([ORDER_HEADERS]).setFontWeight('bold').setBackground('#e3f6ec');
    orders.getRange('A1').setNote('แท็บนี้คัดลอกอัตโนมัติจากชีตใบสั่งเสื้อ (ลิงก์ในแท็บ ตั้งค่า) แก้รายการเสื้อที่ชีตใบสั่ง ไม่ใช่ที่นี่');
    orders.setFrozenRows(1);
    orders.setColumnWidth(2, 190);
    orders.setColumnWidth(12, 150);
    statusColors_(orders, 'L2:L', [['จ่ายครบ', '#d9f2e3'], ['รอครูตรวจ', '#fff4cc'], ['บางส่วน', '#ffe3c2'], ['ไม่ถูกต้อง', '#fde2e1']], true);
  }

  let pay = ss.getSheetByName(TAB_PAY);
  if (!pay) {
    pay = ss.insertSheet(TAB_PAY, 1);
    pay.getRange('B:C').setNumberFormat('@');
    pay.getRange('G:H').setNumberFormat('@');
    pay.getRange('J:L').setNumberFormat('@');
    pay.getRange(1, 1, 1, PAY_HEADERS.length).setValues([PAY_HEADERS]).setFontWeight('bold').setBackground('#e3f6ec');
    pay.getRange('I2:I').setDataValidation(SpreadsheetApp.newDataValidation()
      .requireValueInList([ST_WAIT, ST_OK, ST_BAD], true).setAllowInvalid(false).build());
    pay.getRange('I1').setNote('ครูเปลี่ยนเป็น "ยืนยันแล้ว" เมื่อตรวจสลิปถูกต้อง หรือ "ไม่ถูกต้อง" แล้วเขียนเหตุผลในช่องหมายเหตุ นักเรียนจะเห็นบนเว็บ');
    pay.setFrozenRows(1);
    pay.setColumnWidth(2, 190);
    pay.setColumnWidth(8, 220);
    statusColors_(pay, 'I2:I', [[ST_OK, '#d9f2e3'], [ST_WAIT, '#fff4cc'], [ST_BAD, '#fde2e1']], false);
  }

  return { ss: ss, settings: settings, orders: orders, pay: pay };
}

function buildSettings_(sheet) {
  const wasOpen = sheet.getRange('B1').getValue() !== false;
  sheet.getRange('A1:C10').clearContent().clearDataValidations();
  const n = SETTINGS.length;
  sheet.getRange(1, 1, n, 1).setValues(SETTINGS.map(function (s) { return [s[0]]; })).setFontWeight('bold');
  sheet.getRange(1, 3, n, 1).setValues(SETTINGS.map(function (s) { return [s[1]]; })).setFontColor('#666666');
  sheet.getRange('B1').insertCheckboxes().setValue(wasOpen);
  sheet.getRange('B2').setNumberFormat('#,##0').setValue(DEFAULT_PRICE);
  sheet.getRange('B3:B5').setNumberFormat('@');
  sheet.getRange('B3').setWrap(true);
  sheet.setColumnWidth(1, 210);
  sheet.setColumnWidth(2, 320);
  sheet.setColumnWidth(3, 460);
}

function statusColors_(sheet, a1, pairs, contains) {
  const range = sheet.getRange(a1);
  const rules = sheet.getConditionalFormatRules();
  pairs.forEach(function (p) {
    const b = SpreadsheetApp.newConditionalFormatRule().setBackground(p[1]).setRanges([range]);
    rules.push((contains ? b.whenTextContains(p[0]) : b.whenTextEqualTo(p[0])).build());
  });
  sheet.setConditionalFormatRules(rules);
}

function readSettings_(sheet) {
  const v = sheet.getRange('B1:B4').getValues();
  const src = String(v[3][0] || '').trim();
  const m = src.match(/\/d\/([a-zA-Z0-9_-]{20,})/);
  const g = src.match(/[#&?]gid=(\d+)/);
  return {
    open: v[0][0] === true,
    price: Number(v[1][0]) || 0,
    payInfo: String(v[2][0] || '').trim(),
    sourceId: m ? m[1] : (/^[a-zA-Z0-9_-]{20,}$/.test(src) ? src : ''),
    sourceGid: g ? g[1] : '',
  };
}

function slipFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SLIP_FOLDER_ID');
  if (id) {
    try {
      const f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (err) { /* ถูกลบไปแล้ว สร้างใหม่ */ }
  }
  const folder = DriveApp.createFolder(SLIP_FOLDER_NAME); // ไม่แชร์ เห็นเฉพาะครู
  props.setProperty('SLIP_FOLDER_ID', folder.getId());
  return folder;
}

// ===================== เครื่องมือ =====================

function clean_(v, max) {
  return String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[=+\-@]+/, '') // กันสูตรแปลก ๆ ถูกใส่ลงชีต
    .slice(0, max);
}

/** "2026-12-03T14:30" → "03/12/2026 14:30" */
function paidAtText_(v) {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return '';
  const y = +m[1];
  if (y < 2020 || y > 2100 || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || +m[4] > 23 || +m[5] > 59) return '';
  return m[3] + '/' + m[2] + '/' + m[1] + ' ' + m[4] + ':' + m[5];
}

// ห้อง: ไม่สนตัวเล็กใหญ่ ช่องว่าง จุด และ "ม." นำหน้า เช่น "PCP 3" = "pcp3"
function normRoom_(room) {
  return String(room || '').toLowerCase().replace(/\s+/g, '').replace(/^ม\.?/, '').replace(/\./g, '');
}

// ชื่อ: ตัดคำนำหน้าและช่องว่างออก ให้ "นายสมชาย  ใจดี" กับ "สมชาย ใจดี" นับเป็นคนเดียวกัน
function normName_(name) {
  return String(name || '').toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|น\.ส\.|นาย|นาง)/, '');
}

function errMsg_(err) { return String((err && err.message) || err); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
