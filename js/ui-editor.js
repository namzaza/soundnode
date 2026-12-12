/* SoundNode — หน้าแก้ไข “การจัดการ กลุ่มควบคุม UI”
 * แท็บบน: การจัดวางอินเทอร์เฟซ (เลย์เอาต์) · คลังกลุ่มควบคุม UI · คลังองค์ประกอบ
 * กลาง: จอจำลองตามสัดส่วน — ลากย้าย / ลากมุมปรับขนาด · ขวา: คุณสมบัติของชิ้นที่เลือก
 * โหมด “ทดลองใช้”: กดปุ่มบนจอ → อีเวนต์ “เมื่อกลุ่มควบคุม UI เกิดผล” ในทุกไฟล์กราฟ
 */
(() => {
  'use strict';
  const QS = new URLSearchParams(location.search);
  // เปิด ui.html ตรง ๆ → เข้าแอปหลักแล้วเปิดแท็บ “การจัดการ กลุ่มควบคุม UI” ให้เอง
  if (!QS.has('embed')) { location.replace('index.html?open=ui'); return; }
  const DOC_ID = QS.get('embed');
  const U = window.SN_UI, { KINDS, ANCHORS, STATES, STATE_SHORT, ASPECTS, SCENES, clamp, clone } = U;
  const SH = (() => { try { return window.parent !== window && window.parent.SN_SHELL ? window.parent.SN_SHELL : null; } catch (e) { return null; } })();
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const toastEl = $('#toast'); let toastT = 0;
  const toast = (m) => { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400); };

  /* ---------------- ข้อมูล + ประวัติ ---------------- */
  const KEY = 'soundnode.doc.' + DOC_ID;
  let doc;
  try { doc = U.normDoc(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { doc = U.blankDoc(); }
  const V = { view: 'layout', set: doc.cur, sel: null, mode: 'edit', zoom: 'fit', find: '', open: new Set(['own', 'lib']) };
  const hist = { list: [JSON.stringify(doc)], idx: 0 };
  let saveT = 0;
  function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { if (SH && SH.uiChanged) SH.uiChanged(doc); else try { localStorage.setItem(KEY, JSON.stringify(doc)); } catch (e) {} }, 120);
  }
  function commit() {
    const s = JSON.stringify(doc);
    if (s === hist.list[hist.idx]) return;
    hist.list = hist.list.slice(0, hist.idx + 1); hist.list.push(s); if (hist.list.length > 120) hist.list.shift();
    hist.idx = hist.list.length - 1; persist(); updUndo();
  }
  function restore(i) {
    if (i < 0 || i >= hist.list.length) return;
    hist.idx = i; doc = U.normDoc(JSON.parse(hist.list[i]));
    if (!setOf(V.set)) V.set = V.view === 'lib' && doc.lib[0] ? doc.lib[0].idx : doc.cur;
    if (V.sel && !U.find(doc, V.sel)) V.sel = null;
    persist(); renderAll(); updUndo();
  }
  const updUndo = () => { $('#uUndo').disabled = hist.idx <= 0; $('#uRedo').disabled = hist.idx >= hist.list.length - 1; };

  /* ชุดที่กำลังแก้: เลย์เอาต์ (การจัดวางอินเทอร์เฟซ) หรือกลุ่มในคลัง */
  const setOf = (idx) => doc.layouts.find((L) => L.idx === idx) || doc.lib.find((g) => g.idx === idx) || null;
  const isLib = (s) => !!(s && s.controls);
  const ctrlsOf = (s) => (s ? s.controls || s.items : []);
  const curSet = () => setOf(V.set) || doc.layouts[0];
  const selCtrl = () => { if (!V.sel) return null; const f = U.find(doc, V.sel); return f && f.c ? f.c : null; };
  const [W0, H0] = [1600, 900];
  const dims = () => ASPECTS[doc.aspect] || [W0, H0];

  /* ---------------- แถบแท็บไฟล์ (ใช้ร่วมกับไฟล์กราฟ) ---------------- */
  const ftList = $('#ftlist');
  function renderTabs() {
    if (!SH) return;
    ftList.innerHTML = '';
    SH.tabs().forEach((d) => {
      const t = el('div', 'ftab' + (d.cur ? ' on' : '') + (d.loaded ? ' loaded' : '') + (d.live ? ' live' : '') + (d.kind === 'ui' ? ' ui' : d.kind === 'macro' ? ' macro' : ''));
      t.title = d.name + (d.cur ? ' · ดับเบิลคลิกเพื่อเปลี่ยนชื่อ' : '');
      t.innerHTML = '<i class="run"></i><span class="ftn"></span><button class="ftx" title="ปิดแท็บ">×</button>';
      const nm = t.querySelector('.ftn'); nm.textContent = d.name;
      t.addEventListener('click', (e) => { if (!e.target.closest('.ftx') && !e.target.closest('.ftin')) SH.switchTo(d.id); });
      nm.addEventListener('dblclick', () => {
        if (!d.cur) return;
        const inp = el('input', 'ftin'); inp.value = d.name; nm.replaceWith(inp); inp.focus(); inp.select();
        let fin = false;
        const done = (ok) => { if (fin) return; fin = true; const v = inp.value.trim(); if (ok && v) SH.rename(DOC_ID, v, true); renderTabs(); };
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
        inp.addEventListener('blur', () => done(true));
      });
      t.querySelector('.ftx').addEventListener('click', (e) => { e.stopPropagation(); SH.close(d.id); });
      t.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); const H = window.parent.SN_HUB; if (H) H.tabMenu(d.id, e.clientX, e.clientY); });
      ftList.appendChild(t);
    });
  }
  window.SN_renderTabs = renderTabs;
  $('#ftadd').addEventListener('click', (e) => U.newFileMenu(e.currentTarget, SH));

  /* ---------------- แถบที่สอง ---------------- */
  const fillSel = (s, opts, v) => { s.innerHTML = opts.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join(''); s.value = v; };
  fillSel($('#uAspect'), Object.keys(ASPECTS).map((k) => [k, k]), doc.aspect);
  fillSel($('#uZoom'), [['fit', 'พอดีจอ'], ['0.5', '50%'], ['0.7', '70%'], ['1', '100%'], ['1.5', '150%']], 'fit');
  fillSel($('#uBg'), Object.entries(SCENES), doc.bg || 'scene');
  $('#uAspect').addEventListener('change', (e) => { doc.aspect = e.target.value; commit(); renderStage(); });
  $('#uZoom').addEventListener('change', (e) => { V.zoom = e.target.value; renderStage(); });
  $('#uBg').addEventListener('change', (e) => { doc.bg = e.target.value; commit(); renderStage(); });
  document.querySelectorAll('.utabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.v)));
  function setView(v) {
    V.view = v;
    document.querySelectorAll('.utabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'layout' && !doc.layouts.some((L) => L.idx === V.set)) V.set = doc.cur;
    if (v === 'lib' && !doc.lib.some((g) => g.idx === V.set)) V.set = doc.lib[0] ? doc.lib[0].idx : null;
    if (v === 'lib' && V.set == null) { addLib(); return; }
    V.sel = null; renderAll();
  }
  document.querySelectorAll('.umode button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.m)));
  let ranBy = null;                                        // ไฟล์กราฟที่โหมดทดลองใช้เป็นคนสั่งรัน → ออกจากโหมดแล้วหยุดให้
  function setMode(m) {
    if (SH && SH.runAll) { if (m === 'run' && !ranBy) ranBy = SH.runAll(true); else if (m !== 'run' && ranBy) { SH.runAll(false, ranBy); ranBy = null; } }
    V.mode = m;
    document.querySelectorAll('.umode button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    document.body.classList.toggle('running', m === 'run');
    $('#ucanvas').hidden = m === 'run'; $('#urun').hidden = m !== 'run'; $('#ufloat').hidden = m === 'run';
    if (m === 'run') { flushSave(); runScreen(); } else renderStage();
    renderRight();
  }
  const flushSave = () => { if (saveT) { clearTimeout(saveT); saveT = 0; if (SH && SH.uiChanged) SH.uiChanged(doc); } };
  $('#uReset').addEventListener('click', () => { if (SH && SH.uiReset) { SH.uiReset(); toast('รีเซ็ตสถานะกลุ่มควบคุม UI แล้ว'); } });
  /* บันทึก / เปิดไฟล์ UI .snui (เลขฐานสองแบบบีบอัด — ดู js/snfile.js) */
  async function exportUi(as) {
    flushSave();
    const F = window.SN_FILE;
    try {
      const r = SH && SH.exportUi ? await SH.exportUi(as) : await F.saveTo(clone(doc), 'ui', 'SoundNode - UI', 'ui', { as });
      if (r) toast(F.howText(r));
    } catch (e) { toast('บันทึกไม่สำเร็จ: ' + (e && e.message || e)); }
  }
  async function openPicker() {
    try { const r = await window.SN_FILE.pick(); if (r === undefined) $('#uFileIn').click(); else if (r) openFile(r.file, r.handle); }
    catch (e) { $('#uFileIn').click(); }
  }
  function openFile(f, handle) {
    if (SH && SH.openFile) { SH.openFile(f, handle).catch((err) => toast(window.SN_FILE.errText(err))); return; }
    window.SN_FILE.decode(f).then(({ data, kind }) => {
      if (kind !== 'ui') { toast('ไฟล์นี้ไม่ใช่ไฟล์ UI (.snui)'); return; }
      doc = U.normDoc(data); V.set = doc.cur; V.sel = null; commit(); renderAll();
    }).catch((err) => toast(window.SN_FILE.errText(err)));
  }  $('#uSave').addEventListener('click', () => exportUi());
  $('#uTestApp').addEventListener('click', () => { flushSave(); if (SH && SH.testApp) SH.testApp(); else toast('ทดสอบแบบแอปได้เมื่อเปิดผ่านแอปหลัก (index.html)'); });
  $('#uExport').addEventListener('click', () => { flushSave(); if (SH && SH.exportApp) SH.exportApp(); else toast('ส่งออกเป็นแอปได้เมื่อเปิดผ่านแอปหลัก (index.html)'); });
  $('#uOpen').addEventListener('click', openPicker);
  $('#uFileIn').accept = window.SN_FILE.ACCEPT;
  $('#uFileIn').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f);
  });
  $('#uUndo').addEventListener('click', () => restore(hist.idx - 1));
  $('#uRedo').addEventListener('click', () => restore(hist.idx + 1));

  /* ---------------- แผงซ้าย: รายการเลย์เอาต์ / กลุ่มในคลัง / องค์ประกอบ ---------------- */
  function nextName(base, list) { let k = 1; while (list.some((x) => x.name === base + ' ' + k)) k++; return base + ' ' + k; }
  function addLayout() { const L = { idx: doc.next++, name: nextName('เลย์เอาต์', doc.layouts), items: [], uses: [] }; doc.layouts.push(L); V.set = L.idx; V.sel = null; commit(); renderAll(); }
  function addLib() { const g = { idx: doc.next++, name: nextName('กลุ่มควบคุม', doc.lib), controls: [] }; doc.lib.push(g); V.set = g.idx; V.sel = null; commit(); setView('lib'); }
  $('#uListAdd').addEventListener('click', () => (V.view === 'lib' ? addLib() : addLayout()));
  function renderList() {
    const box = $('#uList'); box.innerHTML = '';
    if (V.view === 'comp') {
      $('#uListTitle').textContent = 'คลังองค์ประกอบ'; $('#uListAdd').hidden = true;
      box.classList.add('ucomp');
      Object.entries(KINDS).forEach(([k, K]) => {
        const c = el('button', 'ucard', `<i>${esc(K.icon)}</i><b>${esc(K.name)}</b><em>${{ text: 'ข้อความ ตัวเลข คำอธิบาย', button: 'กดได้ · มีปุ่มลัดแป้นพิมพ์', bar: 'แสดงค่าเป็นแถบ เช่น ระดับเสียง', icon: 'อีโมจิ สัญลักษณ์ หรือรูปภาพ', panel: 'พื้นหลังรองชิ้นอื่น' }[k]}</em>`);
        c.title = 'คลิกเพื่อวางกลางจอ หรือลากลงจอ'; c.draggable = true;
        c.addEventListener('click', () => addCtrl(k));
        c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', 'snui:' + k); e.dataTransfer.effectAllowed = 'copy'; });
        box.appendChild(c);
      });
      return;
    }
    box.classList.remove('ucomp'); $('#uListAdd').hidden = false;
    const lib = V.view === 'lib', list = lib ? doc.lib : doc.layouts;
    $('#uListTitle').textContent = lib ? 'คลังกลุ่มควบคุม UI' : 'การจัดวางอินเทอร์เฟซ';
    $('#uListAdd').title = lib ? 'สร้างกลุ่มใหม่ในคลัง' : 'เพิ่มเลย์เอาต์';
    if (!list.length) box.appendChild(el('div', 'uempty', 'ยังไม่มีกลุ่ม — กด + เพื่อสร้าง'));
    list.forEach((s) => {
      const r = el('div', 'urow' + (s.idx === V.set ? ' on' : ''), `<span class="un"></span>${!lib && s.idx === doc.cur ? '<em title="เลย์เอาต์ที่ใช้ตอนเริ่ม">เริ่มต้น</em>' : ''}<span class="uc">${ctrlsOf(s).length}</span><button class="ux" title="ลบ">×</button>`);
      r.querySelector('.un').textContent = s.name;
      r.addEventListener('click', (e) => { if (e.target.closest('.ux') || e.target.closest('input')) return; V.set = s.idx; V.sel = null; renderAll(); });
      r.addEventListener('dblclick', () => rename(r.querySelector('.un'), s));
      r.querySelector('.ux').addEventListener('click', (e) => {
        e.stopPropagation();
        if (!lib && doc.layouts.length < 2) { toast('ต้องมีอย่างน้อยหนึ่งเลย์เอาต์'); return; }
        if (ctrlsOf(s).length && !confirm(`ลบ “${s.name}” และกลุ่มควบคุม ${ctrlsOf(s).length} ชิ้นในนั้น?`)) return;
        list.splice(list.indexOf(s), 1);
        if (lib) doc.layouts.forEach((L) => { L.uses = L.uses.filter((u) => u.idx !== s.idx); });
        if (!lib && doc.cur === s.idx) doc.cur = doc.layouts[0].idx;
        if (V.set === s.idx) V.set = lib ? (doc.lib[0] || {}).idx ?? null : doc.cur;
        V.sel = null; commit(); if (lib && V.set == null) setView('layout'); else renderAll();
      });
      box.appendChild(r);
    });
  }
  function rename(span, obj) {
    const inp = el('input', 'uin'); inp.value = obj.name; span.replaceWith(inp); inp.focus(); inp.select();
    let fin = false;
    const done = (ok) => { if (fin) return; fin = true; const v = inp.value.trim(); if (ok && v) { obj.name = v; commit(); } renderAll(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
  }

  /* รายละเอียด: ต้นไม้ของชิ้นในชุดที่แก้อยู่ (เลย์เอาต์: กำหนดเอง + จากคลังกลุ่มควบคุม) */
  $('#uFind').addEventListener('input', (e) => { V.find = e.target.value.trim().toLowerCase(); renderTree(); });
  $('#uFind').addEventListener('keydown', (e) => e.stopPropagation());
  function treeItem(c, ghost) {
    const r = el('div', 'uti' + (c.idx === V.sel ? ' on' : '') + (ghost ? ' ghost' : ''), `<i class="tk">${esc(KINDS[c.kind].icon)}</i><span class="un"></span><button class="ueye" title="การมองเห็นเริ่มต้น"></button>`);
    r.querySelector('.un').textContent = c.name; r.title = `${c.name} · ดัชนี ${c.idx}`;
    const eye = r.querySelector('.ueye'); eye.classList.toggle('off', c.state0 !== 'on' || c.show === false);
    eye.innerHTML = '<svg viewBox="0 0 20 20"><path d="M2.5 10 C5 5.5 15 5.5 17.5 10 C15 14.5 5 14.5 2.5 10 Z"/><circle cx="10" cy="10" r="2.3"/></svg>';
    eye.addEventListener('click', (e) => { e.stopPropagation(); const on = !(c.state0 === 'on' && c.show !== false); c.show = true; c.state0 = on ? 'on' : 'hide'; commit(); renderAll(); });
    r.addEventListener('click', () => {
      const f = U.find(doc, c.idx);
      if (f && f.set.idx !== V.set) { V.view = isLib(f.set) ? 'lib' : 'layout'; V.set = f.set.idx; document.querySelectorAll('.utabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === V.view)); }
      V.sel = c.idx; renderAll();
    });
    r.addEventListener('dblclick', () => rename(r.querySelector('.un'), c));
    return r;
  }
  function treeGroup(key, title, items, extra) {
    const g = el('div', 'utg' + (V.open.has(key) ? ' open' : ''));
    const h = el('button', 'utgh', `<span class="larr"></span><span class="un"></span><span class="uc">${items.length}</span>`);
    h.querySelector('.un').textContent = title;
    h.addEventListener('click', () => { if (V.open.has(key)) V.open.delete(key); else V.open.add(key); g.classList.toggle('open'); });
    const b = el('div', 'utgb'); items.forEach((x) => b.appendChild(x));
    if (extra) b.appendChild(extra);
    g.append(h, b); return g;
  }
  function renderTree() {
    const box = $('#uTree'); box.innerHTML = '';
    const s = curSet(), q = V.find, hit = (c) => !q || c.name.toLowerCase().includes(q) || String(c.idx).includes(q);
    if (V.view === 'comp') { $('#uTreeTitle').textContent = 'รายละเอียดเลย์เอาต์'; }
    if (!s) return;
    if (isLib(s)) {
      $('#uTreeTitle').textContent = 'ชิ้นในกลุ่ม “' + s.name + '”';
      box.appendChild(treeGroup('g' + s.idx, s.name, s.controls.filter(hit).map((c) => treeItem(c))));
      V.open.add('g' + s.idx); box.lastChild.classList.add('open');
      return;
    }
    $('#uTreeTitle').textContent = 'รายละเอียดเลย์เอาต์';
    box.appendChild(treeGroup('own', 'กำหนดเอง', s.items.filter(hit).map((c) => treeItem(c))));
    const used = s.uses.map((u) => doc.lib.find((g) => g.idx === u.idx)).filter(Boolean);
    const libItems = used.map((g) => {
      const u = s.uses.find((x) => x.idx === g.idx);
      const sub = treeGroup('u' + g.idx, `${g.name}${u.on ? ' · เปิดตั้งแต่เริ่ม' : ''}`, g.controls.filter(hit).map((c) => treeItem(c, true)));
      sub.classList.add('sub'); return sub;
    });
    box.appendChild(treeGroup('lib', 'จากคลังกลุ่มควบคุม', libItems));
  }

  /* ---------------- จอแก้ไข ---------------- */
  const stage = $('#ustage'), canvasEl = $('#ucanvas');
  let scale = 1;
  function fitScale() {
    const [W, H] = dims(), r = canvasEl.getBoundingClientRect();
    if (V.zoom !== 'fit') return +V.zoom;
    return Math.max(0.1, Math.min((r.width - 60) / W, (r.height - 90) / H));
  }
  function layoutStage() {
    const [W, H] = dims(); scale = fitScale();
    stage.style.width = W + 'px'; stage.style.height = H + 'px';
    const r = canvasEl.getBoundingClientRect();
    const ox = Math.max(30, (r.width - W * scale) / 2), oy = Math.max(30, (r.height - 60 - H * scale) / 2);
    stage.style.transform = `translate(${ox}px, ${oy}px) scale(${scale})`;
    stage.parentElement.style.setProperty('--cw', W * scale + ox * 2 + 'px');
  }
  function renderStage() {
    if (V.mode === 'run') return;
    const [W, H] = dims(), s = curSet();
    stage.style.background = U.sceneCss(doc.bg);
    stage.innerHTML = '';
    // ฉากหลัง: เวลาแก้กลุ่มในคลัง แสดงเลย์เอาต์เริ่มต้นจาง ๆ ให้กะตำแหน่ง · เวลาแก้เลย์เอาต์ แสดงกลุ่มจากคลังที่ใช้ (จาง)
    const ghosts = isLib(s) ? (doc.layouts.find((L) => L.idx === doc.cur) || { items: [] }).items
      : s.uses.flatMap((u) => { const g = doc.lib.find((x) => x.idx === u.idx); return g ? g.controls : []; });
    ghosts.forEach((c) => stage.appendChild(ctrlEl(c, W, H, true)));
    ctrlsOf(s).forEach((c) => stage.appendChild(ctrlEl(c, W, H, false)));
    layoutStage(); drawSel();
    $('#uhint').innerHTML = `<b>${esc(s.name)}</b> · ${W} × ${H} · ลากเพื่อย้าย · ลากมุมเพื่อปรับขนาด · ลูกศร = ขยับ (Shift ×10) · Delete = ลบ · Ctrl+D = ทำสำเนา`;
  }
  function ctrlEl(c, W, H, ghost) {
    const e = el('div'); U.paint(e, c, (ghost ? 'ghost' : 'ed') + (c.state0 !== 'on' || c.show === false ? ' dimmed' : ''));
    const b = U.boxOf(c, W, H);
    Object.assign(e.style, { left: b.l + 'px', top: b.t + 'px', width: b.w + 'px', height: b.h + 'px' });
    e.dataset.idx = c.idx;
    if (!ghost) e.addEventListener('pointerdown', (ev) => startMove(ev, c));
    return e;
  }
  // กรอบเลือก + จุดจับมุม + เส้นไปจุดยึด
  function drawSel() {
    stage.querySelectorAll('.usel-box, .uanchor').forEach((x) => x.remove());
    const c = selCtrl(); if (!c || !ctrlsOf(curSet()).includes(c)) return;
    const [W, H] = dims(), b = U.boxOf(c, W, H), k = 1 / scale;
    const box = el('div', 'usel-box'); Object.assign(box.style, { left: b.l + 'px', top: b.t + 'px', width: b.w + 'px', height: b.h + 'px', '--k': k });
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
      const h = el('i', 'uh'); h.style.left = (sx < 0 ? 0 : 100) + '%'; h.style.top = (sy < 0 ? 0 : 100) + '%';
      h.style.cursor = sx * sy > 0 ? 'nwse-resize' : 'nesw-resize';
      h.addEventListener('pointerdown', (ev) => startResize(ev, c, sx, sy));
      box.appendChild(h);
    });
    const mid = el('i', 'umid'); box.appendChild(mid);
    stage.appendChild(box);
    const an = el('div', 'uanchor'); Object.assign(an.style, { left: c.ax * W + 'px', top: c.ay * H + 'px', '--k': k }); an.title = 'จุดยึด';
    stage.appendChild(an);
  }
  function drag(ev, onMove, onEnd) {
    ev.preventDefault(); ev.stopPropagation();
    const x0 = ev.clientX, y0 = ev.clientY;
    const mv = (e) => onMove((e.clientX - x0) / scale, (e.clientY - y0) / scale, e);
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); onEnd && onEnd(); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function startMove(ev, c) {
    if (ev.button !== 0) return;
    if (V.sel !== c.idx) { V.sel = c.idx; renderTree(); renderRight(); drawSel(); }
    const x0 = c.x, y0 = c.y, [W, H] = dims();
    let moved = false;
    drag(ev, (dx, dy, e) => {
      moved = true;
      let nx = Math.round(x0 + dx), ny = Math.round(y0 + dy);
      // ดูดเข้ากึ่งกลางจอ (กด Alt เพื่อไม่ดูด)
      if (!e.altKey) { const cx = c.ax * W + nx, cy = c.ay * H + ny; if (Math.abs(cx - W / 2) < 8) nx = Math.round(W / 2 - c.ax * W); if (Math.abs(cy - H / 2) < 8) ny = Math.round(H / 2 - c.ay * H); }
      c.x = nx; c.y = ny; moveEl(c); drawSel(); updXY();
    }, () => { if (moved) { commit(); renderRight(); } });
  }
  function startResize(ev, c, sx, sy) {
    const w0 = c.w, h0 = c.h, x0 = c.x, y0 = c.y;
    drag(ev, (dx, dy, e) => {
      let w = Math.max(10, Math.round(w0 + sx * dx)), h = Math.max(10, Math.round(h0 + sy * dy));
      if (e.shiftKey) { const k = Math.max(w / w0, h / h0); w = Math.round(w0 * k); h = Math.round(h0 * k); }
      c.w = w; c.h = h; c.x = Math.round(x0 + sx * (w - w0) / 2); c.y = Math.round(y0 + sy * (h - h0) / 2);
      moveEl(c, true); drawSel(); updXY();
    }, () => { commit(); renderRight(); });
  }
  function moveEl(c, repaint) {
    const e = stage.querySelector(`.uic.ed[data-idx="${c.idx}"]`); if (!e) return;
    const [W, H] = dims(), b = U.boxOf(c, W, H);
    Object.assign(e.style, { left: b.l + 'px', top: b.t + 'px', width: b.w + 'px', height: b.h + 'px' });
    if (repaint && c.auto) U.paint(e, c, 'ed');
  }
  function updXY() { const c = selCtrl(); if (!c) return; ['x', 'y', 'w', 'h'].forEach((k) => { const i = $('#uright [data-f="' + k + '"]'); if (i && document.activeElement !== i) i.value = c[k]; }); }
  canvasEl.addEventListener('pointerdown', (e) => { if (e.target.closest('.uic.ed, .uh')) return; if (V.sel) { V.sel = null; renderTree(); renderRight(); drawSel(); } });
  canvasEl.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return; e.preventDefault();
    const z = clamp((V.zoom === 'fit' ? scale : +V.zoom) * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.15, 3);
    V.zoom = String(+z.toFixed(3)); const zs = $('#uZoom');
    if (![...zs.options].some((o) => o.value === V.zoom)) { const o = el('option'); o.value = V.zoom; zs.appendChild(o); }
    [...zs.options].forEach((o) => { if (!['fit', '0.5', '0.7', '1', '1.5'].includes(o.value)) o.textContent = Math.round(+o.value * 100) + '%'; });
    zs.value = V.zoom; layoutStage(); drawSel();
  }, { passive: false });
  // ลากองค์ประกอบจากคลังลงจอ
  canvasEl.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('text/plain')) e.preventDefault(); });
  canvasEl.addEventListener('drop', (e) => {
    const t = e.dataTransfer.getData('text/plain'); if (!t.startsWith('snui:')) return; e.preventDefault();
    const r = stage.getBoundingClientRect(), [W, H] = dims();
    addCtrl(t.slice(5), { px: (e.clientX - r.left) / scale, py: (e.clientY - r.top) / scale, W, H });
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { if (V.mode === 'edit') { layoutStage(); drawSel(); } }).observe(canvasEl);

  /* ---------------- เพิ่ม / ลบ / ทำสำเนา ---------------- */
  function addCtrl(kind, at) {
    const s = curSet(); if (!s) return;
    const c = U.makeCtrl(doc, kind);
    if (at) { c.x = Math.round(at.px - c.ax * at.W); c.y = Math.round(at.py - c.ay * at.H); }
    else { const n = ctrlsOf(s).length % 6; c.x = n * 24; c.y = n * 24; }
    ctrlsOf(s).push(c); V.sel = c.idx;
    if (V.view === 'comp') { V.view = isLib(s) ? 'lib' : 'layout'; document.querySelectorAll('.utabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === V.view)); }
    V.open.add('own'); commit(); renderAll();
    toast(`เพิ่ม “${c.name}” (ดัชนี ${c.idx}) ใน “${s.name}”`);
  }
  function delSel() {
    const c = selCtrl(); if (!c) return;
    const f = U.find(doc, c.idx), arr = ctrlsOf(f.set); arr.splice(arr.indexOf(c), 1);
    V.sel = null; commit(); renderAll(); toast(`ลบ “${c.name}” แล้ว`);
  }
  function dupSel() {
    const c = selCtrl(); if (!c) return;
    const f = U.find(doc, c.idx), d = { ...clone(c), idx: doc.next++, name: c.name + ' (สำเนา)', x: c.x + 20, y: c.y + 20 };
    ctrlsOf(f.set).push(d); V.sel = d.idx; commit(); renderAll();
  }
  function saveTemplate() {
    const c = selCtrl(); if (!c) { toast('เลือกชิ้นบนจอก่อน แล้วกด “บันทึกเป็นเทมเพลต”'); return; }
    const g = { idx: doc.next++, name: nextName(c.name, doc.lib).replace(/ 1$/, ''), controls: [{ ...clone(c), idx: doc.next++ }] };
    doc.lib.push(g);
    const L = doc.layouts.find((x) => x.idx === (isLib(curSet()) ? doc.cur : V.set)); if (L && !L.uses.some((u) => u.idx === g.idx)) L.uses.push({ idx: g.idx, on: false });
    commit(); renderAll(); toast(`บันทึก “${g.name}” ลงคลังกลุ่มควบคุม UI แล้ว (ดัชนี ${g.idx}) — เปิดใช้งานด้วยโหนดกราฟ`);
  }
  $('#uDel').addEventListener('click', delSel);
  $('#uTpl').addEventListener('click', saveTemplate);
  $('#uAddCtl').addEventListener('click', (e) => {
    const old = document.querySelector('.uaddmenu'); if (old) { old.remove(); return; }
    const m = el('div', 'uaddmenu');
    Object.entries(KINDS).forEach(([k, K]) => { const b = el('button', '', `<i>${esc(K.icon)}</i>${esc(K.name)}`); b.addEventListener('click', () => { m.remove(); addCtrl(k); }); m.appendChild(b); });
    const r = e.currentTarget.getBoundingClientRect();
    Object.assign(m.style, { left: r.left + 'px', bottom: window.innerHeight - r.top + 6 + 'px', width: r.width + 'px' });
    document.body.appendChild(m);
    setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
  });

  /* ---------------- แผงขวา: คุณสมบัติ ---------------- */
  const R = $('#uright');
  const sec = (title, open = true) => { const s = el('section', 'usec' + (open ? ' open' : ''), `<button class="usech"><span class="larr"></span>${esc(title)}<i>≡</i></button><div class="usecb"></div>`); s.querySelector('.usech').addEventListener('click', () => s.classList.toggle('open')); R.appendChild(s); return s.querySelector('.usecb'); };
  const lab = (box, t, cls) => { const l = el('div', 'ulab' + (cls ? ' ' + cls : '')); l.textContent = t; box.appendChild(l); return l; };
  const live = (c) => { const e = stage.querySelector(`.uic.ed[data-idx="${c.idx}"]`); if (e) U.paint(e, c, 'ed' + (c.state0 !== 'on' || c.show === false ? ' dimmed' : '')); moveEl(c); drawSel(); };
  function numIn(box, label, get, set, opt = {}) {
    const w = el('label', 'unum' + (opt.cls ? ' ' + opt.cls : ''), `<span>${esc(label)}</span>`);
    const i = el('input'); i.type = 'number'; i.step = opt.step || 1; if (opt.min != null) i.min = opt.min; if (opt.max != null) i.max = opt.max; i.value = get();
    if (opt.f) i.dataset.f = opt.f;
    i.addEventListener('input', () => { const v = parseFloat(i.value); if (!isNaN(v)) set(opt.min != null || opt.max != null ? clamp(v, opt.min ?? -1e9, opt.max ?? 1e9) : v); });
    i.addEventListener('change', () => { commit(); renderTree(); });
    i.addEventListener('keydown', (e) => e.stopPropagation());
    w.appendChild(i); box.appendChild(w); return i;
  }
  function toggleIn(box, label, get, set) {
    const r = el('div', 'urowp'); lab(r, label);
    const t = el('button', 'usw' + (get() ? ' on' : '')); t.innerHTML = '<i></i>';
    t.addEventListener('click', () => { set(!get()); t.classList.toggle('on', !!get()); commit(); });
    r.appendChild(t); box.appendChild(r); return t;
  }
  function selectIn(box, opts, get, set) {
    const s = el('select', 'udd'); fillSel(s, opts, get());
    s.addEventListener('change', () => { set(s.value); commit(); });
    box.appendChild(s); return s;
  }
  function colorIn(box, label, c, key, akey) {
    lab(box, label);
    const r = el('div', 'ucolor');
    const sw = el('input'); sw.type = 'color'; sw.value = (c[key] || '#ffffff').slice(0, 7).toLowerCase();
    const hx = el('input', 'uhex'); hx.value = String(c[key] || '').replace('#', '').toUpperCase(); hx.maxLength = 6; hx.spellcheck = false;
    const set = (v) => { c[key] = '#' + v.toUpperCase(); live(c); };
    sw.addEventListener('input', () => { hx.value = sw.value.slice(1).toUpperCase(); set(sw.value.slice(1)); });
    sw.addEventListener('change', () => commit());
    hx.addEventListener('change', () => { const v = hx.value.replace(/[^0-9a-f]/gi, '').padEnd(6, '0').slice(0, 6); hx.value = v.toUpperCase(); sw.value = '#' + v.toLowerCase(); set(v); commit(); });
    hx.addEventListener('keydown', (e) => e.stopPropagation());
    r.append(sw, hx);
    if (akey) {
      const a = el('input', 'ualpha'); a.type = 'number'; a.min = 0; a.max = 100; a.value = c[akey] ?? 100; a.title = 'ความทึบ (%)';
      a.addEventListener('input', () => { c[akey] = clamp(+a.value || 0, 0, 100); live(c); });
      a.addEventListener('change', () => commit()); a.addEventListener('keydown', (e) => e.stopPropagation());
      r.append(a, el('span', 'upct', '%'));
    }
    box.appendChild(r);
  }
  function alignIn(box, c) {
    lab(box, 'จัดตำแหน่ง');
    const r = el('div', 'ualign');
    const H = [['left', 'M4 4 V16 M7 7 H15 M7 11 H12 M7 15 H14'], ['center', 'M10 3 V17 M5 7 H15 M7 11 H13 M6 15 H14'], ['right', 'M16 4 V16 M5 7 H13 M8 11 H13 M6 15 H13']];
    const Vv = [['top', 'M4 4 H16 M7 7 V15 M11 7 V12 M15 7 V14'], ['middle', 'M3 10 H17 M7 5 V15 M11 7 V13 M15 6 V14'], ['bottom', 'M4 16 H16 M7 5 V13 M11 8 V13 M15 6 V13']];
    const mk = (list, key) => list.forEach(([v, d]) => {
      const b = el('button', c[key] === v ? 'on' : '', `<svg viewBox="0 0 20 20"><path d="${d}"/></svg>`);
      b.title = { left: 'ชิดซ้าย', center: 'กึ่งกลาง', right: 'ชิดขวา', top: 'ชิดบน', middle: 'กึ่งกลางแนวตั้ง', bottom: 'ชิดล่าง' }[v];
      b.addEventListener('click', () => { c[key] = v; commit(); renderRight(); live(c); });
      r.appendChild(b);
    });
    mk(H, 'ha'); r.appendChild(el('i', 'ugap')); mk(Vv, 'va');
    box.appendChild(r);
  }
  function renderRight() {
    R.innerHTML = '';
    if (V.mode === 'run') return renderRunPanel();
    const c = selCtrl();
    if (!c) return renderSetPanel();
    const K = KINDS[c.kind], [W, H] = dims();
    const head = el('div', 'uhead', `<input class="uname" spellcheck="false"><button class="umore" title="ทำสำเนา (Ctrl+D)">⧉</button>`);
    const nm = head.querySelector('.uname'); nm.value = c.name;
    nm.addEventListener('change', () => { c.name = nm.value.trim() || c.name; commit(); renderTree(); });
    nm.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); });
    head.querySelector('.umore').addEventListener('click', dupSel);
    R.appendChild(head);
    const id = el('div', 'uidx', `${esc(K.name)} · ดัชนี <b>${c.idx}</b> <button title="คัดลอกดัชนี — ใช้ในโหนดกราฟ">⧉</button>`);
    id.querySelector('button').addEventListener('click', () => { try { navigator.clipboard.writeText(String(c.idx)); toast('คัดลอกดัชนี ' + c.idx + ' แล้ว'); } catch (e) { toast('ดัชนี ' + c.idx); } });
    R.appendChild(id);

    let b = sec('การแปลง');
    const g1 = el('div', 'ugrid2'); b.appendChild(g1);
    numIn(g1, 'X', () => c.x, (v) => { c.x = Math.round(v); live(c); }, { cls: 'x', f: 'x' });
    numIn(g1, 'Y', () => c.y, (v) => { c.y = Math.round(v); live(c); }, { cls: 'y', f: 'y' });
    numIn(g1, 'W', () => c.w, (v) => { c.w = Math.max(4, Math.round(v)); live(c); }, { cls: 'w', f: 'w', min: 4 });
    numIn(g1, 'H', () => c.h, (v) => { c.h = Math.max(4, Math.round(v)); live(c); }, { cls: 'w', f: 'h', min: 4 });
    lab(b, 'ประเภทจุดยึด');
    const preset = ANCHORS.find((a) => a[2] === c.ax && a[3] === c.ay);
    const anRow = el('div', 'uanrow'); b.appendChild(anRow);
    selectIn(anRow, [['custom', 'กำหนดเอง'], ...ANCHORS.map((a) => [a[0], a[1]])], () => (preset ? preset[0] : 'custom'), (v) => { const a = ANCHORS.find((x) => x[0] === v); if (a) setAnchor(c, a[2], a[3]); });
    const pick = el('div', 'upick'); pick.title = 'ตั้งค่าจุดยึด: คลิกตำแหน่งบนจอ (ตำแหน่งชิ้นบนจอไม่ขยับ)';
    ANCHORS.forEach((a) => { const d = el('button', a[2] === c.ax && a[3] === c.ay ? 'on' : ''); d.title = a[1]; d.style.left = `calc(9px + ${a[2]} * (100% - 18px))`; d.style.top = `calc(9px + ${a[3]} * (100% - 18px))`; d.addEventListener('click', () => setAnchor(c, a[2], a[3])); pick.appendChild(d); });
    anRow.appendChild(pick);
    lab(b, 'จุดยึด (0–1 ของความกว้าง/สูงจอ)');
    const g2 = el('div', 'ugrid2'); b.appendChild(g2);
    numIn(g2, 'X', () => c.ax, (v) => setAnchor(c, v, c.ay, true), { cls: 'x', step: 0.05, min: 0, max: 1 });
    numIn(g2, 'Y', () => c.ay, (v) => setAnchor(c, c.ax, v, true), { cls: 'y', step: 0.05, min: 0, max: 1 });
    const pos = el('div', 'unote'); pos.textContent = `ตำแหน่งบนจอ ${W} × ${H}: ซ้าย ${Math.round(U.boxOf(c, W, H).l)} · บน ${Math.round(U.boxOf(c, W, H).t)}`; b.appendChild(pos);

    b = sec('การมองเห็น');
    toggleIn(b, 'การมองเห็นเริ่มต้น', () => c.state0 === 'on' && c.show !== false, (v) => { c.show = true; c.state0 = v ? 'on' : 'hide'; live(c); renderTree(); });
    lab(b, 'สถานะเริ่มต้น');
    selectIn(b, STATES.map(([k, t]) => [k, t]), () => (c.show === false ? 'hide' : c.state0), (v) => { c.show = true; c.state0 = v; live(c); renderTree(); renderRight(); });
    const note = el('div', 'unote', 'เปิด = แสดงและกดได้ · ซ่อน = มองไม่เห็น แต่ปุ่มลัดแป้นพิมพ์ยังใช้ได้ · ปิด = ไม่แสดงและไม่ทำงาน — เปลี่ยนขณะทำงานด้วยโหนด “ตั้งค่าสถานะกลุ่มควบคุม UI”'); b.appendChild(note);

    b = sec({ text: 'ตั้งค่ากล่องข้อความ', button: 'ตั้งค่าปุ่ม', bar: 'ตั้งค่าแถบความคืบหน้า', icon: 'ตั้งค่าไอคอน / รูปภาพ', panel: 'ตั้งค่าแผงพื้นหลัง', slider: 'ตั้งค่าแถบเลื่อน', toggle: 'ตั้งค่าสวิตช์เปิด–ปิด' }[c.kind]);
    if (c.kind === 'slider' || c.kind === 'toggle') {
      lab(b, 'ป้ายข้อความ');
      const t = el('input', 'utext'); t.value = c.text || ''; t.spellcheck = false;
      t.addEventListener('input', () => { c.text = t.value; live(c); }); t.addEventListener('change', () => commit()); t.addEventListener('keydown', (e) => e.stopPropagation()); b.appendChild(t);
      const g = el('div', 'ugrid2'); b.appendChild(g);
      if (c.kind === 'slider') {
        numIn(g, 'ต่ำสุด', () => c.min, (v) => { c.min = v; live(c); }, { step: 'any' });
        numIn(g, 'สูงสุด', () => c.max, (v) => { c.max = v; live(c); }, { step: 'any' });
        numIn(g, 'ขั้น', () => c.step, (v) => { c.step = Math.max(0, v); live(c); }, { step: 'any', min: 0 });
        numIn(g, 'ค่าเริ่มต้น', () => c.value, (v) => { c.value = v; live(c); }, { step: 'any' });
        numIn(g, 'ทศนิยม', () => c.dec || 0, (v) => { c.dec = clamp(Math.round(v), 0, 6); live(c); }, { min: 0, max: 6 });
        const uw = el('label', 'unum', '<span>หน่วย</span>'), ui = el('input'); ui.value = c.unit || ''; ui.placeholder = 'เช่น Hz';
        ui.addEventListener('keydown', (e) => e.stopPropagation()); ui.addEventListener('change', () => { c.unit = ui.value.trim(); live(c); commit(); });
        uw.appendChild(ui); g.appendChild(uw);
        colorIn(b, 'สีแถบ', c, 'fill'); colorIn(b, 'สีปุ่มเลื่อน', c, 'knob');
        toggleIn(b, 'แสดงตัวเลข', () => !!c.showText, (v) => { c.showText = v; live(c); });
      } else {
        toggleIn(b, 'เริ่มต้นเป็น “เปิด”', () => !!+c.value, (v) => { c.value = v ? 1 : 0; live(c); });
        const kw = el('label', 'unum', '<span>ปุ่มลัด</span>'), ki = el('input'); ki.maxLength = 1; ki.value = c.key || ''; ki.placeholder = '—'; ki.title = 'แป้นพิมพ์ 1 ตัว — กดแล้วสลับเปิด/ปิด';
        ki.addEventListener('keydown', (e) => e.stopPropagation()); ki.addEventListener('change', () => { c.key = ki.value.trim().toUpperCase(); ki.value = c.key; live(c); commit(); });
        kw.appendChild(ki); g.appendChild(kw);
        colorIn(b, 'สีตอนเปิด', c, 'on'); colorIn(b, 'สีตอนปิด', c, 'off');
      }
      lab(b, 'ขนาดตัวอักษร');
      selectIn(b, sizes([12, 14, 16, 18, 20, 24, 28, 32], c.size), () => String(c.size), (v) => { c.size = +v; live(c); });
      colorIn(b, 'สีข้อความ', c, 'color', 'alpha');
      colorIn(b, 'สีพื้นหลัง', c, 'bg', 'bgA');
      numIn(b, 'มุมโค้ง', () => c.radius || 0, (v) => { c.radius = Math.max(0, v); live(c); }, { min: 0 });
      b.appendChild(el('div', 'unote', c.kind === 'slider'
        ? 'ผู้ใช้ลากบนจอ → โหนด “เมื่อค่าบนจอ UI เปลี่ยน” ได้ค่าใหม่ · หรือใช้โหนด “รับค่าจากจอ UI” ต่อเข้าช่องความถี่/ความดังตรง ๆ · ตั้งค่าจากกราฟด้วย “ตั้งข้อความ / ค่า…” โหมดค่า'
        : 'กดบนจอ (หรือปุ่มลัด) → ค่า 1 = เปิด / 0 = ปิด ส่งไปที่โหนด “เมื่อค่าบนจอ UI เปลี่ยน” · อ่านตลอดเวลาด้วย “รับค่าจากจอ UI”'));
    } else if (c.kind === 'text' || c.kind === 'button') {
      lab(b, 'ขนาดตัวอักษร');
      selectIn(b, sizes([10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 72], c.size), () => String(c.size), (v) => { c.size = +v; live(c); });
      toggleIn(b, 'ขนาดตัวอักษรปรับอัตโนมัติ', () => !!c.auto, (v) => { c.auto = v; live(c); });
      colorIn(b, 'สีข้อความ', c, 'color', 'alpha');
      colorIn(b, 'สีพื้นหลัง', c, 'bg', 'bgA');
      toggleIn(b, 'เปิดใช้งานเส้นขอบข้อความ', () => !!c.outline, (v) => { c.outline = v; live(c); });
      colorIn(b, 'สีเส้นขอบ', c, 'oc', 'oa');
      alignIn(b, c);
      if (c.kind === 'button') {
        const g = el('div', 'ugrid2'); b.appendChild(g);
        const kw = el('label', 'unum', '<span>ปุ่มลัด</span>'); const ki = el('input'); ki.maxLength = 1; ki.value = c.key || ''; ki.placeholder = '—'; ki.title = 'แป้นพิมพ์ 1 ตัว เช่น E (กดแล้วเหมือนคลิกปุ่ม)';
        ki.addEventListener('keydown', (e) => e.stopPropagation());
        ki.addEventListener('change', () => { c.key = ki.value.trim().toUpperCase(); ki.value = c.key; live(c); commit(); });
        kw.appendChild(ki); g.appendChild(kw);
        numIn(g, 'มุมโค้ง', () => c.radius || 0, (v) => { c.radius = Math.max(0, v); live(c); }, { min: 0 });
      }
      lab(b, 'เนื้อหาข้อความ');
      const ta = el('textarea', 'uta'); ta.value = c.text || ''; ta.placeholder = 'เนื้อหาข้อความ'; ta.spellcheck = false;
      ta.addEventListener('input', () => { c.text = ta.value; live(c); });
      ta.addEventListener('change', () => commit()); ta.addEventListener('keydown', (e) => e.stopPropagation());
      b.appendChild(ta);
      const tip = el('div', 'unote', 'เปลี่ยนข้อความขณะทำงานด้วยโหนด “ตั้งข้อความ / ค่าของกลุ่มควบคุม UI” — ใส่ {x} แทนค่าจากกราฟ เช่น “ความถี่ {x} Hz”'); b.appendChild(tip);
    } else if (c.kind === 'bar') {
      const g = el('div', 'ugrid2'); b.appendChild(g);
      numIn(g, 'ค่า', () => c.value, (v) => { c.value = v; live(c); }, { step: 'any' });
      numIn(g, 'สูงสุด', () => c.max, (v) => { c.max = v || 1; live(c); }, { step: 'any' });
      colorIn(b, 'สีแถบ', c, 'fill');
      colorIn(b, 'สีพื้นหลัง', c, 'bg', 'bgA');
      toggleIn(b, 'แสดงตัวเลข', () => !!c.showText, (v) => { c.showText = v; live(c); });
      numIn(b, 'มุมโค้ง', () => c.radius || 0, (v) => { c.radius = Math.max(0, v); live(c); }, { min: 0 });
    } else if (c.kind === 'icon') {
      lab(b, 'สัญลักษณ์ / อีโมจิ');
      const t = el('input', 'utext'); t.value = c.text || ''; t.addEventListener('input', () => { c.text = t.value; live(c); }); t.addEventListener('change', () => commit()); t.addEventListener('keydown', (e) => e.stopPropagation()); b.appendChild(t);
      lab(b, 'รูปภาพ (แทนสัญลักษณ์)');
      const row = el('div', 'uimg'), pickB = el('button', '', '📂 เลือกรูป…'), clr = el('button', '', 'ล้างรูป'), fin = el('input'); fin.type = 'file'; fin.accept = 'image/*'; fin.hidden = true;
      pickB.addEventListener('click', () => fin.click());
      clr.addEventListener('click', () => { c.src = ''; live(c); commit(); });
      fin.addEventListener('change', () => {
        const f = fin.files[0]; if (!f) return;
        if (f.size > 400 * 1024) { toast('รูปใหญ่เกิน 400 KB — ย่อรูปก่อน (รูปถูกเก็บในไฟล์โปรเจกต์)'); return; }
        const rd = new FileReader(); rd.onload = () => { c.src = rd.result; live(c); commit(); }; rd.readAsDataURL(f);
      });
      row.append(pickB, clr, fin); b.appendChild(row);
      lab(b, 'ขนาดสัญลักษณ์');
      selectIn(b, sizes([24, 32, 40, 48, 56, 64, 80, 96, 128], c.size), () => String(c.size), (v) => { c.size = +v; live(c); });
      colorIn(b, 'สีสัญลักษณ์', c, 'color', 'alpha');
      colorIn(b, 'สีพื้นหลัง', c, 'bg', 'bgA');
      numIn(b, 'มุมโค้ง', () => c.radius || 0, (v) => { c.radius = Math.max(0, v); live(c); }, { min: 0 });
    } else {
      colorIn(b, 'สีพื้นหลัง', c, 'bg', 'bgA');
      toggleIn(b, 'เส้นขอบ', () => !!c.outline, (v) => { c.outline = v; live(c); });
      colorIn(b, 'สีเส้นขอบ', c, 'oc', 'oa');
      numIn(b, 'มุมโค้ง', () => c.radius || 0, (v) => { c.radius = Math.max(0, v); live(c); }, { min: 0 });
    }
  }
  const sizes = (list, cur) => [...new Set([...list, +cur || list[0]])].sort((a, b) => a - b).map((x) => [String(x), String(x)]);
  function setAnchor(c, ax, ay, keepNum) {
    // เปลี่ยนจุดยึดโดยตำแหน่งบนจอไม่ขยับ
    const [W, H] = dims(), cx = c.ax * W + c.x, cy = c.ay * H + c.y;
    c.ax = clamp(+ax, 0, 1); c.ay = clamp(+ay, 0, 1);
    c.x = Math.round(cx - c.ax * W); c.y = Math.round(cy - c.ay * H);
    live(c); if (!keepNum) { commit(); renderRight(); } else updXY();
  }
  // ไม่ได้เลือกชิ้นใด → คุณสมบัติของเลย์เอาต์ / กลุ่มในคลัง
  function renderSetPanel() {
    const s = curSet(); if (!s) return;
    const lib = isLib(s);
    const head = el('div', 'uhead', '<input class="uname" spellcheck="false">');
    const nm = head.querySelector('.uname'); nm.value = s.name;
    nm.addEventListener('change', () => { s.name = nm.value.trim() || s.name; commit(); renderList(); renderTree(); });
    nm.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') nm.blur(); });
    R.appendChild(head);
    const id = el('div', 'uidx', `${lib ? 'กลุ่มในคลังกลุ่มควบคุม UI' : 'เลย์เอาต์'} · ดัชนีชุด <b>${s.idx}</b> <button title="คัดลอกดัชนี">⧉</button>`);
    id.querySelector('button').addEventListener('click', () => { try { navigator.clipboard.writeText(String(s.idx)); toast('คัดลอกดัชนี ' + s.idx + ' แล้ว'); } catch (e) {} });
    R.appendChild(id);
    if (!lib) {
      let b = sec('การตั้งค่าเลย์เอาต์');
      toggleIn(b, 'ใช้เป็นเลย์เอาต์เริ่มต้น', () => doc.cur === s.idx, (v) => { if (v) doc.cur = s.idx; renderList(); });
      b = sec('กลุ่มจากคลังที่ใช้ในเลย์เอาต์นี้');
      if (!doc.lib.length) b.appendChild(el('div', 'unote', 'ยังไม่มีกลุ่มในคลัง — สร้างที่แท็บ “คลังกลุ่มควบคุม UI” หรือเลือกชิ้นบนจอแล้วกด “บันทึกเป็นเทมเพลต”'));
      doc.lib.forEach((g) => {
        const u = s.uses.find((x) => x.idx === g.idx);
        const r = el('div', 'uuse', `<label><input type="checkbox"${u ? ' checked' : ''}> <span></span></label><label class="uon${u ? '' : ' dis'}"><input type="checkbox"${u && u.on ? ' checked' : ''}${u ? '' : ' disabled'}> เปิดตั้งแต่เริ่ม</label>`);
        r.querySelector('span').textContent = `${g.name} (${g.idx})`;
        const [a, o] = r.querySelectorAll('input');
        a.addEventListener('change', () => { if (a.checked) s.uses.push({ idx: g.idx, on: false }); else s.uses = s.uses.filter((x) => x.idx !== g.idx); commit(); renderAll(); });
        o.addEventListener('change', () => { const uu = s.uses.find((x) => x.idx === g.idx); if (uu) uu.on = o.checked; commit(); renderTree(); });
        b.appendChild(r);
      });
      b.appendChild(el('div', 'unote', 'กลุ่มในคลังจะไม่แสดงจนกว่าโหนด “เปิดใช้งานกลุ่มควบคุม UI ในไลบรารีกลุ่มควบคุม” ทำงาน (หรือติ๊ก “เปิดตั้งแต่เริ่ม”) — โหนด “ลบกลุ่มควบคุม UI ออกจากไลบรารีกลุ่มควบคุม” นำออกจากจอ'));
    } else {
      const b = sec('การใช้งาน');
      b.appendChild(el('div', 'unote', `ชิ้นในกลุ่มนี้: ${s.controls.length} ชิ้น · ตำแหน่งยึดกับจอเหมือนชิ้นในเลย์เอาต์ (เลย์เอาต์เริ่มต้นแสดงจาง ๆ เป็นฉากหลัง)`));
      const inL = doc.layouts.filter((L) => L.uses.some((u) => u.idx === s.idx)).map((L) => L.name);
      b.appendChild(el('div', 'unote', inL.length ? 'ใช้ในเลย์เอาต์: ' + esc(inL.join(', ')) : 'ยังไม่ได้ใช้ในเลย์เอาต์ใด — โหนด “เปิดใช้งาน…” จะเพิ่มลงจอปัจจุบันให้เอง'));
    }
    const b2 = sec('จอ');
    lab(b2, 'สัดส่วนจอ');
    selectIn(b2, Object.keys(ASPECTS).map((k) => [k, `${k} · ${ASPECTS[k][0]} × ${ASPECTS[k][1]}`]), () => doc.aspect, (v) => { doc.aspect = v; $('#uAspect').value = v; renderStage(); });
    b2.appendChild(el('div', 'unote', 'คลิกชิ้นบนจอเพื่อแก้คุณสมบัติ · ใช้จุดยึดเพื่อให้ชิ้นอยู่มุมเดิมเมื่อเปลี่ยนสัดส่วนจอ'));
  }

  /* ---------------- โหมดทดลองใช้ ---------------- */
  let scr = null;
  function runScreen() {
    if (!scr) scr = U.screen($('#urun'), { onPress: (i, s) => { if (SH) SH.uiPress(i, s); }, onInput: (i, s, v, f) => { if (SH && SH.uiInput) SH.uiInput(i, s, v, f); } });
    const d = SH && SH.uiDoc ? SH.uiDoc() : doc, rt = SH && SH.uiRt ? SH.uiRt() : U.initRt(doc);
    scr.update(d, rt);
  }
  function renderRunPanel() {
    const d = SH && SH.uiDoc ? SH.uiDoc() : doc, rt = SH && SH.uiRt ? SH.uiRt() : null;
    R.appendChild(el('div', 'uhead', '<b class="utitle">สถานะขณะทำงาน</b>'));
    R.appendChild(el('div', 'unote pad', 'คลิกปุ่มบนจอ (หรือกดปุ่มลัด) → โหนด “เมื่อกลุ่มควบคุม UI เกิดผล” ในทุกไฟล์กราฟทำงาน · เปลี่ยนสถานะด้านล่างเพื่อทดสอบเองได้'));
    if (!rt) return;
    let b = sec('เลย์เอาต์ที่แสดง');
    selectIn(b, d.layouts.map((L) => [String(L.idx), `${L.name} (${L.idx})`]), () => String(rt.layout), (v) => { SH.uiLayout(+v); });
    b = sec('คลังกลุ่มควบคุม UI');
    if (!d.lib.length) b.appendChild(el('div', 'unote', 'ไม่มีกลุ่มในคลัง'));
    d.lib.forEach((g) => {
      const r = el('div', 'urt', `<span class="un"></span><button class="usw${rt.act[g.idx] ? ' on' : ''}" title="เปิดใช้งาน / นำออกจากจอ"><i></i></button>`);
      r.querySelector('.un').textContent = g.name; r.title = 'ดัชนี ' + g.idx;
      r.querySelector('button').addEventListener('click', () => SH.uiActivate(g.idx, !rt.act[g.idx]));
      b.appendChild(r);
    });
    b = sec('สถานะของกลุ่มควบคุม UI');
    U.liveList(d, rt).forEach(({ c, st }) => {
      const r = el('div', 'urt', `<i class="tk">${esc(KINDS[c.kind].icon)}</i><span class="un"></span>`);
      r.querySelector('.un').textContent = c.name; r.title = `ดัชนี ${c.idx} · สถานะจริง: ${STATE_SHORT[st]}`;
      const s = el('select', 'udd sm'); fillSel(s, STATES.map(([k]) => [k, STATE_SHORT[k]]), rt.st[c.idx] || 'on');
      s.addEventListener('change', () => SH.uiSet(c.idx, s.value));
      r.appendChild(s); b.appendChild(r);
    });
  }

  /* ---------------- แป้นพิมพ์ ---------------- */
  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') { e.preventDefault(); restore(hist.idx + (e.shiftKey ? 1 : -1)); return; }
    if (mod && k === 'y') { e.preventDefault(); restore(hist.idx + 1); return; }
    if (mod && k === 's') { e.preventDefault(); exportUi(); return; }
    if (mod && k === 'o') { e.preventDefault(); openPicker(); return; }
    if (V.mode === 'run') { if (!mod && k.length === 1 && SH && SH.uiKey && SH.uiKey(k)) e.preventDefault(); return; }
    if (mod && k === 'd') { e.preventDefault(); dupSel(); return; }
    const c = selCtrl(); if (!c) return;
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); delSel(); return; }
    if (k === 'escape') { V.sel = null; renderAll(); return; }
    const st = e.shiftKey ? 10 : 1, mv = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k];
    if (mv) { e.preventDefault(); c.x += mv[0]; c.y += mv[1]; moveEl(c); drawSel(); updXY(); clearTimeout(V.nudgeT); V.nudgeT = setTimeout(commit, 400); }
  });

  /* ---------------- รับการเปลี่ยนแปลงจากตัวจัดการแท็บ ---------------- */
  window.SN_onUi = (what, data) => {
    if (V.mode !== 'run') return;
    if (what === 'press') { if (scr) scr.flash(data.ctrl); return; }
    runScreen(); renderRight();
  };
  function renderAll() { renderList(); renderTree(); renderStage(); renderRight(); }
  window.SoundNode = {
    serialize: () => clone(doc), isDirty: () => false, markClean() {}, exportFile: exportUi, openPicker, toast,
    wake() { renderTabs(); if (V.mode === 'run') runScreen(); else requestAnimationFrame(() => { layoutStage(); drawSel(); }); },
    shutdown() { flushSave(); }, flush() { flushSave(); },
  };
  window.addEventListener('beforeunload', flushSave);

  setView('layout'); updUndo(); renderTabs();
  if (SH && SH.uiChanged) SH.uiChanged(doc);       // ให้ทุกไฟล์กราฟรู้จักนิยามล่าสุด
  requestAnimationFrame(() => renderStage());
})();
