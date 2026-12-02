(function () {
  const { CFG, DESIGNS, byCode, DEMO, NOT_CONFIGURED, esc, chipBg, img } = window.SV;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const LS_LAST = 'shirtVote.last';
  const STYLE_TH = { sport: 'เสื้อกีฬา', polo: 'โปโล' };

  const state = {
    filter: 'all',
    q: '',
    list: DESIGNS.slice(),
    open: null,        // แบบที่เปิดดูอยู่
    pick: null,        // สีที่เลือกในหน้าแบบ
    selection: null,   // { code, colorNo }
    votingOpen: true,
  };

  // ---------- ข้อความหัวเว็บ ----------
  if (CFG.TITLE) { document.title = CFG.TITLE; $('#title').textContent = CFG.TITLE; }
  $('#subtitle').textContent = CFG.SUBTITLE || '';
  if (CFG.NOTE) { $('#note').textContent = CFG.NOTE; $('#note').hidden = false; }
  if (CFG.ROOM_PLACEHOLDER) $('input[name=room]').placeholder = CFG.ROOM_PLACEHOLDER;

  $('#c-all').textContent = DESIGNS.length;
  $('#c-sport').textContent = DESIGNS.filter(d => d.style === 'sport').length;
  $('#c-polo').textContent = DESIGNS.filter(d => d.style === 'polo').length;

  function banner(html, kind) {
    const b = $('#banner');
    b.className = 'banner ' + (kind || '');
    b.innerHTML = `<div class="wrap">${html}</div>`;
    b.hidden = false;
  }
  if (DEMO) {
    banner('<b>โหมดทดลอง</b> ยังไม่ได้เชื่อม Google Sheet คะแนนจะเก็บไว้ในเครื่องนี้เท่านั้น (ตั้งค่า API_URL ใน config.js)', 'warn');
  }
  if (NOT_CONFIGURED) {
    state.votingOpen = false;
    banner('<b>ยังไม่ได้เชื่อมระบบรับโหวต</b> ตอนนี้ส่งโหวตไม่ได้ กรุณาแจ้งครู', 'closed');
  }

  // ---------- กริดแบบเสื้อ ----------
  function dots(d) {
    return d.colors.map(c => `<i style="background:${chipBg(c.hex)}"></i>`).join('');
  }

  function renderGrid() {
    const q = state.q.trim().toLowerCase().replace(/^แบบ(ที่)?\s*/, '');
    state.list = DESIGNS.filter(d =>
      (state.filter === 'all' || d.style === state.filter) &&
      (!q || String(d.no) === q || d.code.toLowerCase().includes(q))
    );
    const sel = state.selection;
    $('#grid').innerHTML = state.list.map(d => `
      <button class="card${sel && sel.code === d.code ? ' is-sel' : ''}" data-code="${esc(d.code)}" aria-label="แบบที่ ${d.no} รหัส ${esc(d.code)}">
        <div class="card-img"><img loading="lazy" decoding="async" src="${img.thumb(d.code)}" alt="" width="640" height="360"></div>
        <div class="card-body">
          <div class="card-title"><span class="no">แบบที่ ${d.no}</span><span class="code">${esc(d.code)}</span></div>
          <div class="card-meta"><span class="tag tag-${d.style}">${STYLE_TH[d.style]}</span><span class="dots" aria-hidden="true">${dots(d)}</span></div>
        </div>
        ${sel && sel.code === d.code ? `<span class="sel-badge">เลือกอยู่ · สีที่ ${sel.colorNo}</span>` : ''}
      </button>`).join('');
    $('#empty').hidden = state.list.length > 0;
  }

  $('#grid').addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (card) openDetail(card.dataset.code);
  });
  $('#filters').addEventListener('click', e => {
    const b = e.target.closest('.chip');
    if (!b) return;
    state.filter = b.dataset.filter;
    $$('.chip', $('#filters')).forEach(x => x.classList.toggle('is-on', x === b));
    renderGrid();
  });
  $('#q').addEventListener('input', e => { state.q = e.target.value; renderGrid(); });

  // ---------- โมดัล ----------
  let lastFocus = null;
  function openModal(el) {
    lastFocus = document.activeElement;
    el.hidden = false;
    document.body.classList.add('no-scroll');
    const f = el.querySelector('[autofocus], .sheet-head .close, .close');
    if (f) setTimeout(() => f.focus(), 30);
  }
  function closeModal(el) {
    el.hidden = true;
    if (!$$('.modal, .lightbox').some(m => !m.hidden)) document.body.classList.remove('no-scroll');
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  $$('.modal, .lightbox').forEach(m => m.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) closeModal(m);
  }));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const open = ['#lightbox', '#voteModal', '#detail'].map(s => $(s)).find(m => !m.hidden);
      if (open) closeModal(open);
    } else if (!$('#detail').hidden && $('#lightbox').hidden && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      if (document.activeElement && document.activeElement.matches('input')) return;
      step(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  // ---------- หน้ารายละเอียด ----------
  function openDetail(code) {
    const d = byCode[code];
    if (!d) return;
    state.open = d;
    const sel = state.selection;
    state.pick = sel && sel.code === code ? sel.colorNo : null;
    $('#d-title').innerHTML = `แบบที่ ${d.no} <span>${esc(d.code)}</span>`;
    const im = $('#d-img');
    im.src = img.catalog(d.code);
    im.alt = `แคตตาล็อกแบบที่ ${d.no} รหัส ${d.code}`;
    $('#d-swatches').innerHTML = d.colors.map(c => `
      <button class="sw" role="radio" aria-checked="false" data-n="${c.n}" aria-label="สีที่ ${c.n} ${esc(c.name)}">
        <span class="sw-img"><img loading="lazy" src="${img.color(d.code, c.n)}" alt=""></span>
        <span class="sw-cap"><b>${c.n}</b><span>${esc(c.name)}</span></span>
      </button>`).join('');
    updatePick();
    if ($('#detail').hidden) openModal($('#detail'));
    $('#detail .sheet-body').scrollTop = 0;
  }

  function step(dir) {
    if (!state.open) return;
    const list = state.list.length ? state.list : DESIGNS;
    let i = list.findIndex(d => d.code === state.open.code);
    if (i < 0) i = 0;
    const next = list[(i + dir + list.length) % list.length];
    openDetail(next.code);
  }
  $('#d-prev').addEventListener('click', () => step(-1));
  $('#d-next').addEventListener('click', () => step(1));

  function updatePick() {
    const d = state.open;
    $$('.sw', $('#d-swatches')).forEach(b => {
      const on = +b.dataset.n === state.pick;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    const c = state.pick && d.colors[state.pick - 1];
    $('#d-picked').innerHTML = c ? `สีที่ <b>${c.n}</b> · ${esc(c.name)}` : 'ยังไม่ได้เลือกสี';
    const btn = $('#d-choose');
    btn.disabled = !c;
    btn.textContent = c ? `เลือกแบบที่ ${d.no} สีที่ ${c.n}` : 'เลือกสีก่อน';
  }

  $('#d-swatches').addEventListener('click', e => {
    const b = e.target.closest('.sw');
    if (!b) return;
    state.pick = +b.dataset.n;
    updatePick();
  });

  $('#d-choose').addEventListener('click', () => {
    if (!state.open || !state.pick) return;
    state.selection = { code: state.open.code, colorNo: state.pick };
    closeModal($('#detail'));
    renderSelbar();
    renderGrid();
    openVote();
  });

  // ขยายรูป
  $('#d-zoom').addEventListener('click', () => {
    const d = state.open;
    $('#lb-img').src = img.catalog(d.code);
    $('#lb-img').alt = $('#d-img').alt;
    $('.lb-scroll').classList.remove('zoomed');
    openModal($('#lightbox'));
  });
  $('#lb-img').addEventListener('click', () => $('.lb-scroll').classList.toggle('zoomed'));

  // ---------- แถบตัวเลือก ----------
  function selInfo() {
    const s = state.selection;
    if (!s) return null;
    const d = byCode[s.code];
    return { d, c: d.colors[s.colorNo - 1] };
  }
  function renderSelbar() {
    const info = selInfo();
    $('#selbar').hidden = !info;
    document.body.classList.toggle('has-selbar', !!info);
    if (!info) return;
    $('#sel-img').src = img.color(info.d.code, info.c.n);
    $('#sel-title').textContent = `แบบที่ ${info.d.no} · ${info.d.code}`;
    $('#sel-sub').textContent = `สีที่ ${info.c.n} · ${info.c.name}`;
  }
  $('#sel-change').addEventListener('click', () => openDetail(state.selection.code));
  $('#sel-go').addEventListener('click', openVote);

  // ---------- ฟอร์มโหวต ----------
  const form = $('#voteForm');
  // ไม่เติมชื่อให้อัตโนมัติ: เครื่องเดียวอาจใช้ร่วมกันหลายคน ถ้าเติมชื่อคนก่อนไว้ เพื่อนอาจกดส่งทับคะแนนคนอื่น
  function openVote() {
    const info = selInfo();
    if (!info) return;
    $('#v-img').src = img.color(info.d.code, info.c.n);
    $('#v-choice').textContent = `แบบที่ ${info.d.no} · ${info.d.code}`;
    $('#v-color').textContent = `สีที่ ${info.c.n} · ${info.c.name}`;
    form.hidden = false;
    $('#v-done').hidden = true;
    showMsg('');
    const sub = $('#v-submit');
    sub.disabled = !state.votingOpen;
    sub.textContent = state.votingOpen ? 'ยืนยันส่งโหวต' : 'ปิดรับโหวตแล้ว';
    openModal($('#voteModal'));
  }

  function showMsg(text, kind) {
    const m = $('#v-msg');
    m.textContent = text;
    m.className = 'msg ' + (kind || 'err');
    m.hidden = !text;
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const info = selInfo();
    if (!info) return;
    const name = form.name.value.trim().replace(/\s+/g, ' ');
    const room = form.room.value.trim();
    const number = form.number.value.trim().replace(/[^0-9]/g, '');
    form.number.value = number;
    if (name.length < 2) { showMsg('กรุณากรอกชื่อ-นามสกุล'); form.name.focus(); return; }
    if (!room) { showMsg('กรุณากรอกชั้น/ห้อง'); form.room.focus(); return; }
    if (!number) { showMsg('กรุณากรอกเลขที่ (ตัวเลข)'); form.number.focus(); return; }

    const payload = {
      name, room, number,
      designNo: info.d.no, code: info.d.code,
      colorNo: info.c.n, colorName: info.c.name,
    };
    const btn = $('#v-submit');
    btn.disabled = true;
    btn.textContent = 'กำลังส่ง…';
    showMsg('');
    try {
      const r = await window.SV.vote(payload);
      if (!r || !r.ok) {
        const map = { closed: 'ปิดรับโหวตแล้ว', invalid: 'ข้อมูลไม่ครบ กรุณาตรวจสอบอีกครั้ง', not_configured: 'ยังไม่ได้เชื่อมระบบรับโหวต' };
        throw new Error(map[r && r.error] || (r && r.error) || 'ส่งไม่สำเร็จ');
      }
      localStorage.setItem(LS_LAST, JSON.stringify({ code: info.d.code, colorNo: info.c.n, at: Date.now() }));
      form.hidden = true;
      $('#v-done').hidden = false;
      $('#v-done-text').textContent =
        `${name} (${room} เลขที่ ${number}) ${r.updated ? 'เปลี่ยนโหวตเป็น' : 'โหวต'} แบบที่ ${info.d.no} · ${info.d.code} สีที่ ${info.c.n} (${info.c.name})`;
      // ล้างฟอร์มและตัวเลือก ให้คนถัดไปที่ใช้เครื่องเดียวกันเริ่มใหม่
      form.reset();
      state.selection = null;
      renderSelbar();
      renderGrid();
      renderLast();
    } catch (err) {
      showMsg('ส่งไม่สำเร็จ: ' + (err.message || err) + ' — ลองใหม่อีกครั้ง หรือแจ้งครู');
    } finally {
      btn.disabled = !state.votingOpen;
      btn.textContent = state.votingOpen ? 'ยืนยันส่งโหวต' : 'ปิดรับโหวตแล้ว';
    }
  });

  // แสดงว่าเครื่องนี้เคยโหวตอะไรไป
  function renderLast() {
    let last = null;
    try { last = JSON.parse(localStorage.getItem(LS_LAST) || 'null'); } catch (e) { /* ignore */ }
    if (!last || !byCode[last.code] || !state.votingOpen) return;
    const d = byCode[last.code];
    const c = d.colors[last.colorNo - 1];
    if (!c) return;
    if (DEMO) return; // โหมดทดลองมีแบนเนอร์อยู่แล้ว
    banner(`โหวตล่าสุดจากเครื่องนี้: <b>แบบที่ ${d.no} · ${esc(d.code)}</b> สีที่ ${c.n} — ถ้าใช้เครื่องร่วมกับเพื่อน ให้กรอกชื่อ ห้อง เลขที่ของตัวเองทุกครั้ง`, 'ok');
  }

  // ---------- เช็กว่าเปิดรับโหวตอยู่ไหม ----------
  async function checkStatus() {
    if (DEMO || NOT_CONFIGURED) return;
    try {
      const s = await window.SV.status();
      state.votingOpen = !!(s && s.open);
      if (!state.votingOpen) banner('<b>ปิดรับโหวตแล้ว</b> ยังดูแบบเสื้อได้ แต่ส่งโหวตไม่ได้', 'closed');
      else renderLast();
    } catch (e) {
      // เช็กไม่ได้ก็ยังให้ลองส่งได้ ระบบหลังบ้านจะตรวจอีกชั้น
      renderLast();
    }
  }

  renderGrid();
  checkStatus();
})();
