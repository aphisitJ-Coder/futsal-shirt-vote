/**
 * ระบบรับโหวตเสื้อทีม (หลังบ้านของเว็บ shirt-vote)
 *
 * วิธีใช้ (ดูละเอียดใน README.md):
 *   1) เปิด Google Sheet > ส่วนขยาย (Extensions) > Apps Script
 *   2) ลบโค้ดเดิม วางโค้ดนี้ทั้งหมด แล้วกดบันทึก
 *   3) เลือกฟังก์ชัน setup แล้วกด "เรียกใช้" (Run) หนึ่งครั้ง และกดอนุญาตสิทธิ์
 *   4) การทำให้ใช้งานได้ (Deploy) > การทำให้ใช้งานได้รายการใหม่ > ประเภท: เว็บแอป
 *      - เรียกใช้ในฐานะ: ฉัน (Me)
 *      - ผู้ที่มีสิทธิ์เข้าถึง: ทุกคน (Anyone)
 *   5) คัดลอก URL ที่ลงท้ายด้วย /exec ไปใส่ใน config.js ของเว็บ (API_URL)
 *
 * ถ้าแก้โค้ดนี้ภายหลัง ต้องไปที่ Deploy > จัดการการทำให้ใช้งานได้ > แก้ไข (รูปดินสอ)
 * > เวอร์ชัน: เวอร์ชันใหม่ > Deploy ไม่อย่างนั้นเว็บจะยังใช้โค้ดเก่า
 */

const SHEET_VOTES = 'ผลโหวต';
const SHEET_SETTINGS = 'ตั้งค่า';
const SHEET_SUMMARY = 'สรุป';
// คอลัมน์: A เวลา | B ชื่อ | C ชั้นเรียน | D แบบที่ | E รหัสแบบ | F สีที่ | G ชื่อสี | H รหัสผู้โหวต | I แก้คำตอบ
const HEADERS = ['เวลา', 'ชื่อ-นามสกุล', 'ชั้นเรียน', 'แบบที่', 'รหัสแบบ', 'สีที่', 'ชื่อสี', 'รหัสผู้โหวต', 'แก้คำตอบ (ครั้ง)'];
const NCOL = HEADERS.length;
const COL_KEY = 8;   // H
const COL_EDITS = 9; // I

/** เมนูในชีต */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('ระบบโหวตเสื้อ')
    .addItem('ตั้งค่าเริ่มต้น / ดูรหัสดูผล', 'setup')
    .addToUi();
}

/** เรียกครั้งแรกครั้งเดียว: สร้างแท็บที่ต้องใช้ */
function setup() {
  const sh = ensureSheets_();
  const st = readSettings_(sh.settings);
  const msg = 'พร้อมใช้งาน\nรหัสดูผลโหวต (สำหรับหน้า results.html): ' + st.key +
    '\nสถานะ: ' + (st.open ? 'เปิดรับโหวต' : 'ปิดรับโหวต');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { /* รันจากหน้า Apps Script จะไม่มีหน้าต่าง ดูใน Log แทน */ }
}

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

  let votes = ss.getSheetByName(SHEET_VOTES);
  if (!votes) {
    votes = ss.insertSheet(SHEET_VOTES);
    // ตั้งเป็นข้อความ กัน "4/2" กลายเป็นวันที่
    votes.getRange('B:C').setNumberFormat('@');
    votes.getRange('E:E').setNumberFormat('@');
    votes.getRange('G:H').setNumberFormat('@');
    votes.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm:ss');
    votes.getRange(1, 1, 1, NCOL).setValues([HEADERS]).setFontWeight('bold').setBackground('#e3f6ec');
    votes.setFrozenRows(1);
    votes.setColumnWidth(2, 200);
  }

  let settings = ss.getSheetByName(SHEET_SETTINGS);
  if (!settings) {
    settings = ss.insertSheet(SHEET_SETTINGS);
    settings.getRange('A1:A3').setValues([
      ['เปิดรับโหวต'],
      ['รหัสดูผลโหวต (ครู)'],
      ['ให้ทุกคนดูผลได้โดยไม่ต้องใช้รหัส'],
    ]).setFontWeight('bold');
    settings.getRange('B1').insertCheckboxes().setValue(true);
    settings.getRange('B2').setNumberFormat('@').setValue(String(Math.floor(100000 + Math.random() * 900000)));
    settings.getRange('B3').insertCheckboxes().setValue(false);
    settings.getRange('C1:C3').setValues([
      ['ติ๊กออก = ปิดรับโหวต (นักเรียนส่งไม่ได้)'],
      ['ใช้กรอกในหน้า results.html เปลี่ยนเป็นเลขอื่นได้'],
      ['ติ๊ก = ใครเปิดหน้าผลโหวตก็เห็น แต่รายชื่อผู้โหวตยังต้องใช้รหัส'],
    ]).setFontColor('#666666');
    settings.setColumnWidth(1, 260);
    settings.setColumnWidth(3, 420);
  }

  let summary = ss.getSheetByName(SHEET_SUMMARY);
  if (!summary) {
    summary = ss.insertSheet(SHEET_SUMMARY);
    const src = "'" + SHEET_VOTES + "'!A1:I";
    summary.getRange('A1').setFormula(
      '=QUERY(' + src + ",\"select D, E, count(E) where E <> '' group by D, E order by count(E) desc " +
      "label D 'แบบที่', E 'รหัสแบบ', count(E) 'คะแนนรวม'\",1)");
    summary.getRange('E1').setFormula(
      '=QUERY(' + src + ",\"select D, E, F, G, count(E) where E <> '' group by D, E, F, G order by count(E) desc " +
      "label D 'แบบที่', E 'รหัสแบบ', F 'สีที่', G 'ชื่อสี', count(E) 'คะแนน'\",1)");
    summary.getRange('A1:I1').setFontWeight('bold');
  }

  return { votes: votes, settings: settings, summary: summary };
}

function readSettings_(sh) {
  const v = sh.getRange('B1:B3').getValues();
  return { open: v[0][0] === true, key: String(v[1][0]).trim(), public: v[2][0] === true };
}

function clean_(v, max) {
  return String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[=+\-@]+/, '') // กันสูตรแปลก ๆ ถูกใส่ลงชีต
    .slice(0, max);
}

// ห้อง: ไม่สนตัวเล็กใหญ่ ช่องว่าง จุด และ "ม." นำหน้า เช่น "PCP 3" = "pcp3", "ม. 4/2" = "4/2"
function normRoom_(room) {
  return String(room || '').toLowerCase().replace(/\s+/g, '').replace(/^ม\.?/, '').replace(/\./g, '');
}

// ชื่อ: ตัดคำนำหน้าและช่องว่างออก ให้ "นายสมชาย  ใจดี" กับ "สมชาย ใจดี" นับเป็นคนเดียวกัน
function normName_(name) {
  return String(name || '').toLowerCase()
    .replace(/\s+/g, '')
    .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|น\.ส\.|นาย|นาง)/, '');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** รับโหวตจากเว็บ (ส่งมาเป็น JSON แบบ text/plain) */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    return json_({ ok: false, error: 'ระบบไม่ว่าง ลองใหม่อีกครั้ง' });
  }
  try {
    const sh = ensureSheets_();
    const st = readSettings_(sh.settings);
    if (!st.open) return json_({ ok: false, error: 'closed' });

    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const name = clean_(d.name, 80);
    const room = clean_(d.room, 20);
    const designNo = parseInt(d.designNo, 10);
    const code = clean_(d.code, 20).replace(/[^A-Za-z0-9\-]/g, '');
    const colorNo = parseInt(d.colorNo, 10);
    const colorName = clean_(d.colorName, 40);
    if (name.length < 2 || !room || !(designNo >= 1 && designNo <= 500) || !code || !(colorNo >= 1 && colorNo <= 10)) {
      return json_({ ok: false, error: 'invalid' });
    }

    // คนเดิม (ชั้นเรียน + ชื่อ เดิม) ส่งซ้ำ = แก้แถวเดิม ไม่นับเพิ่ม
    const key = normRoom_(room) + '#' + normName_(name);
    const votes = sh.votes;
    const last = votes.getLastRow();
    let row = -1;
    if (last > 1) {
      const keys = votes.getRange(2, COL_KEY, last - 1, 1).getDisplayValues();
      for (let i = 0; i < keys.length; i++) {
        if (keys[i][0] === key) { row = i + 2; break; }
      }
    }
    if (row > 0) {
      const edits = Number(votes.getRange(row, COL_EDITS).getValue()) || 0;
      votes.getRange(row, 1, 1, NCOL).setValues([[new Date(), name, room, designNo, code, colorNo, colorName, key, edits + 1]]);
    } else {
      votes.appendRow([new Date(), name, room, designNo, code, colorNo, colorName, key, 0]);
    }
    return json_({ ok: true, updated: row > 0 });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  } finally {
    lock.releaseLock();
  }
}

/** ?action=status → เปิดรับโหวตอยู่ไหม,  ?action=results&key=... → ผลโหวต */
function doGet(e) {
  const p = (e && e.parameter) || {};
  const sh = ensureSheets_();
  const st = readSettings_(sh.settings);

  if (p.action !== 'results') return json_({ ok: true, open: st.open });

  const isAdmin = !!(p.key && st.key && String(p.key).trim() === st.key);
  if (!isAdmin && !st.public) return json_({ ok: false, error: p.key ? 'bad_key' : 'need_key' });

  const last = sh.votes.getLastRow();
  const rows = last > 1 ? sh.votes.getRange(2, 1, last - 1, NCOL).getValues() : [];
  const map = {};
  let total = 0;
  rows.forEach(function (r) {
    const code = String(r[4] || '');
    if (!code) return;
    total++;
    const m = map[code] || (map[code] = { code: code, designNo: Number(r[3]), votes: 0, colors: {} });
    m.votes++;
    const n = Number(r[5]);
    m.colors[n] = (m.colors[n] || 0) + 1;
  });
  const designs = Object.keys(map).map(function (k) {
    const m = map[k];
    return {
      code: m.code, designNo: m.designNo, votes: m.votes,
      colors: Object.keys(m.colors).map(function (n) { return { n: Number(n), votes: m.colors[n] }; })
        .sort(function (a, b) { return b.votes - a.votes || a.n - b.n; }),
    };
  }).sort(function (a, b) { return b.votes - a.votes || a.designNo - b.designNo; });

  const out = { ok: true, open: st.open, total: total, designs: designs, admin: isAdmin };
  if (isAdmin) {
    out.voters = rows.filter(function (r) { return r[4]; }).map(function (r) {
      return {
        time: r[0] instanceof Date ? r[0].toISOString() : String(r[0]),
        name: String(r[1]), room: String(r[2]),
        designNo: Number(r[3]), code: String(r[4]), colorNo: Number(r[5]), colorName: String(r[6]),
      };
    });
  }
  return json_(out);
}
