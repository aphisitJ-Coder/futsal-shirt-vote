(function () {
  const { CFG, DEMO, NOT_CONFIGURED, esc, baht } = window.SV;
  const $ = s => document.querySelector(s);

  const STATUS = {
    none: { label: 'ยังไม่แจ้งโอน', cls: 'st-none' },
    bad: { label: 'สลิปไม่ถูกต้อง', cls: 'st-bad' },
    partial: { label: 'จ่ายแล้วบางส่วน', cls: 'st-partial' },
    wait: { label: 'รอครูตรวจ', cls: 'st-wait' },
    ok: { label: 'จ่ายครบ', cls: 'st-ok' },
  };
  const GROUP = { none: 'todo', bad: 'todo', partial: 'todo', wait: 'wait', ok: 'ok' };
  const ERR = {
    closed: 'ปิดรับแจ้งโอนแล้ว ติดต่อครูผู้ดูแล',
    not_found: 'ไม่พบชื่อนี้ในใบสั่งแล้ว ลองรีเฟรชหน้าเว็บ',
    already_ok: 'รายการนี้จ่ายครบแล้ว ไม่ต้องส่งอีก',
    bad_amount: 'ยอดเงินไม่ถูกต้อง',
    bad_time: 'วันเวลาที่โอนไม่ถูกต้อง',
    no_slip: 'อ่านรูปสลิปไม่ได้ ลองเลือกรูปใหม่',
    slip_too_big: 'รูปสลิปใหญ่เกินไป ลองแคปหน้าจอสลิปแล้วส่งใหม่',
    busy: 'ระบบไม่ว่าง ลองใหม่อีกครั้ง',
    not_configured: 'ยังไม่ได้เชื่อมระบบ แจ้งครูผู้ดูแล',
  };

  const state = { people: [], price: 0, open: true, filter: 'all', q: '', page: 1, cur: null, slip: null, loadedAt: 0 };
  const PAGE_SIZE = 5; // จำนวนชื่อต่อหน้า

  // ---------- หัวเว็บ ----------
  if (CFG.TITLE) { $('#title').textContent = CFG.TITLE; document.title = CFG.TITLE; }
  const SUB = CFG.SUBTITLE || 'ค้นหาชื่อของคุณ ตรวจรายการเสื้อ แล้วโอนค่าเสื้อพร้อมแนบสลิป';
  $('#subtitle').textContent = SUB;
  // ปิดรับแจ้งโอน → เปลี่ยนหัวเว็บเป็นโหมดดูสถานะอย่างเดียว
  function headerMode() {
    $('#subtitle').textContent = state.open ? SUB : 'ปิดรับแจ้งโอนแล้ว ค้นหาชื่อเพื่อดูสถานะการจ่ายค่าเสื้อของตัวเอง';
    $('.steps').hidden = !state.open;
  }
  if (CFG.NOTE) { $('#note').textContent = CFG.NOTE; $('#note').hidden = false; }

  // ---------- QR พร้อมเพย์ ----------
  const QR = String(CFG.QR_IMAGE || '').trim();
  const QR_AMT = Number(CFG.QR_AMOUNT) || 0;
  if (QR) {
    document.querySelectorAll('img[data-qr]').forEach(img => { img.src = QR; });
    document.querySelectorAll('a[data-qr-link]').forEach(a => { a.href = QR; });
  }

  // ยอดที่ยังต้องโอนของคนนี้ (ไม่นับสลิปที่รอครูตรวจ)
  const due = p => (p.status === 'partial' ? p.remaining : p.amount) || 0;

  // คำอธิบายการสแกน QR ตามยอดของแต่ละคน (QR ล็อกยอดไว้ สั่งหลายตัวต้องสแกนหลายครั้ง)
  function qrText(p) {
    const d = due(p);
    if (!QR_AMT || !d) return 'สแกน QR โอนค่าเสื้อ แล้วแนบสลิปด้านล่าง';
    const n = Math.round(d / QR_AMT);
    if (n < 1 || Math.abs(n * QR_AMT - d) > 0.001) return `ยอดที่ต้องโอน <b>${baht(d)} บาท</b> แต่ QR ตั้งยอดไว้ ${baht(QR_AMT)} บาท สอบถามครูก่อนโอน`;
    if (n === 1) return `สแกน QR โอน <b>${baht(d)} บาท</b> แล้วแนบสลิปด้านล่าง`;
    return `ต้องโอนรวม <b>${baht(d)} บาท</b> = สแกน QR <b>${n} ครั้ง</b> ครั้งละ ${baht(QR_AMT)} บาท<br>แนบสลิปทีละใบ ส่งใบแรกแล้วกด "ส่งสลิปใบถัดไป"`;
  }
  const multi = p => QR && QR_AMT > 0 && p.amount > QR_AMT;

  function setBanner(html, cls) {
    const b = $('#banner');
    b.hidden = !html;
    b.className = 'banner ' + (cls || '');
    b.innerHTML = html ? '<div class="wrap">' + html + '</div>' : '';
  }

  // ---------- โหลดรายชื่อ ----------
  function show(r) {
    state.people = r.people || [];
    state.price = Number(r.price) || 0;
    state.open = r.open !== false && !CFG.CLOSED;
    headerMode();
    $('#loading').hidden = true;
    renderInfo(r.payInfo);
    renderList();
    if (state.cur) {
      const fresh = state.people.find(p => p.id === state.cur.id);
      if (fresh && !$('#detail').hidden && $('#d-done').hidden && !busy) { state.cur = fresh; renderStatus(); }
    }
  }

  // รอแต่ละครั้งกี่ ms ก่อนยกเลิกแล้วลองใหม่ (ปกติตอบใน 2–6 วินาที แต่บางครั้ง Google ค้างเป็นนาที)
  const TRIES = [12000, 15000, 25000];
  async function fetchOrders(onRetry) {
    for (let i = 0; ; i++) {
      try {
        return await SV.orders(TRIES[i]);
      } catch (e) {
        if (i >= TRIES.length - 1) throw e;
        if (onRetry) onRetry(i + 2);
      }
    }
  }

  const UPDATING = $('#updating').textContent;
  const LOADING_HINT = $('#loading small') ? $('#loading small').textContent : '';
  function slow(n) {
    const t = `ระบบตอบช้า กำลังลองใหม่ (ครั้งที่ ${n})…`;
    $('#updating').textContent = t;
    if ($('#loading small')) $('#loading small').textContent = '(' + t + ')';
  }

  let loadSeq = 0;
  async function load() {
    const seq = ++loadSeq; // โหลดซ้อนกัน → ใช้ผลของครั้งล่าสุดเท่านั้น
    $('#updating').textContent = UPDATING;
    if ($('#loading small')) $('#loading small').textContent = LOADING_HINT;
    // เปิดเว็บซ้ำ: แสดงรายชื่อจากครั้งก่อนทันที ระหว่างรอข้อมูลล่าสุดจากระบบ
    if (!state.people.length) {
      const cached = SV.readCache();
      if (cached) { show(cached); $('#updating').hidden = false; }
    }
    try {
      const r = await fetchOrders(slow);
      if (seq !== loadSeq) return;
      if (!r.ok) throw r;
      SV.writeCache(r);
      state.loadedAt = Date.now();
      show(r);
      $('#updating').hidden = true;
      if (DEMO) setBanner('<b>โหมดทดลอง</b> ข้อมูลสมมติ เก็บไว้ในเครื่องนี้เท่านั้น', 'warn');
      else if (!state.open) setBanner('<b>ปิดรับแจ้งโอนแล้ว</b> ยังดูสถานะของตัวเองได้ · ถ้าโอนแล้วแต่ยังไม่ได้ส่งสลิป ติดต่อครูผู้ดูแล', 'closed');
      else if (r.stale) setBanner('แสดงข้อมูลที่บันทึกไว้ล่าสุด รายการเสื้ออาจยังไม่อัปเดต', 'warn');
      else setBanner('');
    } catch (e) {
      if (seq !== loadSeq) return;
      $('#loading').hidden = true;
      $('#updating').hidden = true;
      const code = e && e.error;
      const had = state.people.length > 0;
      if (code === 'not_configured' || NOT_CONFIGURED) setBanner('<b>ยังไม่ได้เชื่อมระบบ</b> ตอนนี้แจ้งโอนไม่ได้ กรุณาแจ้งครู', 'closed');
      else if (code === 'no_source') setBanner('ครูยังไม่ได้ตั้งค่าใบสั่งเสื้อ ลองใหม่ภายหลัง', 'closed');
      else setBanner((had ? 'อัปเดตสถานะล่าสุดไม่สำเร็จ (แสดงข้อมูลที่บันทึกไว้) ' : 'โหลดรายชื่อไม่สำเร็จ ') + '<button class="linkbtn" id="retry">ลองใหม่</button>', had ? 'warn' : 'closed');
      const retry = $('#retry');
      if (retry) retry.onclick = () => { setBanner(''); $(state.people.length ? '#updating' : '#loading').hidden = false; load(); };
    }
  }

  // ส่งแล้วไม่ได้คำตอบ (เน็ตหลุด/รอนาน) → ถามระบบว่าสลิปของคนนี้เข้าแล้วหรือยัง
  async function arrived(id, before) {
    try {
      const r = await fetchOrders();
      const f = r && r.ok && (r.people || []).find(x => x.id === id);
      return !!f && f.status === 'wait' && (before.status !== 'wait' || f.lastAt !== before.lastAt);
    } catch (e) {
      return false;
    }
  }

  function renderInfo(payInfo) {
    $('#payinfo').hidden = false;
    $('#price').textContent = state.price ? baht(state.price) : '–';
    // ปิดรับแจ้งโอน → ไม่แสดง QR (กันคนโอนแล้วส่งสลิปไม่ได้)
    $('#qrBox').hidden = !QR || !state.open;
    if (QR) {
      $('#qrAmount').textContent = !QR_AMT ? 'ใส่ยอดตามจำนวนเสื้อที่สั่ง'
        : QR_AMT === state.price ? `QR นี้ตั้งยอดไว้ ${baht(QR_AMT)} บาท = เสื้อ 1 ตัว · สั่งกี่ตัว สแกนโอนกี่ครั้ง`
        : `QR นี้ตั้งยอดไว้ ${baht(QR_AMT)} บาท`;
    }
    const text = String(payInfo || '').trim();
    $('#howto').hidden = !state.open || (Boolean(QR) && !text);
    $('#payText').textContent = text || 'สอบถามช่องทางโอนจากครูผู้ดูแล';
  }

  // ---------- รายชื่อ ----------
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');

  function renderList() {
    const counts = { all: state.people.length, todo: 0, wait: 0, ok: 0 };
    state.people.forEach(p => { counts[GROUP[p.status]]++; });
    Object.keys(counts).forEach(k => { $('#c-' + k).textContent = counts[k]; });

    const q = norm(state.q);
    const list = state.people
      .filter(p => state.filter === 'all' || GROUP[p.status] === state.filter)
      .filter(p => !q || norm(p.name + p.room + p.items.map(i => i.nick + i.screen).join('')).includes(q))
      .sort((a, b) => a.room.localeCompare(b.room, 'th', { numeric: true, sensitivity: 'base' }) || a.name.localeCompare(b.name, 'th'));

    // แบ่งหน้า: ค้นหา/กรองจากทุกคนก่อน แล้วค่อยตัดทีละ PAGE_SIZE
    const total = list.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    state.page = Math.min(Math.max(1, state.page), pages);
    const start = (state.page - 1) * PAGE_SIZE;
    const shown = list.slice(start, start + PAGE_SIZE);
    $('#pager').hidden = total <= PAGE_SIZE;
    $('#pg-info').textContent = total ? `หน้า ${state.page} / ${pages} · ${start + 1}–${start + shown.length} จาก ${total} คน` : '';
    $('#pg-prev').disabled = state.page <= 1;
    $('#pg-next').disabled = state.page >= pages;

    $('#list').innerHTML = shown.map(p => {
      const st = STATUS[p.status] || STATUS.none;
      const money = p.amount ? ' · ' + baht(p.amount) + ' บาท' : '';
      return `<li><button class="person" data-id="${esc(p.id)}">
        <span class="p-main"><b>${esc(p.name)}</b><span>${esc(p.room || 'ไม่ระบุชั้น')} · ${p.qty} ตัว${money}</span></span>
        <span class="badge ${st.cls}">${st.label}</span>
      </button></li>`;
    }).join('');
    $('#empty').hidden = total > 0 || (!state.loadedAt && !state.people.length);
  }

  function goPage(n) {
    state.page = n;
    renderList();
    // ปุ่มที่กดถูกปิด (หน้าแรก/หน้าสุดท้าย) → ย้ายโฟกัสไปอีกปุ่ม
    const a = document.activeElement;
    if (a && a.disabled) (a.id === 'pg-next' ? $('#pg-prev') : $('#pg-next')).focus();
    // ถ้าเลื่อนจอลงมาจนหัวรายชื่อถูกแถบค้นหาบัง ให้เลื่อนกลับขึ้นไปที่ชื่อแรก
    const top = $('#list').getBoundingClientRect().top;
    const bar = $('.tools').getBoundingClientRect().bottom;
    if (top < bar) window.scrollBy({ top: top - bar - 8, behavior: 'smooth' });
  }
  $('#pg-prev').addEventListener('click', () => goPage(state.page - 1));
  $('#pg-next').addEventListener('click', () => goPage(state.page + 1));

  $('#q').addEventListener('input', e => { state.q = e.target.value; state.page = 1; renderList(); });
  $('#filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    state.page = 1;
    document.querySelectorAll('#filters .chip').forEach(c => c.classList.toggle('is-on', c === btn));
    renderList();
  });
  $('#list').addEventListener('click', e => {
    const btn = e.target.closest('.person');
    if (btn) openDetail(btn.dataset.id);
  });

  // ---------- รายละเอียด ----------
  let lastFocus = null;
  let busy = false;

  function openDetail(id) {
    const p = state.people.find(x => x.id === id);
    if (!p) return;
    state.cur = p;
    lastFocus = document.activeElement;
    $('#d-title').textContent = p.name;
    $('#d-items').innerHTML = p.items.map(it => {
      const size = [it.shirt && 'เสื้อ ' + it.shirt, it.pants && 'กางเกง ' + it.pants, it.qty + ' ตัว'].filter(Boolean).join(' · ');
      return `<li>
        <div class="it-top"><span class="num">${esc(it.number || '–')}</span><b>${esc(it.screen || '(ไม่มีชื่อสกรีน)')}</b></div>
        <div class="it-meta">${esc(size)}${it.nick ? ' · ชื่อเล่น ' + esc(it.nick) : ''}</div>
        ${it.note ? `<div class="it-note">${esc(it.note)}</div>` : ''}
      </li>`;
    }).join('');
    $('#d-total').innerHTML = state.price
      ? `${esc(p.room || 'ไม่ระบุชั้น')} · รวม ${p.qty} ตัว × ${baht(state.price)} บาท = <b>${baht(p.amount)} บาท</b>`
      : `${esc(p.room || 'ไม่ระบุชั้น')} · รวม ${p.qty} ตัว`;
    resetForm();
    renderStatus();
    $('#d-main').hidden = false;
    $('#d-done').hidden = true;
    $('#detail').hidden = false;
    document.body.classList.add('no-scroll');
    $('#detail .close').focus();
  }

  function renderStatus() {
    const p = state.cur;
    const when = p.lastAt ? new Date(p.lastAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '';
    const box = {
      ok: `<b>✅ จ่ายครบแล้ว</b><span>ครูยืนยันยอด ${baht(p.paid)} บาท ขอบคุณครับ</span>`,
      wait: `<b>⏳ ส่งสลิปแล้ว รอครูตรวจ</b><span>${when ? 'ส่งเมื่อ ' + esc(when) + ' · ' : ''}${multi(p)
        ? `สั่ง ${p.qty} ตัว ต้องโอนรวม ${baht(p.amount)} บาท ถ้ายังส่งสลิปไม่ครบ กด "ส่งสลิปใบถัดไป"`
        : 'ถ้าส่งผิด กด "ส่งสลิปใหม่" ได้'}</span>`,
      partial: `<b>ครูยืนยันแล้ว ${baht(p.paid)} บาท</b><span>ยังขาดอีก ${baht(p.remaining)} บาท</span>`,
      bad: `<b>❌ สลิปไม่ถูกต้อง</b><span>${p.note ? esc(p.note) + ' · ' : ''}กรุณาส่งใหม่ด้านล่าง</span>`,
      none: `<b>ยังไม่แจ้งโอน</b><span>${p.amount ? 'ยอดที่ต้องโอน ' + baht(p.amount) + ' บาท' : 'ตรวจรายการเสื้อ แล้วแจ้งโอนด้านล่าง'}</span>`,
    }[p.status] || '';
    const closed = state.open ? '' : '<span class="closed-note">ปิดรับแจ้งโอนแล้ว</span>';
    const el = $('#d-status');
    el.className = 'status-box ' + (STATUS[p.status] || STATUS.none).cls;
    el.innerHTML = box + closed;

    const canPay = state.open && ['none', 'bad', 'partial'].includes(p.status);
    $('#payForm').hidden = !canPay;
    $('#resend').hidden = !(state.open && p.status === 'wait');
    $('#resend').textContent = multi(p) ? 'ส่งสลิปใบถัดไป / ส่งใหม่' : 'ส่งสลิปใหม่';
    $('#d-qr').hidden = !QR || !state.open;
    if (QR) $('#d-qr-text').innerHTML = qrText(p);
  }

  $('#resend').addEventListener('click', () => {
    $('#resend').hidden = true;
    $('#payForm').hidden = false;
    $('#payForm [name=confirm]').focus();
  });

  function localNow() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  function resetForm() {
    const f = $('#payForm');
    const p = state.cur;
    f.reset();
    // QR ล็อกยอดไว้ → 1 สลิป = ยอดของ QR (สั่งหลายตัวส่งทีละใบ)
    const d = due(p);
    f.amount.value = multi(p) && d > QR_AMT ? QR_AMT : (d || '');
    f.paidAt.value = localNow();
    f.paidAt.max = localNow();
    setSlip(null);
    showMsg('');
    $('#f-submit').disabled = false;
    $('#f-submit').textContent = 'ส่งแจ้งโอน';
  }

  // ---------- สลิป ----------
  function setSlip(file) {
    state.slip = file;
    const img = $('#slipPreview');
    if (img.src) URL.revokeObjectURL(img.src);
    if (file) {
      img.src = URL.createObjectURL(file);
      img.hidden = false;
      $('#slipHint').lastChild.textContent = ' เปลี่ยนรูป';
      $('#slipBox').classList.add('has-img');
    } else {
      img.removeAttribute('src');
      img.hidden = true;
      $('#slip').value = '';
      $('#slipHint').lastChild.textContent = ' แตะเพื่อเลือกรูปสลิป';
      $('#slipBox').classList.remove('has-img');
    }
  }
  $('#slip').addEventListener('change', e => {
    setSlip(e.target.files[0] || null);
    if (state.slip) showMsg('');
  });

  function decode(file) {
    if (window.createImageBitmap) return createImageBitmap(file);
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = URL.createObjectURL(file);
    });
  }
  function fileB64(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1]);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  }
  // ย่อรูปให้ด้านยาวไม่เกิน 1600px เป็น JPEG (สลิปยังอ่านชัด ส่งเร็ว)
  async function shrink(file) {
    try {
      const im = await decode(file);
      const w0 = im.width || im.naturalWidth, h0 = im.height || im.naturalHeight;
      const s = Math.min(1, 1600 / Math.max(w0, h0));
      const w = Math.round(w0 * s), h = Math.round(h0 * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, w, h);
      g.drawImage(im, 0, 0, w, h);
      return { data: c.toDataURL('image/jpeg', 0.85).split(',')[1], type: 'image/jpeg' };
    } catch (e) {
      const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
      if (!ok.includes(file.type)) throw new Error('no_slip');
      if (file.size > 6 * 1024 * 1024) throw new Error('slip_too_big');
      return { data: await fileB64(file), type: file.type };
    }
  }

  // ---------- ส่งแจ้งโอน ----------
  function showMsg(t) {
    const m = $('#f-msg');
    m.textContent = t;
    m.hidden = !t;
    if (t) m.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  $('#payForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    const f = e.target;
    const p = state.cur;
    const amount = Number(f.amount.value);
    if (!f.confirm.checked) return showMsg('กรุณาตรวจรายการเสื้อ แล้วติ๊กยืนยันว่าถูกต้อง');
    if (!(amount > 0)) { f.amount.focus(); return showMsg('กรุณากรอกยอดที่โอน'); }
    if (!f.paidAt.value) { f.paidAt.focus(); return showMsg('กรุณากรอกวันเวลาที่โอน'); }
    if (!state.slip) return showMsg('กรุณาแนบรูปสลิป');

    busy = true;
    showMsg('');
    const btn = $('#f-submit');
    btn.disabled = true;
    btn.textContent = 'กำลังส่ง… อย่าปิดหน้านี้';
    const before = { status: p.status, lastAt: p.lastAt };
    try {
      const img = await shrink(state.slip);
      const payload = { id: p.id, amount, paidAt: f.paidAt.value, message: f.message.value.trim(), slip: img.data, slipType: img.type };
      let r;
      try {
        r = await SV.pay(payload, 45000);
      } catch (netErr) {
        btn.textContent = 'กำลังตรวจว่าส่งถึงแล้วหรือยัง…';
        if (await arrived(p.id, before)) r = { ok: true };
        else throw netErr;
      }
      if (!r.ok) throw new Error(r.error || 'error');
      // ยังโอนไม่ครบ (นับเฉพาะตอนที่ไม่มีสลิปอื่นรอตรวจอยู่ก่อน)
      const left = p.status === 'wait' ? 0 : Math.round((due(p) - amount) * 100) / 100;
      p.status = 'wait';
      p.lastAt = new Date().toISOString();
      renderList();
      $('#d-done-text').textContent = `${p.name} แจ้งโอน ${baht(amount)} บาท เรียบร้อย` +
        (left > 0 ? ` · ยังต้องโอนอีก ${baht(left)} บาท แตะชื่อตัวเองอีกครั้งแล้วกด "ส่งสลิปใบถัดไป"` : '');
      $('#d-main').hidden = true;
      $('#d-done').hidden = false;
      load();
    } catch (err) {
      const code = err && err.message;
      const net = !code || (err && err.name === 'AbortError') || /^HTTP|Failed to fetch|NetworkError|Load failed|abort/i.test(code);
      showMsg(ERR[code] || (net ? 'ส่งไม่สำเร็จ สลิปยังไม่เข้าระบบ ตรวจอินเทอร์เน็ตแล้วกดส่งใหม่ (ไม่ต้องโอนเงินซ้ำ)' : code));
      btn.disabled = false;
      btn.textContent = 'ส่งแจ้งโอน';
    } finally {
      busy = false;
    }
  });

  // ---------- ปิดหน้าต่าง ----------
  function closeDetail() {
    if (busy) return;
    $('#detail').hidden = true;
    document.body.classList.remove('no-scroll');
    setSlip(null);
    state.cur = null;
    if (lastFocus) lastFocus.focus();
  }
  $('#detail').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDetail(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#detail').hidden) closeDetail(); });

  // กลับมาที่แท็บนี้หลังไปโอนเงินในแอปธนาคาร → โหลดสถานะใหม่
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - state.loadedAt > 30000 && !busy) load();
  });

  load();
})();
