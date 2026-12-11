/* SoundNode — ตัวจัดการแท็บและโปรเจกต์
 * แต่ละไฟล์ (แท็บ) ทำงานในกรอบ iframe ของตัวเอง → รันหลายไฟล์พร้อมกันได้ เสียงแยกกัน
 * index.html (ไม่มี ?embed=) = ตัวจัดการ · index.html?embed=<id> = ตัวแก้ไขกราฟหนึ่งไฟล์
 * โปรเจกต์ = ทุกแท็บ + ไฟล์เสียงที่ใช้ รวมเป็นไฟล์ .snproj.json ไฟล์เดียว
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
  const S = { list: [], cur: null, project: 'โปรเจกต์ของฉัน', frames: new Map(), live: new Map(), signals: [] };

  /* ---------- โหลดแท็บที่เปิดค้างไว้ (ย้ายข้อมูลจากรุ่นก่อนให้อัตโนมัติ) ---------- */
  const saved = ls.get(TABS_KEY);
  if (saved && Array.isArray(saved.list) && saved.list.length) {
    S.list = saved.list.map((d) => ({ id: d.id, name: d.name || 'ไฟล์', named: !!d.named }));
    S.cur = saved.cur; if (saved.project) S.project = saved.project;
    if (Array.isArray(saved.signals)) S.signals = saved.signals;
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
  const persist = () => ls.set(TABS_KEY, { cur: S.cur, project: S.project, list: S.list, signals: S.signals });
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
    f.src = location.pathname + '?embed=' + encodeURIComponent(id) + (firstPreset ? '&preset=' + encodeURIComponent(firstPreset) : '');
    firstPreset = null;
    f.addEventListener('load', () => { if (id === S.cur) focusCur(); renderAll(); });
    host.appendChild(f); S.frames.set(id, f);
    return f;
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
    S.cur = id; frameFor(id);
    for (const [k, f] of S.frames) f.classList.toggle('on', k === id);
    persist(); renderAll(); focusCur();
    const a = app(id); if (a && a.wake) a.wake();
  }
  function shut(id) {
    const f = S.frames.get(id); if (!f) return;
    try { const a = app(id); a && a.shutdown && a.shutdown(); } catch (e) {}
    f.remove(); S.frames.delete(id); S.live.delete(id);
  }
  function nextName(base) { let k = 1; while (S.list.some((d) => d.name === base + ' ' + k)) k++; return base + ' ' + k; }

  /* ---------- ฐานข้อมูลไฟล์เสียง (ที่เดียวกับ AudioStore ใน nodes.js) ---------- */
  const idb = () => new Promise((res) => {
    try { const r = indexedDB.open('soundnode.audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
  });
  const idbDo = async (mode, fn) => { const d = await idb(); if (!d) return null; return new Promise((res) => { try { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = () => res(null); } catch (e) { res(null); } }); };
  const toDataURL = (bytes) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(new Blob([bytes])); });

  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- ส่วนที่กรอบแต่ละแท็บเรียกใช้ ---------- */
  window.SN_SHELL = {
    tabs: () => S.list.map((d) => ({ id: d.id, name: d.name, named: d.named, cur: d.id === S.cur, loaded: S.frames.has(d.id), live: !!S.live.get(d.id) })),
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
    newDoc(name, data) {
      const id = newId();
      ls.set(DOC(id), data || BLANK());
      S.list.push({ id, name: name || nextName('ไฟล์ใหม่'), named: !!name });
      show(id);
      return id;
    },
    rename(id, name, named) {
      const d = byId(id); if (!d || !name) return;
      if (!named && d.named) return;                   // ชื่อที่ตั้งเองไม่ถูกแทนด้วยชื่อการทดลอง
      d.name = name; if (named) d.named = true;
      const f = S.frames.get(id); if (f) f.title = name;
      persist(); renderAll();
    },
    close(id) {
      const d = byId(id); if (!d) return;
      let dirty = false; try { const a = app(id); dirty = !!(a && a.isDirty && a.isDirty()); } catch (e) {}
      if (dirty && !confirm(`“${d.name}” ยังมีการแก้ไขที่ยังไม่ได้บันทึกเป็นไฟล์ — ปิดแท็บนี้เลยไหม?`)) return;
      const i = S.list.indexOf(d);
      // ปิดในรอบถัดไป: ปุ่ม × อยู่ในกรอบที่กำลังจะถูกลบ
      setTimeout(() => {
        shut(id); ls.del(DOC(id)); S.list.splice(i, 1);
        if (!S.list.length) { window.SN_SHELL.newDoc(); return; }
        if (id === S.cur) show(S.list[Math.min(i, S.list.length - 1)].id); else { persist(); renderAll(); }
      }, 0);
    },

    /* โปรเจกต์: ทุกแท็บ + ไฟล์เสียงที่กราฟอ้างถึง (ไฟล์จากเครื่อง/ที่บันทึกไว้) */
    async saveProject() {
      let nm = prompt('ชื่อโปรเจกต์', S.project); if (nm == null) return null;
      nm = nm.trim() || S.project; S.project = nm; persist();
      const files = S.list.map((d) => {
        let data = null;
        try { const a = app(d.id); if (a && a.serialize) { data = a.serialize(); a.markClean && a.markClean(); } } catch (e) {}
        return { name: d.name, named: d.named, data: data || ls.get(DOC(d.id)) || BLANK() };
      });
      const text = JSON.stringify(files), audio = {};
      const keys = (await idbDo('readonly', (s) => s.getAllKeys())) || [];
      for (const k of keys) {
        // ไฟล์ที่กราฟอ้างถึง: ชื่อเต็ม หรือชื่อไม่มีนามสกุล (โหนดบันทึกเสียงเก็บชื่อ “เสียงของฉัน” → ไฟล์ “เสียงของฉัน.wav”)
        const full = JSON.stringify(String(k)), bare = JSON.stringify(String(k).replace(/\.[^.]+$/, ''));
        if (!text.includes(full) && !text.includes(bare)) continue;
        const bytes = await idbDo('readonly', (s) => s.get(k));
        if (bytes) audio[k] = await toDataURL(bytes);
      }
      const proj = { app: 'SoundNode', kind: 'project', v: 1, name: nm, author: 'น้ำ กรวิชญ์', saved: new Date().toISOString(), cur: S.list.findIndex((d) => d.id === S.cur), signals: S.signals, files, audio };
      const fname = nm.replace(/[\\/:*?"<>|]+/g, '-').trim() + '.snproj.json';
      download(new Blob([JSON.stringify(proj)], { type: 'application/json' }), fname);
      renderAll();
      return { file: fname, files: files.length, audio: Object.keys(audio).length };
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
        S.list = p.files.map((f, i) => { const id = newId() + i; ls.set(DOC(id), f.data && Array.isArray(f.data.nodes) ? f.data : BLANK()); return { id, name: f.name || 'ไฟล์ ' + (i + 1), named: f.named !== false }; });
        S.project = p.name || S.project;
        S.signals = Array.isArray(p.signals) ? p.signals : [];   // ไฟล์ในโปรเจกต์จะเพิ่มนิยามที่ขาดเองตอนเปิด
        show(S.list[clamp(p.cur | 0, 0, S.list.length - 1)].id);
      }, 0);
      return true;
    },
  };

  show(S.cur);
})();
