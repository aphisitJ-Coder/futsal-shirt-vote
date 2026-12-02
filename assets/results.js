(function () {
  const { CFG, byCode, DEMO, esc, img } = window.SV;
  const $ = s => document.querySelector(s);
  const LS_KEY = 'shirtVote.resultsKey';
  let key = sessionStorage.getItem(LS_KEY) || '';
  let timer = null;

  if (CFG.TITLE) $('#title').textContent = 'ผล' + CFG.TITLE;

  if (DEMO) {
    const b = $('#banner');
    b.className = 'banner warn';
    b.innerHTML = '<div class="wrap"><b>โหมดทดลอง</b> แสดงคะแนนที่โหวตจากเครื่องนี้เท่านั้น</div>';
    b.hidden = false;
  }

  function fmtTime(t) {
    if (!t) return '';
    const d = new Date(t);
    if (isNaN(d)) return String(t);
    return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  function render(r) {
    const total = r.total || 0;
    const designs = (r.designs || []).filter(d => byCode[d.code]);
    $('#meta').textContent = `อัปเดตล่าสุด ${new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` +
      (r.open === false ? ' · ปิดรับโหวตแล้ว' : '');
    $('#s-total').textContent = total;
    $('#s-designs').textContent = designs.length;
    const lead = designs[0];
    $('#s-lead').textContent = lead ? `แบบที่ ${byCode[lead.code].no}` : '–';

    const max = lead ? lead.votes : 1;
    let rank = 0;
    $('#rank').innerHTML = designs.map((d, i) => {
      const info = byCode[d.code];
      if (i === 0 || d.votes !== designs[i - 1].votes) rank = i + 1; // คะแนนเท่ากันได้อันดับเดียวกัน
      const pct = total ? Math.round(d.votes * 100 / total) : 0;
      const colors = (d.colors || []).map(c => {
        const ci = info.colors[c.n - 1];
        if (!ci) return '';
        return `<span class="r-color" title="สีที่ ${c.n} ${esc(ci.name)}"><img loading="lazy" src="${img.color(info.code, c.n)}" alt="">สีที่ ${c.n} · ${esc(ci.name)} <b>${c.votes}</b></span>`;
      }).join('');
      const rankCls = rank <= 3 ? 'top' + rank : '';
      return `<li class="r-item ${rankCls}">
        <span class="r-pos">${rank}</span>
        <div class="r-thumb"><img loading="lazy" src="${img.thumb(info.code)}" alt=""></div>
        <div class="r-main">
          <div class="r-head"><b>แบบที่ ${info.no}<span>${esc(info.code)}</span></b><span class="r-votes">${d.votes} <small>เสียง (${pct}%)</small></span></div>
          <div class="bar"><i style="width:${Math.round(d.votes * 100 / max)}%"></i></div>
          <div class="r-colors">${colors}</div>
        </div>
      </li>`;
    }).join('');
    $('#noVotes').hidden = designs.length > 0;

    const voters = r.voters;
    $('#votersBox').hidden = !voters;
    if (voters) {
      const sorted = voters.slice().sort((a, b) =>
        String(a.room).localeCompare(String(b.room), 'th', { numeric: true }) || (parseInt(a.number, 10) - parseInt(b.number, 10)));
      $('#v-count').textContent = `(${sorted.length} คน)`;
      $('#voters').innerHTML = sorted.map(v => {
        const info = byCode[v.code];
        const pick = info ? `แบบ ${info.no} (${esc(info.code)}) สี ${esc(v.colorNo)}` : esc(v.code);
        return `<tr><td>${esc(v.room)}</td><td>${esc(v.number)}</td><td>${esc(v.name)}</td><td>${pick}</td><td>${esc(fmtTime(v.time))}</td></tr>`;
      }).join('');
    }
    $('#out').hidden = false;
    $('#keyForm').hidden = true;
  }

  async function load() {
    try {
      const r = await window.SV.results(key);
      if (!r || !r.ok) {
        if (r && (r.error === 'need_key' || r.error === 'bad_key')) {
          $('#out').hidden = true;
          $('#keyForm').hidden = false;
          $('#meta').textContent = 'ผลโหวตดูได้เฉพาะครู';
          const m = $('#keyMsg');
          m.textContent = r.error === 'bad_key' && key ? 'รหัสไม่ถูกต้อง' : '';
          m.hidden = !m.textContent;
          if (r.error === 'bad_key') sessionStorage.removeItem(LS_KEY);
          stopAuto();
          return;
        }
        throw new Error((r && r.error) || 'โหลดไม่สำเร็จ');
      }
      if (key) sessionStorage.setItem(LS_KEY, key);
      render(r);
      if ($('#auto').checked) startAuto();
    } catch (e) {
      $('#meta').textContent = 'โหลดผลไม่สำเร็จ: ' + (e.message || e);
    }
  }

  function startAuto() { stopAuto(); timer = setInterval(load, 30000); }
  function stopAuto() { if (timer) clearInterval(timer); timer = null; }

  $('#keyForm').addEventListener('submit', e => {
    e.preventDefault();
    key = $('#key').value.trim();
    load();
  });
  $('#refresh').addEventListener('click', load);
  $('#auto').addEventListener('change', e => (e.target.checked ? startAuto() : stopAuto()));

  load();
})();
