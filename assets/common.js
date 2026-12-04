// เชื่อมกับ Apps Script (หรือโหมดทดลองในเครื่อง)
(function () {
  const CFG = window.CONFIG || {};
  const API = (CFG.API_URL || '').trim();
  // โหมดทดลองใช้ได้เฉพาะตอนเปิดในเครื่องตัวเอง (หรือใส่ ?demo ต่อท้ายลิงก์ในเครื่อง)
  // ถ้าขึ้นเว็บจริงแล้วลืมใส่ API_URL จะไม่ยอมให้ส่ง (กันสลิปหาย)
  const LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
  const DEMO = LOCAL && (!API || new URLSearchParams(location.search).has('demo'));
  const NOT_CONFIGURED = !API && !LOCAL;
  const LS_DEMO = 'shirtPay.demo';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function baht(n) {
    return Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  }

  // ---------- โหมดทดลอง (ข้อมูลสมมติ ไม่ใช่รายชื่อจริง) ----------
  const DEMO_PRICE = 380;
  const DEMO_ROWS = [
    { name: 'สมชาย ตัวอย่าง', room: 'PCP3', nick: 'ชาย', screen: 'SOMCHAI T.', number: '10', shirt: 'L', pants: 'L', qty: 1 },
    { name: 'สมหญิง ทดลอง', room: 'LMB2', nick: 'หญิง', screen: 'SOMYING', number: '7', shirt: 'M', pants: 'M', qty: 1 },
    { name: 'มานะ ใจดี', room: 'Deck4', nick: 'มานะ', screen: 'MANA J.', number: '11', shirt: 'L', pants: 'L', qty: 1, note: 'ตัวที่ 2 อยู่แถวล่าง' },
    { name: 'ปิติ รักเรียน', room: 'Engine 2', nick: 'ปิติ', screen: 'PITI R.', number: '22', shirt: 'XL', pants: 'XL', qty: 2 },
    { name: 'มานะ ใจดี', room: 'Deck4', nick: 'มานะ', screen: 'MANA J.', number: '11', shirt: 'XL', pants: 'XL', qty: 1 },
    { name: 'ชูใจ ใฝ่ดี', room: 'CS1', nick: 'ใจ', screen: 'CHUJAI', number: '15', shirt: 'S', pants: 'M', qty: 1 },
    { name: 'วีระ กล้าหาญ', room: 'Deck4', nick: 'วี', screen: 'WEERA', number: '3', shirt: 'M', pants: 'M', qty: 1 },
    { name: 'ดวงใจ แสนดี', room: 'LMB2', nick: 'ดวง', screen: 'DUANG', number: '8', shirt: 'S', pants: 'S', qty: 1 },
    { name: 'อนันต์ มั่นคง', room: 'Engine 2', nick: 'นันต์', screen: 'ANAN M.', number: '5', shirt: 'XL', pants: 'XL', qty: 1 },
    { name: 'กมล ใจเย็น', room: 'PCP3', nick: 'มล', screen: 'KAMOL', number: '9', shirt: 'L', pants: 'L', qty: 1 },
    { name: 'สุดา รักษ์ดี', room: 'CS1', nick: 'ดา', screen: 'SUDA', number: '12', shirt: 'M', pants: 'L', qty: 1 },
    { name: 'ประเสริฐ ทองดี', room: 'Deck4', nick: 'เสริฐ', screen: 'PRASERT', number: '14', shirt: 'L', pants: 'L', qty: 1 },
    { name: 'นภา ฟ้าใส', room: 'PCP3', nick: 'ฟ้า', screen: 'NAPA', number: '21', shirt: 'S', pants: 'M', qty: 1 },
  ];
  const demoKey = r => r.room.toLowerCase().replace(/\s+/g, '') + '#' + r.name.replace(/\s+/g, '');
  const DEMO_SEED = [
    { key: 'engine2#ปิติรักเรียน', status: 'ยืนยันแล้ว', paid: 760, time: '2026-12-01T09:00:00Z' },
    { key: 'lmb2#สมหญิงทดลอง', status: 'ไม่ถูกต้อง', paid: 300, note: 'ยอดไม่ตรง ต้องโอน 380 บาท', time: '2026-12-01T10:00:00Z' },
  ];
  function demoLoad() {
    try { return JSON.parse(localStorage.getItem(LS_DEMO)) || DEMO_SEED.slice(); } catch (e) { return DEMO_SEED.slice(); }
  }
  function demoPeople() {
    const map = {}, list = [];
    DEMO_ROWS.forEach((r, i) => {
      const id = demoKey(r);
      let p = map[id];
      if (!p) { p = map[id] = { id, name: r.name, room: r.room, qty: 0, items: [] }; list.push(p); }
      p.qty += r.qty;
      p.items.push({ no: String(i + 1), nick: r.nick, screen: r.screen, number: r.number, shirt: r.shirt, pants: r.pants, qty: r.qty, note: r.note || '' });
    });
    const pays = demoLoad();
    list.forEach(p => {
      p.amount = p.qty * DEMO_PRICE;
      const mine = pays.filter(x => x.key === p.id);
      const paid = mine.filter(x => x.status === 'ยืนยันแล้ว').reduce((s, x) => s + x.paid, 0);
      const wait = mine.some(x => x.status === 'รอตรวจ');
      const bad = mine.filter(x => x.status === 'ไม่ถูกต้อง');
      p.paid = paid;
      p.remaining = Math.max(0, p.amount - paid);
      p.status = paid > 0 && paid >= p.amount ? 'ok' : wait ? 'wait' : paid > 0 ? 'partial' : bad.length ? 'bad' : 'none';
      p.note = p.status === 'bad' ? bad[bad.length - 1].note || '' : '';
      p.lastAt = mine.length ? mine[mine.length - 1].time : '';
    });
    return list;
  }

  // ---------- เรียก Apps Script ----------
  // fetch ที่ยกเลิกเองเมื่อรอนานเกิน timeoutMs (บางครั้งระบบของ Google ค้างไม่ตอบเป็นนาที)
  async function fetchJson(url, opts, timeoutMs) {
    const ctl = timeoutMs ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : 0;
    try {
      const res = await fetch(url, Object.assign({}, opts, { signal: ctl ? ctl.signal : undefined }));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function orders(timeoutMs) {
    if (NOT_CONFIGURED) return { ok: false, error: 'not_configured' };
    if (DEMO) {
      return { ok: true, demo: true, open: true, price: DEMO_PRICE, payInfo: '', people: demoPeople() };
    }
    return fetchJson(API + (API.includes('?') ? '&' : '?') + 'action=orders&t=' + Date.now(), { cache: 'no-store' }, timeoutMs);
  }

  // รายชื่อล่าสุดที่โหลดได้ เก็บไว้ในเครื่อง → เปิดเว็บครั้งต่อไปแสดงได้ทันที แล้วค่อยอัปเดต
  const LS_CACHE = 'shirtPay.cache.v1';
  function readCache() {
    if (DEMO) return null;
    try {
      const c = JSON.parse(localStorage.getItem(LS_CACHE));
      if (c && c.api === API && c.data && c.data.ok && Date.now() - c.at < 7 * 864e5) return c.data;
    } catch (e) { /* ไม่มี หรือเสีย */ }
    return null;
  }
  function writeCache(data) {
    if (DEMO) return;
    try { localStorage.setItem(LS_CACHE, JSON.stringify({ api: API, at: Date.now(), data })); } catch (e) { /* เต็ม/ปิดไว้ ก็ไม่เป็นไร */ }
  }

  async function pay(payload, timeoutMs) {
    if (NOT_CONFIGURED) return { ok: false, error: 'not_configured' };
    if (DEMO) {
      await new Promise(r => setTimeout(r, 600));
      const p = demoPeople().find(x => x.id === payload.id);
      if (!p) return { ok: false, error: 'not_found' };
      if (p.status === 'ok') return { ok: false, error: 'already_ok' };
      const rows = demoLoad();
      rows.push({ key: payload.id, status: 'รอตรวจ', paid: Number(payload.amount), time: new Date().toISOString(), slipKB: Math.round(payload.slip.length * 0.75 / 1024) });
      localStorage.setItem(LS_DEMO, JSON.stringify(rows));
      return { ok: true, demo: true };
    }
    // ส่งเป็น text/plain เพื่อไม่ให้เกิด CORS preflight (Apps Script ไม่รองรับ)
    // รอนานเกิน timeoutMs → ยกเลิก (หน้าเว็บจะเช็กเองว่าสลิปเข้าระบบแล้วหรือยัง)
    return fetchJson(API, { method: 'POST', body: JSON.stringify(payload) }, timeoutMs);
  }

  window.SV = { CFG, DEMO, NOT_CONFIGURED, esc, baht, orders, pay, readCache, writeCache };
})();
