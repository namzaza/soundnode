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
  // ไฟล์ “ควบคุมบอร์ด”: กราฟคนละชนิดกับกราฟเสียง (ดูจาก data.kind) · หนึ่งไฟล์ = หนึ่งบอร์ด
  const BOARD0 = () => ({ ...BLANK(), kind: 'board', board: { dev: 'sim', sim: 'uno', pair: true } });
  const KINDS = ['ui', 'macro', 'board'], isBoard = (data) => !!data && data.kind === 'board', isGraph = (d) => !d.kind || d.kind === 'graph' || d.kind === 'board';
  const newId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ls = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const S = { list: [], cur: null, project: 'โปรเจกต์ของฉัน', frames: new Map(), live: new Map(), signals: [], macros: [], folders: [], devices: [] };   // folders = โฟลเดอร์ของจุดเชื่อมผสม (รวมโฟลเดอร์ว่าง)

  /* ---------- โหลดแท็บที่เปิดค้างไว้ (ย้ายข้อมูลจากรุ่นก่อนให้อัตโนมัติ) ---------- */
  const saved = ls.get(TABS_KEY);
  if (saved && Array.isArray(saved.list) && saved.list.length) {
    S.list = saved.list.map((d) => ({ id: d.id, kind: KINDS.includes(d.kind) ? d.kind : 'graph', name: d.name || 'ไฟล์', named: !!d.named, ...(d.orig ? { orig: true } : {}), ...(d.kind === 'macro' ? { mid: d.mid } : {}) }));   // orig = แสดงชื่อต้นฉบับของโหนดแทนชื่อที่กำหนดเอง
    S.cur = saved.cur; if (saved.project) S.project = saved.project;
    if (Array.isArray(saved.signals)) S.signals = saved.signals;
    if (Array.isArray(saved.macros)) S.macros = saved.macros;
    if (Array.isArray(saved.folders)) S.folders = saved.folders;
    if (Array.isArray(saved.devices)) S.devices = saved.devices;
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
  const persist = () => ls.set(TABS_KEY, { cur: S.cur, project: S.project, list: S.list, signals: S.signals, macros: S.macros, folders: S.folders, devices: S.devices });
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
    f.addEventListener('load', () => { f._loaded = true; try { DEV.watch(f.contentWindow); } catch (e) {} checkFrame(id, f); if (id === S.cur) focusCur(); renderAll(); pairReady(id); });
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
    DEV.pinsFree(id);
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
  function macroNotify(fromId) { for (const id of S.frames.keys()) { if (id === fromId) continue; try { const w = win(id); w && w.SN_onMacros && w.SN_onMacros(); } catch (e) {} } hubTouch(); }
  const hubTouch = (what) => { if (window.SN_HUB) window.SN_HUB.touch(what); };   // หน้าต่างของเมนู ☰ ที่เปิดอยู่ → วาดใหม่
  /* ---------- อุปกรณ์ (js/devices.js): เชื่อมต่อที่หน้านี้ที่เดียว แล้วส่งสัญญาณให้ทุกไฟล์ที่เปิดอยู่ ---------- */
  const eachApp = (fn) => { for (const id of S.frames.keys()) { try { const a = app(id); if (a) fn(a, id); } catch (e) {} } };
  const DEV = window.SN_DEVICES.create({
    onSignal: (d) => eachApp((a) => a.receiveDevice && a.receiveDevice(d)),
    onPin(id, pin, val) { const a = app(id); if (a && a.receivePin) a.receivePin(pin, val); },
    onChange() { S.devices = DEV.defs(); persist(); eachApp((a) => a.onDevices && a.onDevices()); hubTouch('devices'); },
    onStatus: () => hubTouch('devices'),
  });
  DEV.load(S.devices);
  function nextName(base) { let k = 1; while (S.list.some((d) => d.name === base + ' ' + k)) k++; return base + ' ' + k; }

  /* ---------- ฐานข้อมูลไฟล์เสียง (ที่เดียวกับ AudioStore ใน nodes.js) ---------- */
  const idb = () => new Promise((res) => {
    try { const r = indexedDB.open('soundnode.audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
  });
  const idbDo = async (mode, fn) => { const d = await idb(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = () => res(null); } catch (e) { res(null); } }); };
  const toDataURL = (bytes) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(new Blob([bytes])); });


  const keys = () => window.SN_FILE.handles;          // ตัวชี้ไฟล์ในเครื่องของแต่ละเอกสาร (บันทึกทับ)
  // ไฟล์เสียงในเครื่องที่ข้อความ JSON อ้างถึง: ชื่อเต็ม หรือชื่อไม่มีนามสกุล (โหนดบันทึกเสียงเก็บชื่อ “เสียงของฉัน” → ไฟล์ “เสียงของฉัน.wav”)
  const refersTo = (text, k) => text.includes(JSON.stringify(String(k))) || text.includes(JSON.stringify(String(k).replace(/\.[^.]+$/, '')));
  async function audioFor(text) {
    const audio = {};
    for (const k of (await idbDo('readonly', (s) => s.getAllKeys())) || []) {
      if (!refersTo(text, k)) continue;
      const bytes = await idbDo('readonly', (s) => s.get(k));
      if (bytes) audio[k] = await toDataURL(bytes);
    }
    return audio;
  }
  async function putAudio(audio, text) {
    for (const [k, url] of Object.entries(audio || {})) {
      if (text != null && !refersTo(text, k)) continue;
      try { const bytes = await (await fetch(url)).arrayBuffer(); await idbDo('readwrite', (s) => s.put(bytes, k)); } catch (e) {}
    }
  }
  const copy = (o) => JSON.parse(JSON.stringify(o));
  // ข้อมูลล่าสุดของแท็บ (แท็บที่เปิดอยู่ = จากตัวแก้ไข · ยังไม่เปิด = ที่เก็บไว้ในเครื่อง)
  function dataOf(d) {
    let data = null;
    try { const a = app(d.id); if (a && a.serialize) data = a.serialize(); } catch (e) {}
    return data || ls.get(DOC(d.id)) || (d.kind === 'ui' ? UIK.blankDoc() : d.kind === 'board' ? BOARD0() : BLANK());
  }
  /* สิ่งที่กราฟ (รายการโหนด) ต้องใช้: จุดเชื่อมผสมที่ซ้อนกันทุกชั้น + สัญญาณ · pool = นิยามที่จะค้น */
  function depsOf(nodeLists, pool) {
    const macros = new Map(), signals = new Set(), st = nodeLists.slice();
    while (st.length) for (const n of st.pop() || []) {
      const nm = (n.params || n.p || {}).name;
      if ((n.type === 'signal' || n.type === 'ev_signal') && nm) signals.add(nm);
      const m = /^mc_(?!in$|out$)/.test(n.type) && pool.find((x) => x.uid === n.type.slice(3));
      if (m && !macros.has(m.uid)) { macros.set(m.uid, m); st.push((m.graph || {}).nodes); }
    }
    return { macros: [...macros.values()], signals: [...signals] };
  }

  /* ---------- ไฟล์ที่คู่กัน: ไฟล์ควบคุมบอร์ด ↔ กราฟที่ส่ง/รับสัญญาณชื่อเดียวกัน → รันและหยุดพร้อมกัน ---------- */
  function sigDir(nodes) {
    const out = new Set(), inn = new Set(), seen = new Set(), st = [nodes];
    while (st.length) for (const n of st.pop() || []) {
      const nm = (n.params || n.p || {}).name;
      if (n.type === 'signal' && nm) out.add(nm); else if (n.type === 'ev_signal' && nm) inn.add(nm);
      const m = /^mc_(?!in$|out$)/.test(n.type) && S.macros.find((x) => x.uid === n.type.slice(3));
      if (m && !seen.has(m.uid)) { seen.add(m.uid); st.push((m.graph || {}).nodes); }
    }
    return { out, inn };
  }
  const sigFiles = () => S.list.filter(isGraph).map((d) => { const data = dataOf(d); return { id: d.id, name: d.name, board: d.kind === 'board', pair: d.kind === 'board' && (data.board || {}).pair !== false, ...sigDir(data.nodes) }; });
  function pairIds(id) {
    const L = sigFiles(), meet = (a, b) => [...a].some((x) => b.has(x)), got = new Set([id]), st = [id];
    while (st.length) { const at = st.pop(), a = L.find((f) => f.id === at); if (a) for (const b of L) if (!got.has(b.id) && (a.pair || b.pair) && (meet(a.out, b.inn) || meet(b.out, a.inn))) { got.add(b.id); st.push(b.id); } }
    return [...got];
  }
  let pend = null;                                     // รอไฟล์คู่ที่ยังไม่ได้เปิดโหลดให้เสร็จก่อน แล้วรันพร้อมกัน (สัญญาณแรกจึงไม่หาย)
  function pairGo() { const p = pend; if (!p) return; pend = null; clearTimeout(p.t); window.SN_SHELL.runAll(true, p.ids.filter((i) => S.frames.has(i))); }
  function pairReady(id) { if (pend && pend.wait.delete(id) && !pend.wait.size) pairGo(); }

  /* ---------- ส่วนที่กรอบแต่ละแท็บเรียกใช้ ---------- */
  window.SN_SHELL = {
    tabs: () => S.list.map((d) => ({ id: d.id, kind: d.kind || 'graph', name: d.name, named: d.named, cur: d.id === S.cur, loaded: S.frames.has(d.id), live: !!S.live.get(d.id) })),
    get: (id) => byId(id),
    get project() { return S.project; },
    appOf: (id) => app(id),
    devices: DEV,
    /* สัญญาณของโปรเจกต์: นิยามเก็บที่นี่ที่เดียว ทุกกรอบอ่านร่วมกัน · ส่งสัญญาณ = กระจายไปทุกไฟล์ที่เปิดอยู่ */
    signals: () => S.signals,
    setSignals(list, renames) {
      S.signals = JSON.parse(JSON.stringify(list)); persist();
      if (renames) {                                  // เปลี่ยนชื่อ → แก้ในแท็บที่ยังไม่ได้เปิด และในกราฟของจุดเชื่อมผสมด้วย
        const fix = (nodes) => { let k = 0; (nodes || []).forEach((n) => { const p = n.params || n.p; if ((n.type === 'signal' || n.type === 'ev_signal') && p && renames[p.name] != null) { p.name = renames[p.name]; k++; } }); return k; };
        S.list.forEach((d) => { if (!isGraph(d) || S.frames.has(d.id)) return; const x = ls.get(DOC(d.id)); if (x && fix(x.nodes)) ls.set(DOC(d.id), x); });
        let k = 0; S.macros.forEach((m) => { k += fix((m.graph || {}).nodes); }); if (k) { persist(); macroNotify(); }
      }
      for (const id of S.frames.keys()) { try { const a = app(id); a && a.onSignals && a.onSignals(renames ? JSON.parse(JSON.stringify(renames)) : null); } catch (e) {} }
      hubTouch();
    },
    broadcast(fromId, name, vals) {
      let k = 0; const from = (byId(fromId) || {}).name;
      for (const id of S.frames.keys()) {
        if (id === fromId) continue;
        try { const a = app(id); if (a && a.receiveSignal && a.receiveSignal(name, JSON.parse(JSON.stringify(vals)), from)) k++; } catch (e) {}
      }
      return k;
    },
    report(id, live) { if (S.live.get(id) === live) return; S.live.set(id, live); renderAll(); },
    // รัน/หยุดทุกไฟล์ที่เปิดอยู่ (หรือเฉพาะ ids) → คืนรหัสไฟล์ที่สถานะเปลี่ยน
    runAll(on, ids) {
      const ch = [];
      for (const id of ids || [...S.frames.keys()]) { try { const a = app(id); if (a && a.setRun && a.isRunning() !== !!on) { a.setRun(on); ch.push(id); } } catch (e) {} }
      return ch;
    },
    // ผู้ใช้กด ▶ / ■ ที่ไฟล์หนึ่ง → ไฟล์ที่คู่กันทำตาม (เปิดไฟล์ที่ยังไม่ได้เปิดให้เบื้องหลัง)
    pairRun(id, on) {
      if (pend) { clearTimeout(pend.t); pend = null; }
      const ids = pairIds(id).sort((a, b) => (a === id) - (b === id));
      if (!on) { window.SN_SHELL.runAll(false, ids.filter((i) => S.frames.has(i))); return ids.length - 1; }
      const wait = new Set(ids.filter((i) => !S.frames.has(i) || !S.frames.get(i)._loaded));
      pend = { ids, wait, t: 0 }; if (wait.size) { wait.forEach((i) => frameFor(i)); pend.t = setTimeout(pairGo, 6000); renderAll(); } else pairGo();
      return ids.length - 1;
    },
    // สัญญาณเข้า/ออกของไฟล์นี้ และไฟล์อีกฝั่ง
    pairs(id) {
      const L = sigFiles(), me = L.find((f) => f.id === id), who = (k, nm) => L.filter((f) => f.id !== id && f[k].has(nm)).map((f) => ({ id: f.id, name: f.name, board: f.board }));
      return me ? { out: [...me.out].map((name) => ({ name, files: who('inn', name) })), in: [...me.inn].map((name) => ({ name, files: who('out', name) })) } : { out: [], in: [] };
    },
    // ไฟล์อื่นที่เลือกบอร์ดนี้ไว้แล้ว (หนึ่งบอร์ดใช้ได้ไฟล์เดียว)
    boardUser(dev, except) { const d = S.list.find((x) => x.kind === 'board' && x.id !== except && (dataOf(x).board || {}).dev === dev); return d ? d.name : null; },
    switchTo(id) { if (id !== S.cur) show(id); },
    newDoc(name, data, kind) {
      const id = newId(), bd = kind === 'board' || isBoard(data);
      ls.set(DOC(id), data || (bd ? BOARD0() : BLANK()));
      S.list.push({ id, kind: kind === 'ui' ? 'ui' : bd ? 'board' : 'graph', name: name || nextName(bd ? 'ควบคุมบอร์ด' : 'ไฟล์ใหม่'), named: !!name });
      show(id);
      return id;
    },
    // ไฟล์ “การจัดการ กลุ่มควบคุม UI” มีได้ไฟล์เดียวต่อโปรเจกต์ (ทุกไฟล์กราฟควบคุมหน้าจอเดียวกัน)
    newUiDoc() {
      const t = uiTab(); if (t) { show(t.id); return t.id; }
      UI.doc = null; UI.rt = null; keys().del('ui');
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
      if (i < 0 && fromId && (byId(fromId) || {}).mid === m.uid) return false;   // แท็บของจุดเชื่อมผสมที่เพิ่งถูกลบ บันทึกตัวเองตอนปิด → ไม่ให้กลับมาอีก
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
    setOrig(id, on) {                                 // สลับชื่อโหนดบนแท็บนี้: ชื่อที่กำหนดเอง ↔ ชื่อต้นฉบับ
      const d = byId(id); if (!d) return;
      if (on) d.orig = true; else delete d.orig;
      persist(); try { const a = app(id); a && a.paintTitles && a.paintTitles(); } catch (e) {}
    },
    duplicate(id) { const d = byId(id); if (!d || !isGraph(d)) return null; const x = copy(dataOf(d)); if (isBoard(x) && x.board) x.board.dev = 'sim'; const n = window.SN_SHELL.newDoc(d.name + ' (สำเนา)', x); if (d.orig) window.SN_SHELL.setOrig(n, true); return n; },
    close(id, force) {
      const d = byId(id); if (!d) return;
      let dirty = false; try { const a = app(id); dirty = !force && d.kind !== 'macro' && !!(a && a.isDirty && a.isDirty()); } catch (e) {}
      if (dirty && !confirm(`“${d.name}” ยังมีการแก้ไขที่ยังไม่ได้บันทึกเป็นไฟล์ — ปิดแท็บนี้เลยไหม?`)) return;
      const i = S.list.indexOf(d);
      // ปิดในรอบถัดไป: ปุ่ม × อยู่ในกรอบที่กำลังจะถูกลบ
      setTimeout(() => {
        shut(id); ls.del(DOC(id)); ls.del('soundnode.ee.' + id); keys().del('doc:' + id); S.list.splice(S.list.indexOf(d), 1);   // หาตำแหน่งใหม่: อาจปิดหลายแท็บพร้อมกัน
        if (d.kind === 'ui') { UI.doc = null; UI.rt = null; uiNotify('doc'); }
        if (!S.list.length) { window.SN_SHELL.newDoc(); return; }
        if (id === S.cur) show(S.list[Math.min(i, S.list.length - 1)].id); else { persist(); renderAll(); }
      }, 0);
    },

    /* โปรเจกต์: ทุกแท็บ + ไฟล์เสียงที่กราฟอ้างถึง (ไฟล์จากเครื่อง/ที่บันทึกไว้) */
    async saveProject(as) {
      const F = window.SN_FILE;
      if (!F.canOver) { let nm = prompt('ชื่อโปรเจกต์', S.project); if (nm == null) return null; S.project = nm.trim() || S.project; persist(); }
      let proj;
      const r = await F.saveTo(async (fname) => { if (fname) S.project = F.baseOf(fname) || S.project; return (proj = await window.SN_SHELL.collect(false)); }, 'project', S.project, 'project', { as });
      if (!r) return null;
      for (const id of S.frames.keys()) { try { const a = app(id); a && a.markClean && a.markClean(); } catch (e) {} }
      persist(); renderAll();
      return { ...r, file: r.name, files: proj.files.length, audio: Object.keys(proj.audio).length };
    },
    // รวบรวมทั้งโปรเจกต์ (ทุกแท็บ + ไฟล์เสียงที่กราฟอ้างถึง) — ใช้ทั้งบันทึกโปรเจกต์และส่งออกเป็นแอป
    async collect(clean) {
      const nm = S.project;
      const files = S.list.filter((d) => d.kind !== 'macro').map((d) => {
        let data = null;
        try { const a = app(d.id); if (a && a.serialize) { data = a.serialize(); if (clean && a.markClean) a.markClean(); } } catch (e) {}
        return { name: d.name, named: d.named, ...(d.orig ? { orig: true } : {}), kind: d.kind || 'graph', data: data || ls.get(DOC(d.id)) || (d.kind === 'ui' ? UIK.blankDoc() : d.kind === 'board' ? BOARD0() : BLANK()) };
      });
      const audio = await audioFor(JSON.stringify([files, S.macros]));
      return { app: 'SoundNode', kind: 'project', v: 1, name: nm, author: 'น้ำ กรวิชญ์', saved: new Date().toISOString(), cur: Math.max(0, S.list.filter((d) => d.kind !== 'macro').findIndex((d) => d.id === S.cur)), signals: S.signals, macros: S.macros, folders: S.folders, devices: DEV.defs(), files, audio };
    },
    toDataURL,
    /* เปิดไฟล์จากเครื่อง (.snode / .snproj / .snui / .json) — ใช้ตอนดับเบิลคลิกไฟล์ในแอปที่ติดตั้งแล้ว */
    async openFile(file, handle) {                     // handle = ตัวชี้ไฟล์ (ถ้ามี) → กดบันทึกแล้วทับไฟล์นี้ได้เลย
      const { data, kind } = await window.SN_FILE.decode(file), K = keys();
      const h = handle && window.SN_FILE.canOver && /\.(snode|snproj|snui)$/i.test(file.name) ? handle : null;
      if (kind === 'pack') { window.SN_HUB.importFile(data, kind, file.name); return true; }
      if (kind === 'project') { if (!window.SN_SHELL.importProject(data)) return false; K.set('project', h); return true; }
      if (kind === 'ui') { if (!window.SN_SHELL.importUi(data)) return false; K.set('ui', h); return true; }
      if (!data || !Array.isArray(data.nodes)) throw new Error('bad');
      const id = window.SN_SHELL.newDoc(window.SN_FILE.baseOf(file.name), data);
      K.set('doc:' + id, h);
      return id;
    },
    /* ไฟล์ UI แยก (.snui): บันทึก / เปิด (แทนที่ไฟล์ UI เดิม เพราะมีได้ไฟล์เดียวต่อโปรเจกต์) */
    async exportUi(as) {
      if (!uiDocNow()) return null;
      const t = uiTab(); try { const a = t && app(t.id); if (a && a.flush) a.flush(); } catch (e) {}
      return window.SN_FILE.saveTo(() => uiDocNow(), 'ui', (S.project || 'SoundNode') + ' - UI', 'ui', { as });
    },

    /* ---------- คลังจุดเชื่อมผสม: โฟลเดอร์ ---------- */
    folders: () => [...new Set([...S.folders, ...S.macros.map((m) => m.cat || '')])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'th')),
    addFolder(name) { name = String(name || '').trim().slice(0, 40); if (!name || window.SN_SHELL.folders().includes(name)) return false; S.folders.push(name); persist(); return true; },
    // เปลี่ยนชื่อโฟลเดอร์ · to ว่าง = ลบโฟลเดอร์ (จุดเชื่อมผสมข้างในย้ายไป “ไม่มีหมวดหมู่” ไม่ถูกลบ)
    moveFolder(from, to) {
      to = String(to || '').trim().slice(0, 40);
      S.folders = [...new Set(S.folders.filter((f) => f !== from).concat(to || []))];
      S.macros.forEach((m) => { if ((m.cat || '') === from) m.cat = to; });
      persist(); macroNotify(); renderAll();
    },
    // กราฟทุกไฟล์ + กราฟในจุดเชื่อมผสม (ใช้นับว่าใครใช้ตัวแปร/สัญญาณ/จุดเชื่อมผสมอะไรอยู่)
    graphs: () => [
      ...S.list.filter(isGraph).map((d) => { const x = dataOf(d); return { id: d.id, name: d.name, nodes: x.nodes || [], ...(d.kind === 'board' ? { board: (x.board || {}).dev } : {}) }; }),
      ...S.macros.map((m) => ({ macro: m.uid, name: m.name, nodes: (m.graph || {}).nodes || [] })),
    ],
    current: () => ({ ...byId(S.cur), app: app(S.cur), win: win(S.cur) }),

    /* ---------- ส่งออก / นำเข้าเฉพาะรายการ (.snpack) ---------- */
    packDeps(sel) {                                   // สิ่งที่จะใส่ไปด้วยนอกเหนือจากที่เลือก (ชื่อ)
      const lists = [...S.list.filter((d) => sel.files.includes(d.id)).map((d) => dataOf(d).nodes), ...S.macros.filter((m) => sel.macros.includes(m.uid)).map((m) => (m.graph || {}).nodes)], d = depsOf(lists, S.macros);
      return { macros: d.macros.filter((m) => !sel.macros.includes(m.uid)).map((m) => m.name), signals: d.signals.filter((n) => !sel.signals.includes(n) && S.signals.some((s) => s.name === n)) };
    },
    async buildPack(sel, name) {
      const files = S.list.filter((d) => sel.files.includes(d.id)).map((d) => ({ name: d.name, named: true, kind: d.kind || 'graph', data: copy(dataOf(d)) }));
      const picked = S.macros.filter((m) => sel.macros.includes(m.uid));
      const dep = depsOf([...files.map((f) => f.data.nodes), ...picked.map((m) => (m.graph || {}).nodes)], S.macros);   // ของที่ต้องใช้ตามไปด้วยเสมอ
      const macros = S.macros.filter((m) => picked.includes(m) || dep.macros.includes(m));
      const signals = S.signals.filter((s) => sel.signals.includes(s.name) || dep.signals.includes(s.name));
      return { app: 'SoundNode', kind: 'pack', v: 1, name, author: 'น้ำ กรวิชญ์', saved: new Date().toISOString(), files, macros: copy(macros), signals: copy(signals), audio: await audioFor(JSON.stringify([files, macros])) };
    },
    // ไฟล์ชนิดใดก็ได้ → รูปเดียวกัน { files, macros, signals, audio } เพื่อให้เลือกนำเข้าเฉพาะบางส่วนได้
    packOf(data, kind, name) {
      if (kind === 'ui') return { files: [{ name: 'การจัดการ กลุ่มควบคุม UI', kind: 'ui', data }], macros: [], signals: [], audio: {} };
      if (kind === 'graph') { if (!data || !Array.isArray(data.nodes)) throw new Error('bad'); return { files: [{ name, kind: isBoard(data) ? 'board' : 'graph', data }], macros: data.macros || [], signals: data.signals || [], audio: {} }; }
      if (!data || !Array.isArray(data.files)) throw new Error('bad');
      const arr = (a) => (Array.isArray(a) ? a : []);
      return { files: arr(data.files).filter((f) => f && f.data).map((f) => ({ name: String(f.name || 'ไฟล์'), kind: f.kind === 'ui' || f.data.kind === 'ui' ? 'ui' : isBoard(f.data) ? 'board' : 'graph', data: f.data })), macros: arr(data.macros).filter((m) => m && m.uid), signals: arr(data.signals).filter((s) => s && s.name), audio: data.audio || {} };
    },
    async importPack(p, sel) {
      const files = p.files.filter((f, i) => sel.files.includes(i)), pool = p.macros.map((m) => window.SN_MACRO.norm(copy(m)));
      const picked = pool.filter((m) => sel.macros.includes(m.uid));
      const graphs = files.filter((f) => f.kind !== 'ui' && Array.isArray(f.data.nodes));
      const dep = depsOf([...graphs.map((f) => f.data.nodes), ...picked.map((m) => m.graph.nodes)], pool);
      await putAudio(p.audio, JSON.stringify([files.map((f) => f.data), picked, dep.macros]));
      // แท็บตัวจัดการจุดเชื่อมที่เปิดนิยามเดิมค้างไว้: ปิดกรอบก่อนแทนที่ (ตอนปิดมันบันทึกของเก่า) แล้วโหลดใหม่
      const editing = S.list.filter((d) => d.kind === 'macro' && picked.some((m) => m.uid === d.mid));
      editing.forEach((d) => shut(d.id));
      // ที่เลือกเอง: มีอยู่แล้ว = แทนที่ · ที่ตามมาเพราะจำเป็น: เพิ่มเฉพาะที่ยังไม่มี
      picked.forEach((m) => { const i = S.macros.findIndex((x) => x.uid === m.uid); if (i < 0) S.macros.push(m); else S.macros[i] = m; });
      dep.macros.forEach((m) => { if (!S.macros.some((x) => x.uid === m.uid)) S.macros.push(m); });
      editing.forEach((d) => { d.name = picked.find((m) => m.uid === d.mid).name; if (d.id === S.cur) frameFor(d.id).classList.add('on'); });
      persist(); macroNotify();
      const sigs = S.signals.slice();
      p.signals.forEach((s) => { const i = sigs.findIndex((x) => x.name === s.name), want = sel.signals.includes(s.name); if (i < 0 && (want || dep.signals.includes(s.name))) sigs.push(s); else if (i >= 0 && want) sigs[i] = s; });
      window.SN_SHELL.setSignals(sigs);
      let last = null;
      graphs.forEach((f) => { const id = newId() + S.list.length; ls.set(DOC(id), f.data); S.list.push({ id, kind: f.kind, name: f.name, named: true }); last = id; });
      persist(); renderAll(); if (last) show(last);
      const ui = files.find((f) => f.kind === 'ui'), uiOk = ui ? window.SN_SHELL.importUi(copy(ui.data)) : false;
      if (uiOk) keys().del('ui');
      return { graphs: graphs.length, ui: uiOk ? 1 : 0, macros: picked.length, signals: sel.signals.length };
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
      if (!same) keys().del('ui');                      // จอใหม่ ไม่ใช่ไฟล์เดิมแล้ว → ห้ามบันทึกทับไฟล์ของผู้ใช้
      ls.set(DOC(t.id), doc); UI.doc = doc; UI.rt = UIK.initRt(doc);
      const f = S.frames.get(t.id); if (f && !same) { f._loaded = false; f.src = f.src; }
      uiNotify('doc');
      return true;
    },
    // การทดลองที่มีไฟล์ควบคุมบอร์ดคู่กัน: เปิดเป็นอีกแท็บ (ไม่สลับไป) · เคยเปิดไว้แล้ว = ใช้แท็บเดิม
    presetBoard(b, preset) {
      const data = { ...BOARD0(), ...copy(b.data), kind: 'board', preset }, key = (x) => JSON.stringify([(x.nodes || []).map((n) => [n.id, n.type, n.params || n.p]), x.conns]);
      const t = S.list.find((d) => d.kind === 'board' && dataOf(d).preset === preset);
      if (!t) { const id = newId(); ls.set(DOC(id), data); S.list.push({ id, kind: 'board', name: b.name, named: true }); persist(); renderAll(); return id; }
      const same = (dataOf(t).nodes || []).length === data.nodes.length && !((a) => a && a.isDirty && a.isDirty())(app(t.id));
      if (!same && confirm(`ไฟล์ “${t.name}” ของการทดลองนี้เปิดอยู่แล้วและถูกแก้ไข\nแทนที่ด้วยของเดิมจากการทดลองไหม?`)) {
        const f = S.frames.get(t.id); if (f) { DEV.pinsFree(t.id); f.remove(); S.frames.delete(t.id); S.live.delete(t.id); }
        ls.set(DOC(t.id), data); keys().del('doc:' + t.id); renderAll();
      }
      return t.id;
    },
    importProject(p) {
      if (!p || p.kind !== 'project' || !Array.isArray(p.files) || !p.files.length) return false;
      if (!confirm(`เปิดโปรเจกต์ “${p.name || 'โปรเจกต์'}” (${p.files.length} ไฟล์)\nแท็บที่เปิดอยู่ตอนนี้ทั้งหมดจะถูกปิดและแทนที่ — ตกลงไหม?`)) return false;
      setTimeout(async () => {
        await putAudio(p.audio);                                     // คืนไฟล์เสียงเข้าเครื่อง
        for (const id of [...S.frames.keys()]) shut(id);
        S.list.forEach((d) => { ls.del(DOC(d.id)); keys().del('doc:' + d.id); }); keys().del('ui');
        UI.doc = null; UI.rt = null;
        S.list = p.files.map((f, i) => {
          const id = newId() + i, ui = f.kind === 'ui' || !!(f.data && f.data.kind === 'ui');
          ls.set(DOC(id), ui ? UIK.normDoc(f.data) : f.data && Array.isArray(f.data.nodes) ? f.data : BLANK());
          return { id, kind: ui ? 'ui' : isBoard(f.data) ? 'board' : 'graph', name: f.name || 'ไฟล์ ' + (i + 1), named: f.named !== false, ...(f.orig ? { orig: true } : {}) }; });
        S.project = p.name || S.project;
        S.signals = Array.isArray(p.signals) ? p.signals : [];   // ไฟล์ในโปรเจกต์จะเพิ่มนิยามที่ขาดเองตอนเปิด
        S.macros = Array.isArray(p.macros) ? p.macros : [];
        S.folders = Array.isArray(p.folders) ? p.folders : [];
        DEV.load(p.devices); S.devices = DEV.defs();
        show(S.list[clamp(p.cur | 0, 0, S.list.length - 1)].id);
      }, 0);
      return true;
    },
  };

  // ?preset= (เช่น ลิงก์จากสถาบันนักรังสรรค์) → เปิดในแท็บใหม่เสมอ ไม่ทับงานที่ทำค้างไว้ · ล้างที่อยู่เพื่อไม่ให้รีเฟรชแล้วได้แท็บซ้ำ
  if (firstPreset) { window.SN_SHELL.newDoc(); try { history.replaceState(null, '', location.pathname); } catch (e) {} } else show(S.cur);
  if (QS.get('open') === 'ui') { window.SN_SHELL.newUiDoc(); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
})();
