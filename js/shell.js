/* SoundNode — ตัวจัดการแท็บและโปรเจกต์
 * แต่ละไฟล์ (แท็บ) ทำงานในกรอบ iframe ของตัวเอง → รันหลายไฟล์พร้อมกันได้ เสียงแยกกัน
 * index.html (ไม่มี ?embed=) = ตัวจัดการ · index.html?embed=<id> = ตัวแก้ไขกราฟหนึ่งไฟล์
 * โปรเจกต์ = ทุกแท็บ + ไฟล์เสียงที่ใช้ รวมเป็นไฟล์ .snproj ไฟล์เดียว (รูปแบบไฟล์: js/snfile.js)
 */
(() => {
  'use strict';
  const QS = new URLSearchParams(location.search);
  if (QS.has('embed')) return;                  // อยู่ในกรอบ → เป็นตัวแก้ไขกราฟตามปกติ
  window.SN_IS_SHELL = true;

  const TABS_KEY = 'soundnode.tabs', DOC = (id) => 'soundnode.doc.' + id;
  const PRESETS = window.SN_PRESETS || [];
  const BLANK = () => ({ app: 'SoundNode', v: 4, preset: null, vars: [], nodes: [], conns: [] });
  const newId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const S = { list: [], cur: null, project: 'โปรเจกต์ของฉัน', frames: new Map(), live: new Map(), signals: [], macros: [] };

  /* ---------- โหลดแท็บที่เปิดค้างไว้ (ย้ายข้อมูลจากรุ่นก่อนให้อัตโนมัติ) ---------- */
  const saved = ls.get(TABS_KEY);
  if (saved && Array.isArray(saved.list) && saved.list.length) {
    S.list = saved.list.map((d) => ({ id: d.id, kind: d.kind === 'ui' || d.kind === 'macro' ? d.kind : 'graph', name: d.name || 'ไฟล์', named: !!d.named, ...(d.kind === 'macro' ? { mid: d.mid } : {}) }));
    S.cur = saved.cur; if (saved.project) S.project = saved.project;
    if (Array.isArray(saved.signals)) S.signals = saved.signals;
    if (Array.isArray(saved.macros)) S.macros = saved.macros;
    S.list = S.list.filter((d) => d.kind !== 'macro' || S.macros.some((m) => m.uid === d.mid));
    if (!S.list.length) { const id = newId(); S.list.push({ id, name: 'ไฟล์ใหม่ 1', named: false, kind: 'graph' }); S.cur = id; }
  } else {
    const ls0 = ls.get('soundnode.signals'); if (Array.isArray(ls0)) S.signals = ls0;
    const old = ls.get('soundnode.docs');            // รุ่นที่มีแท็บแต่ทำงานทีละไฟล์
    if (old && Array.isArray(old.list) && old.list.length) {
      old.list.forEach((d) => { const id = newId() + S.list.length; if (d.data) ls.set(DOC(id), d.data); S.list.push({ id, name: d.name || 'ไฟล์', named: !!d.named }); });
      S.cur = S.list[clamp(old.cur | 0, 0, S.list.length - 1)].id;
    } else {
      const v4 = ls.get('soundnode.v4'), id = newId();  // รุ่นแรก: กราฟเดียว
      if (v4 && Array.isArray(v4.nodes) && v4.nodes.length) ls.set(DOC(id), v4);
      S.list.push({ id, name: (PRESETS[0] && PRESETS[0].title) || 'ไฟล์ใหม่ 1', named: false }); S.cur = id;
    }
  }
  if (!S.list.some((d) => d.id === S.cur)) S.cur = S.list[0].id;
  const persist = () => ls.set(TABS_KEY, { cur: S.cur, project: S.project, list: S.list, signals: S.signals, macros: S.macros });
  persist();

  /* ---------- หน้าจอ: กรอบของแต่ละแท็บซ้อนกัน แสดงทีละกรอบ (กรอบที่ซ่อนยังทำงานต่อ) ---------- */
  document.body.innerHTML = '';
  document.body.className = 'shell';
  const host = document.createElement('div'); host.id = 'shell'; document.body.appendChild(host);
  const byId = (id) => S.list.find((d) => d.id === id);
  let firstPreset = QS.get('preset');                // ลิงก์ ?preset= ใช้กับแท็บแรกที่เปิดเท่านั้น
  function frameFor(id) {
    let f = S.frames.get(id); if (f) return f;
    f = document.createElement('iframe');
    f.allow = 'autoplay; microphone';
    f.title = (byId(id) || {}).name || 'SoundNode';
    // ไฟล์กราฟ → index.html · ไฟล์ “การจัดการ กลุ่มควบคุม UI” → ui.html
    f.src = location.pathname.replace(/[^/]*$/, (byId(id) || {}).kind === 'ui' ? 'ui.html' : 'index.html') + '?embed=' + encodeURIComponent(id) + (firstPreset ? '&preset=' + encodeURIComponent(firstPreset) : '');
    firstPreset = null;
    f.addEventListener('load', () => { f._loaded = true; checkFrame(id, f); if (id === S.cur) focusCur(); renderAll(); });
    host.appendChild(f); S.frames.set(id, f);
    return f;
  }
  /* กรอบเปิดไม่ขึ้น (ไม่พบ ui.html / เปิดแบบ file:// / แคชเก่า) → แสดงคำอธิบายแทนหน้าว่าง */
  function checkFrame(id, f) {
    const old = document.getElementById('fwarn'); if (old) old.remove();
    let ok = false, why = '';
    try { const w = f.contentWindow; ok = !!(w && w.SoundNode); if (!ok) why = 'missing'; } catch (e) { why = 'blocked'; }
    if (ok || id !== S.cur) return;
    const d = byId(id) || {}, ui = d.kind === 'ui';
    const box = document.createElement('div'); box.id = 'fwarn';
    box.innerHTML = `<div><b>เปิด “${String(d.name || 'ไฟล์').replace(/[<>&]/g, '')}” ไม่ได้</b>
      <p>${why === 'blocked'
        ? 'เบราว์เซอร์ไม่อนุญาตให้แท็บคุยกันเมื่อเปิดไฟล์แบบ file:// — เปิดผ่านเซิร์ฟเวอร์ในเครื่อง เช่น <code>python -m http.server 5173</code> แล้วเข้า http://localhost:5173 หรือใช้เว็บที่อัปโหลดแล้ว'
        : `ไม่พบหน้า <code>${ui ? 'ui.html' : 'index.html'}</code> หรือสคริปต์ที่ต้องใช้ — ตรวจว่าอัปโหลดไฟล์ครบ${ui ? ' (ui.html, css/ui.css, js/ui-runtime.js, js/ui-editor.js)' : ''} แล้วกด Ctrl+F5 เพื่อล้างแคช`}</p>
      <button>ลองใหม่</button></div>`;
    box.querySelector('button').addEventListener('click', () => { box.remove(); f.src = f.src; });
    document.body.appendChild(box);
  }
  const win = (id) => { try { const f = S.frames.get(id); return f && f.contentWindow; } catch (e) { return null; } };
  const app = (id) => { const w = win(id); return w && w.SoundNode; };
  function focusCur() { const w = win(S.cur); try { w && w.focus(); } catch (e) {} }
  function renderAll() {
    for (const id of S.frames.keys()) { try { const w = win(id); w && w.SN_renderTabs && w.SN_renderTabs(); } catch (e) {} }
    const d = byId(S.cur); document.title = (d ? d.name + ' — ' : '') + 'SoundNode';
  }
  function show(id) {
    if (!byId(id)) return;
    S.cur = id; const fr = frameFor(id);
    const wbox = document.getElementById('fwarn'); if (wbox) wbox.remove();
    if (fr._loaded) checkFrame(id, fr);              // กรอบที่โหลดแล้ว: ตรวจซ้ำตอนสลับมา (กรอบใหม่ตรวจตอนโหลดเสร็จ)
    for (const [k, f] of S.frames) f.classList.toggle('on', k === id);
    persist(); renderAll(); focusCur();
    const a = app(id); if (a && a.wake) a.wake();
  }
  function shut(id) {
    const f = S.frames.get(id); if (!f) return;
    try { const a = app(id); a && a.shutdown && a.shutdown(); } catch (e) {}
    f.remove(); S.frames.delete(id); S.live.delete(id);
  }
  /* ---------- กลุ่มควบคุม UI ---------- */
  const UIK = window.SN_UI;
  const UI = { doc: null, rt: null };
  const uiTab = () => S.list.find((d) => d.kind === 'ui');
  function uiDocNow() { const t = uiTab(); if (!t) return null; if (!UI.doc) UI.doc = UIK.normDoc(ls.get(DOC(t.id))); return UI.doc; }
  function uiRtNow() { const d = uiDocNow(); if (!d) return null; if (!UI.rt) UI.rt = UIK.initRt(d); return UI.rt; }
  function uiNotify(what, data) { for (const id of S.frames.keys()) { try { const w = win(id); w && w.SN_onUi && w.SN_onUi(what, data); } catch (e) {} } }
  function macroNotify(fromId) { for (const id of S.frames.keys()) { if (id === fromId) continue; try { const w = win(id); w && w.SN_onMacros && w.SN_onMacros(); } catch (e) {} } }
  function nextName(base) { let k = 1; while (S.list.some((d) => d.name === base + ' ' + k)) k++; return base + ' ' + k; }

  /* ---------- ฐานข้อมูลไฟล์เสียง (ที่เดียวกับ AudioStore ใน nodes.js) ---------- */
  const idb = () => new Promise((res) => {
    try { const r = indexedDB.open('soundnode.audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
  });
  const idbDo = async (mode, fn) => { const d = await idb(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = () => res(null); } catch (e) { res(null); } }); };
  const toDataURL = (bytes) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(new Blob([bytes])); });


  /* ---------- ส่วนที่กรอบแต่ละแท็บเรียกใช้ ---------- */
  window.SN_SHELL = {
    tabs: () => S.list.map((d) => ({ id: d.id, kind: d.kind || 'graph', name: d.name, named: d.named, cur: d.id === S.cur, loaded: S.frames.has(d.id), live: !!S.live.get(d.id) })),
    get: (id) => byId(id),
    get project() { return S.project; },
    /* สัญญาณของโปรเจกต์: นิยามเก็บที่นี่ที่เดียว ทุกกรอบอ่านร่วมกัน · ส่งสัญญาณ = กระจายไปทุกไฟล์ที่เปิดอยู่ */
    signals: () => S.signals,
    setSignals(list, renames) {
      S.signals = JSON.parse(JSON.stringify(list)); persist();
      for (const id of S.frames.keys()) { try { const a = app(id); a && a.onSignals && a.onSignals(renames ? JSON.parse(JSON.stringify(renames)) : null); } catch (e) {} }
    },
    broadcast(fromId, name, vals) {
      let k = 0; const from = (byId(fromId) || {}).name;
      for (const id of S.frames.keys()) {
        if (id === fromId) continue;
        try { const a = app(id); if (a && a.receiveSignal) { a.receiveSignal(name, JSON.parse(JSON.stringify(vals)), from); k++; } } catch (e) {}
      }
      return k;
    },
    report(id, live) { if (S.live.get(id) === live) return; S.live.set(id, live); renderAll(); },
    switchTo(id) { if (id !== S.cur) show(id); },
    newDoc(name, data, kind) {
      const id = newId();
      ls.set(DOC(id), data || BLANK());
      S.list.push({ id, kind: kind === 'ui' ? 'ui' : 'graph', name: name || nextName('ไฟล์ใหม่'), named: !!name });
      show(id);
      return id;
    },
    // ไฟล์ “การจัดการ กลุ่มควบคุม UI” มีได้ไฟล์เดียวต่อโปรเจกต์ (ทุกไฟล์กราฟควบคุมหน้าจอเดียวกัน)
    newUiDoc() {
      const t = uiTab(); if (t) { show(t.id); return t.id; }
      UI.doc = null; UI.rt = null;
      return window.SN_SHELL.newDoc('การจัดการ กลุ่มควบคุม UI', UIK.blankDoc(), 'ui');
    },

    /* ---------- กลุ่มควบคุม UI: นิยาม (จากไฟล์ UI) + สถานะขณะทำงาน (ใช้ร่วมกันทุกไฟล์) ---------- */
    uiDoc: () => uiDocNow(),
    uiRt: () => uiRtNow(),
    uiChanged(doc) {                                  // หน้าแก้ไข UI บันทึก → อัปเดตทุกจอ/โหนด
      const t = uiTab(); if (!t) return;
      UI.doc = UIK.normDoc(JSON.parse(JSON.stringify(doc))); ls.set(DOC(t.id), UI.doc);
      if (UI.rt) UIK.syncRt(UI.doc, UI.rt);
      uiNotify('doc');
    },
    uiPress(idx, setIdx) {                            // กดปุ่มบนจอ UI → อีเวนต์ “เมื่อกลุ่มควบคุม UI เกิดผล” ในทุกไฟล์กราฟ
      const data = { ctrl: +idx, set: +setIdx || 0 };
      for (const id of S.frames.keys()) { try { const a = app(id); if (a && a.receiveUi) a.receiveUi(data); } catch (e) {} }
      uiNotify('press', data);
    },
    uiKey(key) {                                      // ปุ่มลัดแป้นพิมพ์ของปุ่มบนจอ (ทำงานแม้สถานะ “ซ่อน”)
      const d = uiDocNow(), rt = uiRtNow(); if (!d || !rt || !key) return false;
      const k = String(key).toUpperCase(); let hit = false;
      UIK.liveList(d, rt).forEach(({ c, set, st }) => {
        if (st === 'off' || !c.key || String(c.key).toUpperCase() !== k) return;
        if (c.kind === 'button') { hit = true; window.SN_SHELL.uiPress(c.idx, set.idx); }
        else if (c.kind === 'toggle') { hit = true; window.SN_SHELL.uiInput(c.idx, set.idx, UIK.valueOf(c, rt) ? 0 : 1, true); }
      });
      return hit;
    },
    // ผู้ใช้ลากแถบเลื่อน / กดสวิตช์บนจอ → เก็บค่า + อีเวนต์ “เมื่อค่าบนจอ UI เปลี่ยน” ในทุกไฟล์กราฟ
    uiInput(idx, setIdx, v, fin) {
      const rt = uiRtNow(); if (!rt) return;
      rt.val[+idx] = +v || 0;
      const data = { ctrl: +idx, set: +setIdx || 0, value: +v || 0, input: true, fin: !!fin };
      for (const id of S.frames.keys()) { try { const a = app(id); if (a && a.receiveUi) a.receiveUi(data); } catch (e) {} }
      uiNotify('rt');
    },
    uiSet(idx, st) { const d = uiDocNow(), rt = uiRtNow(); if (!d || !UIK.find(d, idx)) return false; rt.st[+idx] = st; uiNotify('rt'); return true; },
    uiActivate(idx, on) { const d = uiDocNow(), rt = uiRtNow(), f = d && UIK.find(d, idx); if (!f || !f.lib || f.c) return false; rt.act[+idx] = !!on; uiNotify('rt'); return true; },
    uiText(idx, txt) { const d = uiDocNow(), rt = uiRtNow(), f = d && UIK.find(d, idx); if (!f || !f.c) return false; rt.txt[+idx] = String(txt); uiNotify('rt'); return true; },
    uiValue(idx, v) { const d = uiDocNow(), rt = uiRtNow(), f = d && UIK.find(d, idx); if (!f || !f.c) return false; rt.val[+idx] = +v || 0; uiNotify('rt'); return true; },
    uiLayout(idx) { const d = uiDocNow(), rt = uiRtNow(); if (!d || !d.layouts.some((L) => L.idx === +idx)) return false; rt.layout = +idx; rt.act = {}; UIK.syncRt(d, rt); uiNotify('rt'); return true; },
    uiReset() { const d = uiDocNow(); UI.rt = d ? UIK.initRt(d) : null; uiNotify('rt'); },

    /* ---------- จุดเชื่อมผสม: นิยามของโปรเจกต์ (ใช้ได้ทุกไฟล์) · แก้กราฟข้างในในแท็บ “ตัวจัดการจุดเชื่อม” ---------- */
    load(id) {
      const d = byId(id); if (!d) return null;
      if (d.kind === 'macro') { const m = S.macros.find((x) => x.uid === d.mid); return m ? JSON.parse(JSON.stringify({ ...m.graph, macro: m.uid })) : null; }
      return ls.get(DOC(id));
    },
    macros: () => JSON.parse(JSON.stringify(S.macros)),
    macro: (uid) => { const m = S.macros.find((x) => x.uid === uid); return m ? JSON.parse(JSON.stringify(m)) : null; },
    // บันทึกนิยาม (ข้อต่อ ชื่อ หรือกราฟข้างใน) → ทุกกรอบลงทะเบียนใหม่ · fromId = กรอบที่ส่งมา (ไม่ต้องแจ้งกลับ)
    setMacro(m, fromId) {
      if (!m || !m.uid) return false;
      m = JSON.parse(JSON.stringify(m));
      const i = S.macros.findIndex((x) => x.uid === m.uid);
      if (i < 0) S.macros.push(m); else S.macros[i] = m;
      S.list.forEach((d) => { if (d.kind === 'macro' && d.mid === m.uid && d.name !== m.name) { d.name = m.name; const f = S.frames.get(d.id); if (f) f.title = m.name; } });
      persist(); macroNotify(fromId); renderAll();
      return true;
    },
    // นิยามที่ติดมากับไฟล์ .snode / การทดลองสำเร็จรูป → เพิ่มเฉพาะที่โปรเจกต์ยังไม่มี
    addMacros(list) {
      let k = 0;
      (list || []).forEach((m) => { if (m && m.uid && !S.macros.some((x) => x.uid === m.uid)) { S.macros.push(JSON.parse(JSON.stringify(m))); k++; } });
      if (k) { persist(); macroNotify(); }
      return k;
    },
    removeMacro(uid) {
      const i = S.macros.findIndex((x) => x.uid === uid); if (i < 0) return false;
      S.macros.splice(i, 1);
      S.list.filter((d) => d.kind === 'macro' && d.mid === uid).forEach((d) => window.SN_SHELL.close(d.id, true));
      persist(); macroNotify(); renderAll();
      return true;
    },
    openMacro(uid) {
      const m = S.macros.find((x) => x.uid === uid); if (!m) return null;
      let t = S.list.find((d) => d.kind === 'macro' && d.mid === uid);
      if (!t) { t = { id: newId(), kind: 'macro', mid: uid, name: m.name, named: true }; S.list.push(t); }
      show(t.id);
      return t.id;
    },
    rename(id, name, named) {
      const d = byId(id); if (!d || !name) return;
      if (!named && d.named) return;                   // ชื่อที่ตั้งเองไม่ถูกแทนด้วยชื่อการทดลอง
      if (d.kind === 'macro') { const m = S.macros.find((x) => x.uid === d.mid); if (m && m.name !== name) { m.name = name; macroNotify(); } }
      d.name = name; if (named) d.named = true;
      const f = S.frames.get(id); if (f) f.title = name;
      persist(); renderAll();
    },
    close(id, force) {
      const d = byId(id); if (!d) return;
      let dirty = false; try { const a = app(id); dirty = !force && d.kind !== 'macro' && !!(a && a.isDirty && a.isDirty()); } catch (e) {}
      if (dirty && !confirm(`“${d.name}” ยังมีการแก้ไขที่ยังไม่ได้บันทึกเป็นไฟล์ — ปิดแท็บนี้เลยไหม?`)) return;
      const i = S.list.indexOf(d);
      // ปิดในรอบถัดไป: ปุ่ม × อยู่ในกรอบที่กำลังจะถูกลบ
      setTimeout(() => {
        shut(id); ls.del(DOC(id)); S.list.splice(i, 1);
        if (d.kind === 'ui') { UI.doc = null; UI.rt = null; uiNotify('doc'); }
        if (!S.list.length) { window.SN_SHELL.newDoc(); return; }
        if (id === S.cur) show(S.list[Math.min(i, S.list.length - 1)].id); else { persist(); renderAll(); }
      }, 0);
    },

    /* โปรเจกต์: ทุกแท็บ + ไฟล์เสียงที่กราฟอ้างถึง (ไฟล์จากเครื่อง/ที่บันทึกไว้) */
    async saveProject() {
      let nm = prompt('ชื่อโปรเจกต์', S.project); if (nm == null) return null;
      nm = nm.trim() || S.project; S.project = nm; persist();
      const proj = await window.SN_SHELL.collect(true);
      const fname = await window.SN_FILE.save(proj, 'project', nm);   // .snproj (เลขฐานสองแบบบีบอัด)
      renderAll();
      return { file: fname, files: proj.files.length, audio: Object.keys(proj.audio).length };
    },
    // รวบรวมทั้งโปรเจกต์ (ทุกแท็บ + ไฟล์เสียงที่กราฟอ้างถึง) — ใช้ทั้งบันทึกโปรเจกต์และส่งออกเป็นแอป
    async collect(clean) {
      const nm = S.project;
      const files = S.list.filter((d) => d.kind !== 'macro').map((d) => {
        let data = null;
        try { const a = app(d.id); if (a && a.serialize) { data = a.serialize(); if (clean && a.markClean) a.markClean(); } } catch (e) {}
        return { name: d.name, named: d.named, kind: d.kind || 'graph', data: data || ls.get(DOC(d.id)) || (d.kind === 'ui' ? UIK.blankDoc() : BLANK()) };
      });
      const text = JSON.stringify([files, S.macros]), audio = {};
      const keys = (await idbDo('readonly', (s) => s.getAllKeys())) || [];
      for (const k of keys) {
        // ไฟล์ที่กราฟอ้างถึง: ชื่อเต็ม หรือชื่อไม่มีนามสกุล (โหนดบันทึกเสียงเก็บชื่อ “เสียงของฉัน” → ไฟล์ “เสียงของฉัน.wav”)
        const full = JSON.stringify(String(k)), bare = JSON.stringify(String(k).replace(/\.[^.]+$/, ''));
        if (!text.includes(full) && !text.includes(bare)) continue;
        const bytes = await idbDo('readonly', (s) => s.get(k));
        if (bytes) audio[k] = await toDataURL(bytes);
      }
      return { app: 'SoundNode', kind: 'project', v: 1, name: nm, author: 'น้ำ กรวิชญ์', saved: new Date().toISOString(), cur: Math.max(0, S.list.filter((d) => d.kind !== 'macro').findIndex((d) => d.id === S.cur)), signals: S.signals, macros: S.macros, files, audio };
    },
    toDataURL,
    /* เปิดไฟล์จากเครื่อง (.snode / .snproj / .snui / .json) — ใช้ตอนดับเบิลคลิกไฟล์ในแอปที่ติดตั้งแล้ว */
    async openFile(file) {
      const { data, kind } = await window.SN_FILE.decode(file);
      if (kind === 'project') return window.SN_SHELL.importProject(data);
      if (kind === 'ui') return window.SN_SHELL.importUi(data);
      if (!data || !Array.isArray(data.nodes)) throw new Error('bad');
      return window.SN_SHELL.newDoc(window.SN_FILE.baseOf(file.name), data);
    },
    /* ไฟล์ UI แยก (.snui): บันทึก / เปิด (แทนที่ไฟล์ UI เดิม เพราะมีได้ไฟล์เดียวต่อโปรเจกต์) */
    async exportUi() {
      const d = uiDocNow(); if (!d) return null;
      const t = uiTab(); try { const a = t && app(t.id); if (a && a.flush) a.flush(); } catch (e) {}
      return window.SN_FILE.save(uiDocNow(), 'ui', (S.project || 'SoundNode') + ' - UI');
    },
    importUi(data) {
      if (!data || data.kind !== 'ui') return false;
      const doc = UIK.normDoc(data), t = uiTab();
      if (!t) { UI.doc = null; UI.rt = null; window.SN_SHELL.newDoc('การจัดการ กลุ่มควบคุม UI', doc, 'ui'); return true; }
      if (!confirm('เปิดไฟล์ UI นี้แทนที่ “การจัดการ กลุ่มควบคุม UI” ที่มีอยู่ไหม?\n(มีไฟล์ UI ได้ไฟล์เดียวต่อโปรเจกต์)')) return false;
      ls.set(DOC(t.id), doc); UI.doc = doc; UI.rt = UIK.initRt(doc);
      const f = S.frames.get(t.id); if (f) { f._loaded = false; f.src = f.src; }
      uiNotify('doc'); show(t.id);
      return true;
    },
    /* การทดลองสำเร็จรูปที่มีจอ UI ของตัวเอง: สร้างแท็บ UI (ไม่สลับไปแท็บนั้น) หรือแทนที่ไฟล์ UI เดิมเมื่อผู้ใช้ตกลง */
    presetUi(data, title) {
      if (!data || data.kind !== 'ui') return false;
      const doc = UIK.normDoc(JSON.parse(JSON.stringify(data))), t = uiTab();
      if (!t) {
        const id = newId(); ls.set(DOC(id), doc);
        S.list.push({ id, kind: 'ui', name: 'การจัดการ กลุ่มควบคุม UI', named: true });
        UI.doc = doc; UI.rt = UIK.initRt(doc);
        persist(); renderAll(); uiNotify('doc');
        return true;
      }
      const same = JSON.stringify(uiDocNow()) === JSON.stringify(doc);
      if (!same && !confirm(`การทดลอง “${title || ''}” มีจอ UI ของตัวเอง\nแทนที่ไฟล์ “การจัดการ กลุ่มควบคุม UI” ที่มีอยู่ไหม?\n(ไม่แทนที่ = โหลดเฉพาะกราฟ โหนดคุม UI จะหาดัชนีไม่พบ)`)) return false;
      ls.set(DOC(t.id), doc); UI.doc = doc; UI.rt = UIK.initRt(doc);
      const f = S.frames.get(t.id); if (f && !same) { f._loaded = false; f.src = f.src; }
      uiNotify('doc');
      return true;
    },
    importProject(p) {
      if (!p || p.kind !== 'project' || !Array.isArray(p.files) || !p.files.length) return false;
      if (!confirm(`เปิดโปรเจกต์ “${p.name || 'โปรเจกต์'}” (${p.files.length} ไฟล์)\nแท็บที่เปิดอยู่ตอนนี้ทั้งหมดจะถูกปิดและแทนที่ — ตกลงไหม?`)) return false;
      setTimeout(async () => {
        for (const [k, url] of Object.entries(p.audio || {})) {      // คืนไฟล์เสียงเข้าเครื่อง
          try { const bytes = await (await fetch(url)).arrayBuffer(); await idbDo('readwrite', (s) => s.put(bytes, k)); } catch (e) {}
        }
        for (const id of [...S.frames.keys()]) shut(id);
        S.list.forEach((d) => ls.del(DOC(d.id)));
        UI.doc = null; UI.rt = null;
        S.list = p.files.map((f, i) => {
          const id = newId() + i, ui = f.kind === 'ui' || !!(f.data && f.data.kind === 'ui');
          ls.set(DOC(id), ui ? UIK.normDoc(f.data) : f.data && Array.isArray(f.data.nodes) ? f.data : BLANK());
          return { id, kind: ui ? 'ui' : 'graph', name: f.name || 'ไฟล์ ' + (i + 1), named: f.named !== false }; });
        S.project = p.name || S.project;
        S.signals = Array.isArray(p.signals) ? p.signals : [];   // ไฟล์ในโปรเจกต์จะเพิ่มนิยามที่ขาดเองตอนเปิด
        S.macros = Array.isArray(p.macros) ? p.macros : [];
        show(S.list[clamp(p.cur | 0, 0, S.list.length - 1)].id);
      }, 0);
      return true;
    },
  };

  show(S.cur);
  if (QS.get('open') === 'ui') { window.SN_SHELL.newUiDoc(); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
})();
