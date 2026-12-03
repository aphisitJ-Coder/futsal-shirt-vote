// ใช้ร่วมกันระหว่างหน้าโหวต (index.html) และหน้าผลโหวต (results.html)
(function () {
  const CFG = window.CONFIG || {};
  const DESIGNS = window.DESIGNS || [];
  const byCode = {};
  DESIGNS.forEach(d => { byCode[d.code] = d; });

  const API = (CFG.API_URL || '').trim();
  // โหมดทดลองใช้ได้เฉพาะตอนเปิดในเครื่องตัวเอง ถ้าขึ้นเว็บจริงแล้วลืมใส่ API_URL จะไม่ยอมให้ส่ง (กันคะแนนหาย)
  const LOCAL = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
  const DEMO = !API && LOCAL;
  const NOT_CONFIGURED = !API && !LOCAL;
  const LS_DEMO = 'shirtVote.demoVotes';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function chipBg(hex) {
    return hex.length > 1
      ? `linear-gradient(135deg, ${hex[0]} 0 50%, ${hex[1]} 50% 100%)`
      : hex[0];
  }

  const img = {
    thumb: code => `img/thumb/${code}.jpg`,
    catalog: code => `img/catalog/${code}.jpg`,
    color: (code, n) => `img/color/${code}-${n}.jpg`,
  };

  // ห้อง: ไม่สนตัวเล็กใหญ่ ช่องว่าง จุด และ "ม." นำหน้า เช่น "PCP 3" = "pcp3", "ม. 4/2" = "4/2"
  function normRoom(room) {
    return String(room || '').toLowerCase().replace(/\s+/g, '').replace(/^ม\.?/, '').replace(/\./g, '');
  }
  // ชื่อ: ตัดคำนำหน้าและช่องว่างออก ให้ "นายสมชาย  ใจดี" กับ "สมชาย ใจดี" นับเป็นคนเดียวกัน
  function normName(name) {
    return String(name || '').toLowerCase()
      .replace(/\s+/g, '')
      .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|น\.ส\.|นาย|นาง)/, '');
  }
  function voterKey(room, name) {
    return normRoom(room) + '#' + normName(name);
  }

  // ---------- โหมดทดลอง: เก็บในเครื่อง ----------
  function demoLoad() {
    try { return JSON.parse(localStorage.getItem(LS_DEMO) || '[]'); } catch (e) { return []; }
  }
  function demoSave(rows) { localStorage.setItem(LS_DEMO, JSON.stringify(rows)); }

  function tally(rows) {
    const map = {};
    rows.forEach(r => {
      const m = map[r.code] || (map[r.code] = { code: r.code, designNo: r.designNo, votes: 0, colors: {} });
      m.votes++;
      m.colors[r.colorNo] = (m.colors[r.colorNo] || 0) + 1;
    });
    const designs = Object.values(map).map(m => ({
      code: m.code, designNo: m.designNo, votes: m.votes,
      colors: Object.keys(m.colors).map(n => ({ n: +n, votes: m.colors[n] })).sort((a, b) => b.votes - a.votes || a.n - b.n),
    })).sort((a, b) => b.votes - a.votes || a.designNo - b.designNo);
    return { total: rows.length, designs };
  }

  // ---------- เรียก Apps Script ----------
  async function getJSON(params) {
    const url = API + (API.includes('?') ? '&' : '?') + new URLSearchParams(params).toString();
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  async function status() {
    if (NOT_CONFIGURED) return { ok: false, open: false, error: 'not_configured' };
    if (DEMO) return { ok: true, open: true, demo: true };
    return getJSON({ action: 'status' });
  }

  async function vote(payload) {
    if (NOT_CONFIGURED) return { ok: false, error: 'not_configured' };
    if (DEMO) {
      const rows = demoLoad();
      const key = voterKey(payload.room, payload.name);
      const row = Object.assign({}, payload, { key, time: new Date().toISOString() });
      const i = rows.findIndex(r => r.key === key);
      if (i >= 0) rows[i] = row; else rows.push(row);
      demoSave(rows);
      return { ok: true, updated: i >= 0, demo: true };
    }
    // ส่งเป็น text/plain เพื่อไม่ให้เกิด CORS preflight (Apps Script ไม่รองรับ)
    const res = await fetch(API, { method: 'POST', body: JSON.stringify(payload) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  async function results(key) {
    if (NOT_CONFIGURED) return { ok: false, error: 'ยังไม่ได้เชื่อมระบบ (ตั้งค่า API_URL ใน config.js)' };
    if (DEMO) {
      const rows = demoLoad();
      const t = tally(rows);
      t.ok = true; t.demo = true; t.admin = true;
      t.voters = rows.map(r => ({ time: r.time, name: r.name, room: r.room, designNo: r.designNo, code: r.code, colorNo: r.colorNo, colorName: r.colorName }));
      return t;
    }
    return getJSON({ action: 'results', key: key || '' });
  }

  window.SV = { CFG, DESIGNS, byCode, DEMO, NOT_CONFIGURED, esc, chipBg, img, voterKey, status, vote, results, demoLoad, demoSave };
})();
