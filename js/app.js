/* SoundNode — ตัวแก้ไขโหนดกราฟ
 * สัญญาณเสียง (เส้นหนาสี) · ค่าตัวเลข (เส้นบาง ◆) · เส้นดำเนินการ (เส้นขาว ▶)
 * เลือกหลายโหนด · เลิกทำ/ทำซ้ำ · ประวัติ · แสดงการไหล
 */
(() => {
  'use strict';
  if (window.SN_IS_SHELL) return;               // หน้านี้เป็นตัวจัดการแท็บ (js/shell.js) — ตัวแก้ไขกราฟอยู่ในกรอบ

  // อยู่ในกรอบของตัวจัดการแท็บ → แต่ละไฟล์ทำงานแยกกัน (เสียง ตัวแปร ตัวจับเวลา ของตัวเอง)
  const DOC_ID = new URLSearchParams(location.search).get('embed');
  let SH = null;
  try { SH = DOC_ID && window.parent !== window && window.parent.SN_SHELL ? window.parent.SN_SHELL : null; } catch (e) { SH = null; }
  const DOC_KEY = (id) => 'soundnode.doc.' + id;
  let closed = false;

  const DEFS = window.SN_DEFS, CATS = window.SN_CATS, FAMS = window.SN_FAMS, PRESETS = window.SN_PRESETS, INTRO = window.SN_INTRO, fmtV = window.SN_fmtV, nice = window.SN_nice;
  const fmtAny = (v) => (Array.isArray(v) ? nice(v) : fmtV(v));
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const STORE = 'soundnode.v4';
  const kindOf = (p) => (p[0] === 'a' ? 'a' : p[0] === 'x' ? 'x' : 'v');   // a = เสียง · v = ตัวเลข · x = ดำเนินการ
  const portNum = (p) => +p.slice(1);
  const hasPort = (d) => !!d.port;
  const EXEC_COL = '#ececf2';
  const nowMs = () => performance.now();

  /* ================= เสียงหลัก ================= */
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'interactive' });
  const master = ctx.createGain(); master.gain.value = 0.35;
  const limiter = ctx.createDynamicsCompressor(); // ตัวจำกัดเสียง ถนอมหู
  limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.002; limiter.release.value = 0.12;
  master.connect(limiter); limiter.connect(ctx.destination);

  /* ================= สถานะ ================= */
  const canvas = $('#canvas'), world = $('#world'), wg = $('#wg'), wl = $('#wl'), tmp = $('#tmp'), menu = $('#menu'), pop = $('#pop');
  const state = { nodes: new Map(), conns: [], vars: [], view: { x: 60, y: 60, k: 1 }, sel: new Set(), preset: null, uid: 1, flow: true };
  const uid = (p) => p + (state.uid++).toString(36);
  const bumpUid = (id) => { const m = /^[nc]([0-9a-z]+)$/.exec(id); if (m) state.uid = Math.max(state.uid, parseInt(m[1], 36) + 1); };
  const env = { master, toast, vars: () => state.vars, locals: new Map(), setVar, addVar, listOf, listEdit, signal, sigDef, fire, later, log: (...a) => log(...a), pulling: false };
  let varsDirty = false;

  // ค่าในรายการ: ตัวเลข หรือข้อความ (เช่น ชื่อไฟล์เสียง)
  function listItem(a) {
    if (typeof a === 'number') return isFinite(a) ? a : 0;
    const s = String(a == null ? '' : a).trim();
    return s !== '' && isFinite(s) ? +s : s;
  }
  // ตัวแปรกราฟมีชนิด: ตัวเลข / จำนวนเต็ม / จริง-เท็จ / รายการ
  function coerceVar(x, v) {
    if (x.type === 'list') return Array.isArray(v) ? v.map(listItem) : [];
    if (Array.isArray(v)) v = v.length;                 // รายการ → ตัวเลข = จำนวนค่าในรายการ
    if (x.type === 'bool') return v === true || v > 0.5 ? 1 : 0;
    if (x.type === 'int') return Math.round(v);
    return v;
  }
  function setVar(name, v, ev = true) {
    const x = state.vars.find((o) => o.name === name);
    if (!x || v == null) return null;
    if (x.type === 'list' ? !Array.isArray(v) : !Array.isArray(v) && !isFinite(v)) return null;
    v = coerceVar(x, v);
    if (x.value !== v) { const old = x.value; x.value = v; varsDirty = true; if (ev) varEvents.push({ name, old, now: v }); }
    return v;
  }
  function addVar(name, by) {
    const x = state.vars.find((o) => o.name === name);
    return x && x.type !== 'list' ? setVar(name, x.value + (+by || 0)) : null;
  }

  /* ---------- รายการ (list) ----------
   * ช่อง “รายการ” รับได้ทั้งชื่อตัวแปรรายการ (เลือกในโหนด) หรือค่ารายการที่ส่งมาตามเส้น ◆
   * การแก้รายการเป็นแบบคัดลอกแล้วเขียนทับ → ตัวแปรเกิดอีเวนต์ “เปลี่ยนแปลง” และแผงซ้ายอัปเดต
   */
  function listRef(ref) {
    if (Array.isArray(ref)) {
      const x = state.vars.find((o) => o.value === ref);
      if (x) return { arr: ref, x };
      for (const [k, v] of env.locals) if (v === ref) return { arr: ref, local: k };
      return { arr: ref };
    }
    const x = state.vars.find((o) => o.name === ref && o.type === 'list');
    return x ? { arr: x.value, x } : null;
  }
  function listOf(ref) { const r = listRef(ref); return r ? r.arr : null; }
  function listEdit(ref, fn) {
    const r = listRef(ref); if (!r) return null;
    const a = r.arr.slice(), res = fn(a);
    if (typeof res === 'string') return { res, arr: r.arr, temp: false };   // ทำไม่ได้ → ไม่เปลี่ยนรายการ
    if (r.x) { const old = r.x.value; r.x.value = a; varsDirty = true; varEvents.push({ name: r.x.name, old, now: a }); }
    else if (r.local != null) env.locals.set(r.local, a);
    return { res, arr: a, temp: !r.x && r.local == null };
  }
  // ส่งสัญญาณ → โหนด “เมื่อได้รับสัญญาณ” ที่ชื่อตรงกันทำงาน (เข้าคิว ประมวลผลในเฟรมเดียวกัน)
  // สัญญาณของโปรเจกต์ไปถึงทุกไฟล์ที่เปิดอยู่ (ผ่านตัวจัดการแท็บ) — คืนจำนวนไฟล์ที่ส่งถึง
  function signal(name, vals) {
    sigEvents.push({ name: String(name), vals });
    let k = 1;
    if (SH && SH.broadcast) { try { k += SH.broadcast(DOC_ID, String(name), JSON.parse(JSON.stringify(vals))); } catch (e) {} }
    return k;
  }
  function receiveSignal(name, vals, from) { if (!closed) sigEvents.push({ name: String(name), vals, from }); }

  /* ---------- นิยามสัญญาณของโปรเจกต์: [{ name, params: [{ name, type }] }] ---------- */
  const SIG_KEY = 'soundnode.signals';
  const SIGT = window.SN_SIGTYPES || [['any', 'ค่าใดก็ได้']];
  let localSigs = [];
  try { localSigs = JSON.parse(localStorage.getItem(SIG_KEY) || '[]') || []; } catch (e) { localSigs = []; }
  const normSig = (s) => ({
    name: String((s && s.name) || '').trim(),
    params: ((s && s.params) || []).slice(0, 8).map((p) => ({ name: String((p && p.name) || '').trim() || 'ค่า', type: SIGT.some((t) => t[0] === (p && p.type)) ? p.type : 'any' })),
  });
  function sigDefs() { try { return SH && SH.signals ? SH.signals() : localSigs; } catch (e) { return localSigs; } }
  function sigDef(name) { return name ? sigDefs().find((s) => s.name === String(name)) || null : null; }
  function setSigDefs(list, renames) {
    list = list.map(normSig).filter((s) => s.name);
    if (SH && SH.setSignals) SH.setSignals(list, renames || null);
    else { localSigs = list; try { localStorage.setItem(SIG_KEY, JSON.stringify(list)); } catch (e) {} onSignalsChanged(renames); }
  }
  // เพิ่มนิยามที่ยังไม่มี (จากไฟล์ที่เปิด / การทดลอง) — ไม่แทนที่ของเดิมที่ชื่อซ้ำ
  function mergeSigDefs(list) {
    const cur = sigDefs(), add = (list || []).map(normSig).filter((s) => s.name && !cur.some((c) => c.name === s.name));
    if (add.length) setSigDefs([...cur, ...add]);
  }
  const isSigNode = (n) => n.type === 'signal' || n.type === 'ev_signal';
  // ปรับจำนวนช่อง/จุดออกของโหนดสัญญาณให้ตรงกับนิยาม แล้ววาดใหม่ (ป้ายชื่อพารามิเตอร์เปลี่ยนได้)
  function syncSigNode(n) {
    const s = sigDef(n.params.name), cnt = s ? s.params.length : 0;
    if (+n.params.count !== cnt) {
      if (n.type === 'signal') state.conns.filter((c) => c.to === n.id && /^p:p\d+$/.test(c.tp) && +c.tp.slice(3) >= cnt).forEach((c) => removeConn(c.id, true));
      else state.conns.filter((c) => c.from === n.id && c.kind === 'v' && portNum(c.fp) >= cnt).forEach((c) => removeConn(c.id, true));
      n.params.count = cnt; n.pe.count = cnt;
    }
    if (n.el) rebuildNode(n);
  }
  function onSignalsChanged(renames) {
    if (closed) return;
    let touched = false;
    for (const n of state.nodes.values()) {
      if (!isSigNode(n)) continue;
      if (renames && renames[n.params.name] != null) { n.params.name = n.pe.name = renames[n.params.name]; }
      const before = n.params.count; syncSigNode(n); touched = touched || before !== n.params.count || !!renames;
    }
    renderSignals();
    if (touched) save('ปรับสัญญาณของโปรเจกต์');
  }

  /* ---------- ตัวจับเวลาแบบตั้งชื่อ: เดินตามลำดับวินาที [s0, s1, …] วนซ้ำได้ ---------- */
  const namedTimers = new Map();
  function timerStart(name, seq, loop) {
    namedTimers.set(name, { name, seq: seq.slice(), loop, i: 0, round: 1, at: nowMs() + seq[0] * 1000, paused: false, left: 0 });
  }
  function timerCtl(name, mode) {
    const t = namedTimers.get(name); if (!t) return null;
    if (mode === 'toggle') mode = t.paused ? 'resume' : 'pause';
    if (mode === 'stop') { namedTimers.delete(name); return 'หยุดแล้ว'; }
    if (mode === 'pause' && !t.paused) { t.paused = true; t.left = t.at - nowMs(); }
    if (mode === 'resume' && t.paused) { t.paused = false; t.at = nowMs() + t.left; }
    return t.paused ? 'หยุดชั่วคราว' : 'ทำงานต่อ';
  }
  function timerInfo(name) {
    const t = namedTimers.get(name); if (!t) return null;
    return { paused: t.paused, i: t.i, round: t.round, left: (t.paused ? t.left : t.at - nowMs()) / 1000, seq: t.seq, loop: t.loop };
  }
  window.SN_TIMERS = { info: timerInfo };
  Object.assign(env, { timerStart, timerCtl, timerInfo });
  // เรียกทุกเฟรมจาก runEvents: ช่วงไหนครบ → โหนด “เมื่อตัวจับเวลาเกิดผล” ชื่อเดียวกันทำงาน
  function runTimers() {
    for (const t of [...namedTimers.values()]) {
      if (t.paused || nowMs() < t.at) continue;
      const i = t.i, r = t.round, sec = t.seq[i];
      let done = false;
      t.i++;
      if (t.i >= t.seq.length) { if (t.loop) { t.i = 0; t.round++; } else done = true; }
      if (done) namedTimers.delete(t.name);
      else { t.at += t.seq[t.i] * 1000; if (t.at < nowMs() - 1000) t.at = nowMs() + t.seq[t.i] * 1000; }   // แท็บถูกพักนาน → ไม่ยิงย้อนหลังรัว ๆ
      for (const n of [...state.nodes.values()]) if (n.type === 'ev_timer' && String(n.params.name) === t.name) {
        n.vout = [i, r, sec]; n._got = (n._got || 0) + 1; n._ran = nowMs();
        fire(n, 0);
        if (done) fire(n, 1);
      }
    }
  }
  // ผู้ใช้ปรับค่าตัวแปรเองที่แผงซ้าย → เกิดอีเวนต์ “ตัวแปรเปลี่ยน” ด้วย
  function userSetVar(v, x) {
    const old = v.value; v.value = x;
    if (old !== x) varEvents.push({ name: v.name, old, now: x });
  }

  /* ================= โหนด ================= */
  const cloneVal = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

  function addNode(type, x, y, params = {}, opt = {}) {
    const def = DEFS[type]; if (!def) return null;
    const p = {};
    def.params.forEach((d) => { p[d.key] = cloneVal(params[d.key] !== undefined ? params[d.key] : d.def); });
    if (type === 'signal' || type === 'ev_signal') {   // โหนดสัญญาณใหม่: เลือกสัญญาณแรกของโปรเจกต์ไว้ให้ · จำนวนช่องตามนิยาม
      if (!p.name && sigDefs().length) p.name = sigDefs()[0].name;
      const s = sigDef(p.name); if (s) p.count = s.params.length;
    }
    const id = opt.id && !state.nodes.has(opt.id) ? opt.id : uid('n');
    bumpUid(id);
    const n = {
      id, type, x: Math.round(x), y: Math.round(y), params: p, pe: { ...p },
      title: opt.title || def.title, ctl: {}, rows: {}, driven: new Set(), vout: (def.vouts || []).map(() => 0),
      inKeys: new Set(), nulls: new Set(), inactive: false,
    };
    n.audio = def.create ? def.create(ctx, n.pe, env) : { inputs: [], outputs: [] };
    // จุดแตะสัญญาณ (tap) สำหรับดูว่ามีเสียงไหลอยู่หรือไม่
    n.taps = n.audio.outputs.map((o) => { const an = ctx.createAnalyser(); an.fftSize = 256; o.connect(an); return an; });
    state.nodes.set(n.id, n);
    renderNode(n);
    graphChanged();
    if (type === 'setlocal' || type === 'signal' || type === 'timer_start') refreshVarNodes();
    if (def.osc && !opt.batch) resync();
    if (!opt.batch) save('เพิ่มโหนด “' + n.title + '”');
    return n;
  }

  function removeNode(id, batch) {
    const n = state.nodes.get(id); if (!n) return;
    state.conns.filter((c) => c.from === id || c.to === id).forEach((c) => removeConn(c.id, true));
    try { n.audio.dispose && n.audio.dispose(); } catch (e) {}
    n.taps.forEach((t) => t.disconnect());
    n.el.remove(); state.nodes.delete(id); state.sel.delete(id);
    if (helpEl._id === id) closeHelp();
    if (n.type === 'setlocal' || n.type === 'signal' || n.type === 'timer_start') refreshVarNodes();
    graphChanged();
    if (!batch) { drawWires(); updateSelInfo(); save('ลบโหนด “' + n.title + '”'); }
  }
  function removeNodes(ids) {
    ids = [...ids]; if (!ids.length) return;
    if (ids.length === 1) return removeNode(ids[0]);
    ids.forEach((id) => removeNode(id, true));
    drawWires(); updateSelInfo(); save(`ลบ ${ids.length} โหนด`);
  }

  // มีทางเดินจาก start ไปถึง target ไหม (แยกคิดเส้นดำเนินการกับเส้นข้อมูล)
  function reaches(start, target, exec) {
    const seen = new Set([start]), st = [start];
    while (st.length) {
      const v = st.pop(); if (v === target) return true;
      for (const c of state.conns) if ((c.kind === 'x') === exec && c.from === v && !seen.has(c.to)) { seen.add(c.to); st.push(c.to); }
    }
    return false;
  }

  const KIND_TH = { a: 'เสียง ●', v: 'ตัวเลข ◆', x: 'ดำเนินการ ▶' };
  // แหล่งรายการที่อนุญาต: ประกอบรายการ · รับตัวแปรโหนดกราฟ (ตัวแปรชนิดรายการ)
  function isListSource(id) {
    const n = state.nodes.get(id); if (!n) return false;
    if (n.type === 'list_make') return true;
    if (n.type === 'getvar') { const v = state.vars.find((x) => x.name === n.params.name); return !!v && v.type === 'list'; }
    return false;
  }
  function connect(a, ap, b, bp, silent) {
    if (a === b) return false;
    const kind = kindOf(ap);
    if (kind !== kindOf(bp)) { if (!silent) toast(`ต่อได้เฉพาะชนิดเดียวกัน: ${KIND_TH[kind]} ต่อกับ ${KIND_TH[kind]} เท่านั้น`); return false; }
    if (state.conns.some((c) => c.from === a && c.fp === ap && c.to === b && c.tp === bp)) return false;
    if (reaches(b, a, kind === 'x')) { if (!silent) toast(kind === 'x' ? 'ต่อเส้นดำเนินการวนกลับไม่ได้ — ใช้อีเวนต์ “ทุก ๆ ช่วงเวลา” แทน' : 'ต่อวนกลับไม่ได้ (เกิดลูปป้อนกลับ)'); return false; }
    if (kind === 'v' && bp.startsWith('p:')) {   // ช่องที่รับได้เฉพาะรายการ (เช่น ลำดับของตัวจับเวลา)
      const B = state.nodes.get(b), pd = B && DEFS[B.type].params.find((d) => d.key === bp.slice(2));
      if (pd && pd.listOnly && !isListSource(a)) { if (!silent) toast(`“${pd.label}” รับเฉพาะรายการ — ต่อจาก “ประกอบรายการ” หรือ “รับตัวแปรโหนดกราฟ” ที่เป็นตัวแปรรายการ`); return false; }
    }
    if (kind === 'v') { // พอร์ตค่าตัวเลขรับได้เส้นเดียว → แทนที่เส้นเดิม
      const old = state.conns.find((c) => c.to === b && c.tp === bp);
      if (old) removeConn(old.id, true);
    } else if (kind === 'x') { // จุดออกดำเนินการไปได้ทางเดียว → แทนที่เส้นเดิม
      const old = state.conns.find((c) => c.from === a && c.fp === ap);
      if (old) removeConn(old.id, true);
    } else {
      const A = state.nodes.get(a).audio, B = state.nodes.get(b).audio;
      try { A.outputs[portNum(ap)].connect(B.inputs[portNum(bp)]); } catch (e) { if (!silent) toast('เชื่อมต่อไม่สำเร็จ'); return false; }
    }
    state.conns.push({ id: uid('c'), from: a, fp: ap, to: b, tp: bp, kind });
    graphChanged();
    if (!silent) { drawWires(); save('เชื่อมเส้น'); }
    return true;
  }

  function removeConn(id, silent) {
    const i = state.conns.findIndex((c) => c.id === id); if (i < 0) return;
    const c = state.conns[i]; state.conns.splice(i, 1);
    if (c.kind === 'a') {
      const A = state.nodes.get(c.from), B = state.nodes.get(c.to);
      try { A.audio.outputs[portNum(c.fp)].disconnect(B.audio.inputs[portNum(c.tp)]); } catch (e) {}
    }
    graphChanged();
    if (!silent) { drawWires(); save('ลบเส้น'); }
  }

  function clearAll() {
    for (const n of state.nodes.values()) {
      try { n.audio.dispose && n.audio.dispose(); } catch (e) {}
      n.taps.forEach((t) => t.disconnect());
      n.el.remove();
    }
    state.nodes.clear(); state.conns = []; state.sel.clear();
    env.locals.clear(); timers.length = 0; varEvents.length = 0; keyEvents.length = 0; sigEvents.length = 0; namedTimers.clear();
    graphChanged(); drawWires(); updateSelInfo();
  }

  function resync() {
    const t = ctx.currentTime + 0.05;
    for (const n of state.nodes.values()) if (n.audio.start) n.audio.start(t);
  }

  // ค่าที่ผู้ใช้ปรับเอง → params, ค่าที่ใช้จริง → pe (ถูกแทนด้วยเส้นตัวเลขได้)
  function setParam(n, k, v, commit) {
    n.params[k] = v;
    if (!n.driven.has(k)) { n.pe[k] = v; if (n.audio.set) n.audio.set(k, v); }
    if (commit) {
      const def = DEFS[n.type];
      if (def.osc && k === 'freq') resync();
      if (k === 'name') { graphChanged(); refreshVarNodes(); }
      if (def.rebuildOn && def.rebuildOn.includes(k)) rebuildNode(n);
      save('ปรับค่า “' + ((paramDef(n, k) || {}).label || k) + '”');
    }
  }

  /* ================= เครื่องคำนวณค่าตัวเลข (dataflow) ================= */
  let order = [], vin = new Map(), orderDirty = true;
  function graphChanged() { orderDirty = true; }

  function computeOrder() {
    const indeg = new Map(), adj = new Map();
    for (const id of state.nodes.keys()) { indeg.set(id, 0); adj.set(id, []); }
    for (const c of state.conns) if (c.kind !== 'x' && adj.has(c.from) && adj.has(c.to)) { adj.get(c.from).push(c.to); indeg.set(c.to, indeg.get(c.to) + 1); }
    const q = [...state.nodes.keys()].filter((id) => !indeg.get(id)), out = [];
    while (q.length) {
      const id = q.shift(); out.push(state.nodes.get(id));
      for (const t of adj.get(id)) { indeg.set(t, indeg.get(t) - 1); if (!indeg.get(t)) q.push(t); }
    }
    for (const n of state.nodes.values()) if (!out.includes(n)) out.push(n);
    order = out;
    vin = new Map();
    for (const n of state.nodes.values()) for (const k in n.rows) if (n.rows[k]._src) n.rows[k]._src.textContent = '';
    for (const c of state.conns) if (c.kind === 'v') {
      if (!vin.has(c.to)) vin.set(c.to, []);
      vin.get(c.to).push({ key: c.tp.slice(2), from: c.from, idx: portNum(c.fp) });
      // ป้ายบอกว่าค่าในช่องนี้มาจากไหน (เหมือนภาพตัวอย่าง: “ชื่อโหนด - พอร์ต”)
      const A = state.nodes.get(c.from), B = state.nodes.get(c.to), r = B && B.rows[c.tp.slice(2)];
      if (A && r && r._src) r._src.textContent = `${A.title} - ${(DEFS[A.type].vouts || [])[portNum(c.fp)] || ''}`;
    }
    order.forEach((n, i) => { n.ordEl.textContent = i + 1; });
    orderDirty = false;
  }

  function paramDef(n, k) { return DEFS[n.type].params.find((d) => d.key === k); }
  // พารามิเตอร์ที่เพิ่ม/ลบได้ (เช่น ค่าใน “ประกอบรายการ”) แสดงเฉพาะตัวที่อยู่ในจำนวนที่ตั้ง
  const shownParam = (n, d) => d.kind !== 'hidden' && (d.item == null || d.item < (+n.params[d.itemsKey || 'count'] || 0));
  const voutsOf = (n) => {
    const def = DEFS[n.type];
    let vo = def.vouts || [];
    if (def.vlabels) { const l = def.vlabels(n, env); if (l) vo = vo.map((x, i) => (l[i] != null ? l[i] : x)); }   // ป้ายตามนิยาม (เช่น พารามิเตอร์สัญญาณ)
    return def.vcount ? vo.slice(0, def.vcount(n)) : vo;
  };

  function drive(n, k, v) {
    const d = paramDef(n, k); if (!d) return;
    if (d.kind === 'toggle') v = v > 0.5;
    else if (d.kind === 'range') v = clamp(v, rangeMin(n, d), rangeMax(n, d));
    if (!n.driven.has(k)) { n.driven.add(k); n.rows[k] && n.rows[k].classList.add('driven'); }
    if (n.pe[k] !== v && !(typeof v === 'number' && Math.abs(n.pe[k] - v) < 1e-7)) {
      n.pe[k] = v; if (n.audio.set) n.audio.set(k, v); n.uiDirty = true;
    }
  }
  function release(n, k) {
    n.driven.delete(k); n.rows[k] && n.rows[k].classList.remove('driven');
    n.pe[k] = n.params[k]; if (n.audio.set) n.audio.set(k, n.pe[k]);
    n.ctl[k] && n.ctl[k](n.params[k]);
  }

  // รับค่าจากเส้นตัวเลขที่ต่อเข้ามา → คืนค่า true ถ้าโหนดนี้อยู่ในสาขาที่ไม่ทำงาน (ได้รับ null)
  function applyInputs(n) {
    const def = DEFS[n.type], ins = vin.get(n.id);
    let inactive = false;
    n.inKeys.clear(); n.nulls.clear();
    if (ins || n.driven.size) {
      const now = new Set();
      if (ins) for (const d of ins) {
        const src = state.nodes.get(d.from);
        let v = src && src.vout ? src.vout[d.idx] : 0;
        n.inKeys.add(d.key);
        const pd = paramDef(n, d.key);
        if (v === null || v === undefined) {
          n.nulls.add(d.key);
          if (pd && !pd.nullable && def.compute) inactive = true;
          continue;                                     // ไม่ส่งค่า → พารามิเตอร์กลับไปใช้ค่าที่ตั้งเอง
        }
        if (Array.isArray(v)) { if (!pd || !pd.anyval) v = v.length; }   // รายการเข้าช่องตัวเลข = จำนวนค่า
        else if (typeof v === 'string') { if (!pd || !pd.anyval) v = parseFloat(v) || 0; }   // ข้อความเข้าช่องตัวเลข → แปลงเป็นตัวเลข
        else if (!isFinite(v)) v = 0;
        now.add(d.key); drive(n, d.key, v);
      }
      for (const k of [...n.driven]) if (!now.has(k)) release(n, k);
    }
    if (inactive !== n.inactive) { n.inactive = inactive; n.el.classList.toggle('off', inactive); }
    return inactive;
  }

  function evalNode(n, t) {
    const def = DEFS[n.type];
    const inactive = applyInputs(n);
    if (def.compute) {
      if (inactive) n.vout = n.vout.map(() => null);
      else { try { n.vout = def.compute(n, t, env); } catch (e) { n.vout = n.vout.map(() => 0); } }
    }
  }

  function evaluate(t, tick) {
    if (orderDirty) computeOrder();
    for (const n of order) {
      const def = DEFS[n.type];
      evalNode(n, t);
      if (tick % 4 === 0 && n.uiDirty) { for (const k of n.driven) n.ctl[k] && n.ctl[k](n.pe[k]); n.uiDirty = false; }
      if (tick % 6 === 0 && n.readout && def.readout) n.readout.innerHTML = n.inactive ? '<span class="na">สาขานี้ไม่ทำงาน</span>' : def.readout(n);
    }
    runEvents();
    if (tick % 6 === 0) syncVarsUI();
    if (tick % 10 === 0) renderLocals();
  }

  /* ================= เส้นดำเนินการ (exec) =================
   * อีเวนต์ยิง → เดินตามเส้นขาวทีละโหนด → โหนดดึงค่าตัวเลขล่าสุดก่อนทำงาน
   */
  const varEvents = [], timers = [], keyEvents = [], sigEvents = [];
  let steps = 0, stamp = 0, overflowAt = 0, startPending = false;

  function fire(n, out) {
    const p = 'x' + out;
    for (const c of state.conns.slice()) if (c.kind === 'x' && c.from === n.id && c.fp === p) {
      c._t = nowMs();
      const B = state.nodes.get(c.to); if (B) runNode(B);
    }
  }
  function runNode(n) {
    if (++steps > 4000) {
      if (nowMs() - overflowAt > 3000) { overflowAt = nowMs(); toast('เส้นดำเนินการทำงานซ้ำมากเกินไป — หยุดไว้ก่อนเพื่อไม่ให้ค้าง'); log('เส้นดำเนินการทำงานเกิน 4000 ขั้นในเฟรมเดียว จึงหยุดไว้ก่อน — ตรวจดูว่ามีอีเวนต์ที่กระตุ้นตัวเองซ้ำหรือไม่', 'error'); }
      return;
    }
    if (orderDirty) computeOrder();
    const def = DEFS[n.type];
    stamp++; env.pulling = true;
    try { pull(n, 0); } finally { env.pulling = false; }
    n._ran = nowMs();
    let r = null;
    try { r = def.run ? def.run(n, env) : 0; } catch (e) { console.error(e); r = null; }
    if (r == null) return;
    if (Array.isArray(r)) r.forEach((i) => fire(n, i)); else fire(n, r);
  }
  // ดึงค่าใหม่จากโหนดค้นหา/คำนวณที่อยู่ต้นทาง (เช่น ตัวแปรที่เพิ่งถูกตั้งค่าในขั้นก่อนหน้า)
  function pull(n, depth) {
    const ins = vin.get(n.id);
    if (ins && depth < 64) for (const d of ins) {
      const S = state.nodes.get(d.from); if (!S || S._stamp === stamp) continue;
      const sd = DEFS[S.type];
      if (sd.compute && !sd.create && !sd.exec && !sd.noPull) { S._stamp = stamp; pull(S, depth + 1); evalNode(S, ctx.currentTime); }
    }
    applyInputs(n);
  }
  function later(sec, n, out, ok) { timers.push({ at: nowMs() + Math.max(0, +sec || 0) * 1000, n, out, ok }); }
  function fireNow(n, out) { steps = 0; n._ran = nowMs(); fire(n, out); }
  const alive = (n) => state.nodes.get(n.id) === n;

  function runEvents() {
    steps = 0;
    const T = nowMs() / 1000, all = [...state.nodes.values()];
    if (startPending) { startPending = false; all.filter((n) => n.type === 'ev_start').forEach((n) => fireNow(n, 0)); }
    for (const n of all) {
      const def = DEFS[n.type]; if (!def.poll) continue;
      let r = null; try { r = def.poll(n, T, env); } catch (e) {}
      if (r != null) { n._ran = nowMs(); fire(n, r); }
    }
    if (timers.length) {
      const due = timers.filter((x) => x.at <= nowMs());
      for (const x of due) timers.splice(timers.indexOf(x), 1);
      due.forEach((x) => { if (alive(x.n) && (!x.ok || x.ok())) { x.n._ran = nowMs(); fire(x.n, x.out); } });
    }
    runTimers();
    while (keyEvents.length) {
      const k = keyEvents.shift();
      all.filter((n) => n.type === 'ev_key' && String(n.params.key).toLowerCase() === k).forEach((n) => { n._ran = nowMs(); fire(n, 0); });
    }
    let guard = 0;
    while ((varEvents.length || sigEvents.length) && guard++ < 400) {
      if (varEvents.length) {
        const e = varEvents.shift();
        for (const n of state.nodes.values()) if (n.type === 'ev_var' && (!n.params.name || n.params.name === e.name)) {
          n.vout = [e.old, e.now]; n._evName = e.name; n._ran = nowMs(); fire(n, 0);
        }
      } else {
        const e = sigEvents.shift();
        for (const n of state.nodes.values()) if (n.type === 'ev_signal' && String(n.params.name) === e.name) {
          n.vout = n.vout.map((_, i) => (e.vals[i] === undefined ? null : e.vals[i]));
          n._from = e.from || null;
          n._got = (n._got || 0) + 1; n._ran = nowMs(); fire(n, 0);
        }
      }
    }
    if (guard >= 400) log('อีเวนต์ตัวแปร/สัญญาณเกิดต่อกันมากเกินไปในเฟรมเดียว จึงหยุดไว้ก่อน — ตรวจดูว่าสัญญาณส่งหาตัวเองวนไม่รู้จบหรือไม่', 'error');
    varEvents.length = 0; sigEvents.length = 0;
  }

  /* ================= บันทึก / โหลด / ประวัติ ================= */
  function serialize(forHistory) {
    // นิยามสัญญาณที่ไฟล์นี้ใช้ แนบไปด้วย → เปิดไฟล์ .json ที่อื่นได้สัญญาณครบ
    const used = [...new Set([...state.nodes.values()].filter(isSigNode).map((n) => n.params.name))].map(sigDef).filter(Boolean);
    return {
      app: 'SoundNode', v: 4, author: 'น้ำ กรวิชญ์', preset: state.preset,
      ...(used.length && !forHistory ? { signals: used.map(normSig) } : {}),
      vars: state.vars.map((v) => { const o = normVar(v); if (forHistory) delete o.value; return o; }),
      nodes: [...state.nodes.values()].map((n) => ({ id: n.id, type: n.type, x: n.x, y: n.y, title: n.title, params: n.params })),
      conns: state.conns.map((c) => [c.from, c.fp, c.to, c.tp]),
    };
  }
  let saveT = 0, pendingLabel = null;
  function save(label) {
    if (label) pendingLabel = label;
    clearTimeout(saveT);
    saveT = setTimeout(flushSave, 250);
  }
  function flushSave() {
    clearTimeout(saveT); saveT = 0;
    if (closed) return;
    const data = serialize();
    if (SH) { try { localStorage.setItem(DOC_KEY(DOC_ID), JSON.stringify(data)); } catch (e) {} }
    else {
      try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {}
      if (docs.list[docs.cur]) { docs.list[docs.cur].data = data; persistDocs(); }
    }
    record(pendingLabel || 'แก้ไขกราฟ'); pendingLabel = null;
  }

  /* ---------- แท็บไฟล์: เปิดได้หลายไฟล์ ทำงานทีละไฟล์ (แท็บที่เลือก = ไฟเขียว) ---------- */
  const DOCS_KEY = 'soundnode.docs';
  const docs = { list: [], cur: 0 };
  const newDocId = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const BLANK = () => ({ app: 'SoundNode', v: 4, preset: null, vars: [], nodes: [], conns: [] });
  // ภาพรวมของไฟล์ที่เก็บไว้ ในรูปเดียวกับ snapNow() (ไม่รวมค่าตัวแปร) ใช้ตรวจว่าแก้ไขแล้วยังไม่บันทึกไหม
  const snapOf = (data) => JSON.stringify({ ...data, vars: (data.vars || []).map((v) => { const o = { ...v }; delete o.value; return o; }) });
  function persistDocs() {
    try { localStorage.setItem(DOCS_KEY, JSON.stringify({ cur: docs.cur, list: docs.list.map((d) => ({ id: d.id, name: d.name, named: !!d.named, data: d.data })) })); } catch (e) {}
  }
  // เก็บสถานะของแท็บปัจจุบัน (กราฟ ประวัติ มุมมอง) ก่อนสลับไปแท็บอื่น
  function stashDoc() {
    const d = docs.list[docs.cur]; if (!d) return;
    flushPendingSave();
    d.data = serialize(); d.hist = { list: hist.list.slice(), idx: hist.idx }; d.clean = cleanSnap; d.view = { ...state.view };
  }
  function openDoc(i, opt = {}) {
    const d = docs.list[i]; if (!d) return;
    docs.cur = i;
    const data = d.data || BLANK();
    state.preset = PRESETS.some((p) => p.id === data.preset) ? data.preset : null;
    hist.restoring = true;
    loadGraph(data, { label: opt.label || 'เปิดแท็บ “' + d.name + '”' });
    hist.restoring = false;
    clearTimeout(saveT); saveT = 0; pendingLabel = null;
    if (d.hist) { hist.list = d.hist.list; hist.idx = d.hist.idx; } else { hist.list = []; hist.idx = -1; record(opt.label || 'เปิด “' + d.name + '”'); }
    cleanSnap = d.clean != null ? d.clean : snapNow();
    renderInfo(); markPreset();
    if (d.view) { Object.assign(state.view, d.view); applyView(); drawWires(); } else requestAnimationFrame(() => fitView());
    persistDocs(); renderTabs(); updateDock(); closeHelp();
    if (!userPaused && ctx.state !== 'running') ctx.resume();
  }
  function switchDoc(i) {
    if (i === docs.cur || !docs.list[i]) return;
    stashDoc(); openDoc(i);
    log('สลับไปไฟล์ “' + docs.list[i].name + '” (ไฟล์อื่นหยุดทำงาน)', 'sys');
  }
  function newDoc(name, data) {
    stashDoc();
    let k = 1; while (docs.list.some((d) => d.name === 'ไฟล์ใหม่ ' + k)) k++;
    const d = { id: newDocId(), name: name || 'ไฟล์ใหม่ ' + k, named: !!name, data: data || BLANK() };
    docs.list.push(d);
    openDoc(docs.list.length - 1, { label: data ? 'เปิดไฟล์ ' + d.name : 'สร้างไฟล์ใหม่' });
    if (!data) { toast('สร้าง “' + d.name + '” แล้ว — คลิกขวาที่พื้นที่ว่างเพื่อเพิ่มโหนด'); log('สร้างไฟล์ใหม่ “' + d.name + '”', 'sys'); }
    return d;
  }
  function closeDoc(i) {
    const d = docs.list[i]; if (!d) return;
    const dirty = i === docs.cur ? !!cleanSnap && snapNow() !== cleanSnap : d.clean != null && !!d.data && snapOf(d.data) !== d.clean;
    if (dirty && !confirm(`“${d.name}” ยังมีการแก้ไขที่ยังไม่ได้บันทึกเป็นไฟล์ .json — ปิดแท็บนี้เลยไหม?`)) return;
    if (docs.list.length === 1) {               // ปิดแท็บสุดท้าย → เหลือไฟล์ว่างหนึ่งแท็บ
      docs.list = [{ id: newDocId(), name: 'ไฟล์ใหม่ 1', named: false, data: BLANK() }];
      openDoc(0, { label: 'สร้างไฟล์ใหม่' }); log('ปิดแท็บ “' + d.name + '”', 'sys');
      return;
    }
    if (i === docs.cur) {
      docs.list.splice(i, 1);
      openDoc(Math.min(i, docs.list.length - 1));
    } else {
      docs.list.splice(i, 1);
      if (i < docs.cur) docs.cur--;
      persistDocs(); renderTabs();
    }
    log('ปิดแท็บ “' + d.name + '”', 'sys');
  }
  function renameDoc(i, span) {
    const d = SH ? SH.get(DOC_ID) : docs.list[i]; if (!d) return;
    const inp = el('input', 'ftin'); inp.value = d.name; inp.spellcheck = false;
    span.replaceWith(inp); inp.focus(); inp.select();
    let fin = false;
    const done = (ok) => {
      if (fin) return; fin = true;
      const v = inp.value.trim();
      if (ok && v) { if (SH) SH.rename(DOC_ID, v, true); else { d.name = v; d.named = true; persistDocs(); } }
      renderTabs();
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    inp.addEventListener('blur', () => done(true));
  }
  const ftList = $('#ftlist');
  function renderTabs() {
    if (!ftList || closed) return;               // index.html รุ่นเก่า (ยังไม่มีแถบแท็บ)
    const live = ctx.state === 'running';
    // ไฟเขียว = กำลังทำงาน (หลายแท็บพร้อมกันได้) · จุดเทา = เปิดอยู่แต่ปิดเสียง · วงโปร่ง = ยังไม่ได้เปิด
    const tabs = SH ? SH.tabs().map((t) => (t.id === DOC_ID ? { ...t, live } : t))
      : docs.list.map((d, i) => ({ id: i, name: d.name, cur: i === docs.cur, loaded: i === docs.cur, live: i === docs.cur && live }));
    ftList.innerHTML = '';
    tabs.forEach((d, i) => {
      const on = d.cur;
      const t = el('div', 'ftab' + (on ? ' on' : '') + (d.loaded ? ' loaded' : '') + (d.live ? ' live' : ''));
      t.title = (d.live ? '● กำลังทำงานอยู่' : d.loaded ? '● เปิดอยู่ (ปิดเสียง)' : SH ? 'ยังไม่ได้เปิด — คลิกเพื่อเปิดและเริ่มทำงาน' : 'หยุดอยู่ — คลิกเพื่อเปิดและเริ่มทำงาน')
        + ' — ' + d.name + (on ? ' · ดับเบิลคลิกเพื่อเปลี่ยนชื่อ' : '');
      t.innerHTML = '<i class="run"></i><span class="ftn"></span><button class="ftx" title="ปิดแท็บ">×</button>';
      const nm = t.querySelector('.ftn'); nm.textContent = d.name;
      t.addEventListener('click', (e) => { if (!e.target.closest('.ftx') && !e.target.closest('.ftin')) (SH ? SH.switchTo(d.id) : switchDoc(i)); });
      nm.addEventListener('dblclick', () => { if (on) renameDoc(i, nm); });
      t.querySelector('.ftx').addEventListener('click', (e) => { e.stopPropagation(); SH ? SH.close(d.id) : closeDoc(i); });
      ftList.appendChild(t);
    });
    const a = ftList.querySelector('.ftab.on'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  window.SN_renderTabs = renderTabs;
  if ($('#ftadd')) $('#ftadd').addEventListener('click', () => (SH ? SH.newDoc() : newDoc()));
  const docName = () => (SH ? (SH.get(DOC_ID) || {}).name : (docs.list[docs.cur] || {}).name) || '';
  // ชื่อแท็บตามการทดลองที่โหลด (ถ้ายังไม่ได้ตั้งชื่อเอง)
  function nameDocFromPreset() {
    if (SH) { SH.rename(DOC_ID, curTitle(), false); return; }
    const d = docs.list[docs.cur]; if (!d || d.named) return;
    d.name = curTitle(); persistDocs(); renderTabs();
  }

  const hist = { list: [], idx: -1, restoring: false };
  let cleanSnap = '';
  const snapNow = () => JSON.stringify(serialize(true));
  function record(label) {
    if (hist.restoring) return;
    const snap = snapNow();
    if (hist.idx >= 0 && hist.list[hist.idx].snap === snap) return;
    hist.list.splice(hist.idx + 1);
    hist.list.push({ label, snap, time: new Date() });
    if (hist.list.length > 100) hist.list.shift();
    hist.idx = hist.list.length - 1;
    updateDock();
  }
  function goHist(i) {
    if (i < 0 || i >= hist.list.length || i === hist.idx) return;
    flushPendingSave();
    hist.idx = i;
    const d = JSON.parse(hist.list[i].snap);
    const vals = new Map(state.vars.map((v) => [v.name, v.value]));
    d.vars.forEach((v) => { v.value = vals.has(v.name) ? vals.get(v.name) : v.min || 0; });
    hist.restoring = true;
    state.preset = d.preset;
    loadGraph(d, { noStart: true });
    flushSave();
    hist.restoring = false;
    renderInfo(); markPreset(); updateDock(); closePop();
  }
  function flushPendingSave() { if (pendingLabel || saveT) { clearTimeout(saveT); saveT = 0; if (!hist.restoring) flushSave(); } }
  const undo = () => { flushPendingSave(); goHist(hist.idx - 1); };
  const redo = () => goHist(hist.idx + 1);
  const markClean = () => { cleanSnap = snapNow(); updateDock(); };

  function loadGraph(data, opt = {}) {
    clearAll();
    state.vars = (data.vars || []).map(normVar);
    renderVars();
    // สัญญาณที่ไฟล์นี้ใช้ → เพิ่มเข้าโปรเจกต์ (ไฟล์รุ่นก่อนไม่มีนิยาม: สร้างให้จากจำนวนพารามิเตอร์)
    const sigIn = (data.signals || []).map(normSig), auto = new Map();
    (data.nodes || []).forEach((nd) => {
      const pr = nd.params || nd.p || {};
      if ((nd.type === 'signal' || nd.type === 'ev_signal') && pr.name && !sigIn.some((s) => s.name === pr.name) && !sigDef(pr.name))
        auto.set(pr.name, Math.max(auto.get(pr.name) || 0, Math.min(8, +pr.count || 0)));
    });
    for (const [name, c] of auto) sigIn.push({ name, params: Array.from({ length: c }, (_, i) => ({ name: 'ค่า ' + (i + 1), type: 'any' })) });
    mergeSigDefs(sigIn);
    const map = {};
    (data.nodes || []).forEach((nd) => {
      const n = addNode(nd.type, nd.x, nd.y, nd.params || nd.p || {}, { title: nd.title, batch: true, id: nd.id });
      if (n) map[nd.id] = n.id;
    });
    (data.conns || []).forEach((c) => {
      let [a, ap, b, bp] = Array.isArray(c) ? c : [c.from, c.fp, c.to, c.tp];
      if (typeof ap === 'number') ap = 'a' + ap;
      if (typeof bp === 'number') bp = 'a' + bp;
      if (map[a] && map[b]) connect(map[a], ap, map[b], bp, true);
    });
    resync(); drawWires();
    if (!opt.noStart) startPending = true;
    save(opt.label);
  }

  /* ================= วาดโหนด ================= */
  const PORT_TIP = { a: 'พอร์ตสัญญาณเสียง', v: 'พอร์ตค่าตัวเลข', x: 'จุดเชื่อมดำเนินการ (ลำดับการทำงาน)' };
  function makePort(dir, p) {
    const e = el('div', `port ${dir} ${kindOf(p)}`); e.dataset.p = p;
    e.title = PORT_TIP[kindOf(p)];
    return e;
  }

  function renderNode(n) {
    const def = DEFS[n.type], cat = CATS[def.cat];
    const e = el('div', 'node' + (def.create ? '' : ' calc') + (def.exec ? ' ex' : '') + ' cat-' + def.cat);
    e.dataset.id = n.id; e.style.setProperty('--c', cat.color); e.style.setProperty('--ink', cat.ink);
    const h = el('div', 'nh', `<span class="ord"></span><span class="ic">${cat.icon}</span><span class="nt"></span><button class="nq" title="โหนดนี้คืออะไร ใช้งานอย่างไร">?</button><button class="nx" title="ลบโหนด (Delete)">×</button>`);
    h.querySelector('.nt').textContent = n.title;
    h.title = def.desc + ' — ดับเบิลคลิกเพื่อเปลี่ยนชื่อ';
    n.ordEl = h.querySelector('.ord');
    e.appendChild(h);
    const b = el('div', 'nb'); e.appendChild(b);
    n.rows = {}; n.ctl = {}; n.readout = null; n.view = null;

    // แถวจุดเชื่อมดำเนินการ ▶ (เข้าซ้ายบน / ออกขวา)
    if (def.exec) {
      const outs = def.exec.outs, rows = Math.max(def.exec.in ? 1 : 0, outs.length);
      for (let i = 0; i < rows; i++) {
        const r = el('div', 'row xr'), L = el('span'), R = el('span');
        if (i === 0 && def.exec.in) r.appendChild(makePort('in', 'xi'));
        if (outs[i] != null) { R.textContent = outs[i]; r.appendChild(makePort('out', 'x' + i)); }
        r.append(L, R); b.appendChild(r);
      }
    }
    const outs = [...def.outputs.map((l, i) => ['a' + i, l]), ...voutsOf(n).map((l, i) => ['v' + i, l])];
    const rows = Math.max(def.inputs.length, outs.length);
    for (let i = 0; i < rows; i++) {
      const r = el('div', 'row');
      const L = el('span'), R = el('span');
      if (def.inputs[i] != null) { L.textContent = def.inputs[i]; r.appendChild(makePort('in', 'a' + i)); }
      if (outs[i]) { R.textContent = outs[i][1]; R.className = kindOf(outs[i][0]) === 'v' ? 'vo' : ''; r.appendChild(makePort('out', outs[i][0])); }
      r.append(L, R); b.appendChild(r);
    }
    def.params.forEach((d) => { if (shownParam(n, d)) b.appendChild(paramRow(n, d)); });

    if (def.view) {
      const W = 192, H = def.viewH || 80, s = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
      const cv = el('canvas', 'view'); cv.width = W * s; cv.height = H * s; cv.style.height = H + 'px';
      const g = cv.getContext('2d'); g.setTransform(s, 0, 0, s, 0, 0);
      n.view = { cv, g, W, H };
      b.appendChild(cv);
    }
    if ((def.view && def.view !== 'response' && def.view !== 'watch') || def.readout) {
      n.readout = el('div', 'readout', '&nbsp;'); b.appendChild(n.readout);
      if (def.seekable) n.readout.addEventListener('pointerdown', (ev) => {
        const bar = ev.target.closest('.seek'); if (!bar) return;
        ev.stopPropagation();
        const r = bar.getBoundingClientRect(), i = n.audio.info();
        n.audio.seek(clamp((ev.clientX - r.left) / r.width, 0, 1) * i.dur);
        n.readout.innerHTML = def.readout(n);
      });
    }

    h.querySelector('.nx').addEventListener('click', (ev) => { ev.stopPropagation(); removeNode(n.id); });
    h.querySelector('.nq').addEventListener('click', (ev) => { ev.stopPropagation(); showHelp(n); });
    h.addEventListener('dblclick', () => renameNode(n));

    n.el = e; placeNode(n);
    world.appendChild(e);
  }

  // สร้างหน้าตาโหนดใหม่ (เช่น เพิ่ม/ลบสาขา) โดยคงเส้นที่ยังต่อได้
  function rebuildNode(n) {
    const old = n.el, sel = state.sel.has(n.id);
    renderNode(n); old.remove();
    if (sel) n.el.classList.add('sel');
    for (const k of n.driven) n.rows[k] && n.rows[k].classList.add('driven');
    for (const k in n.ctl) n.ctl[k](n.pe[k]);
    graphChanged(); drawWires();
  }

  const placeNode = (n) => { n.el.style.transform = `translate(${n.x}px, ${n.y}px)`; };
  const decimals = (step) => { const s = String(step); return s.includes('.') ? s.split('.')[1].length : 0; };
  const rangeMin = (n, d) => (d.minKey ? +n.params[d.minKey] : d.min);
  const rangeMax = (n, d) => (d.maxKey ? +n.params[d.maxKey] : d.max);
  const stopKeys = (inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && inp.tagName !== 'TEXTAREA') inp.blur(); e.stopPropagation(); });

  function paramRow(n, d) {
    if (d.kind === 'cases') return casesBlock(n, d);
    if (d.kind === 'counter') return counterBlock(n, d);
    const r = el('div', 'prm' + (d.kind === 'area' ? ' area' : '') + (d.kind === 'button' ? ' btnrow' : ''));
    if (hasPort(d)) r.appendChild(makePort('in', 'p:' + d.key));
    const dn = DEFS[n.type], label = (dn.plabel && dn.plabel(n, d, env)) || d.label;
    const lab = el('label'); lab.textContent = label; lab.title = label; r.appendChild(lab);
    n.rows[d.key] = r;
    const v = n.params[d.key];

    if (d.kind === 'range') {
      const dec = decimals(d.step);
      const fmt = (x) => (+x).toFixed(dec);
      const rnd = (x) => +(Math.round(x / d.step) * d.step).toFixed(dec);
      const toS = (x) => { const a = rangeMin(n, d), b = rangeMax(n, d); return d.log ? (Math.log(x / a) / Math.log(b / a)) * 1000 : ((x - a) / (b - a || 1)) * 1000; };
      const fromS = (y) => { const a = rangeMin(n, d), b = rangeMax(n, d); return d.log ? a * Math.pow(b / a, y / 1000) : a + (y / 1000) * (b - a); };
      const s = el('input', 'rng'); s.type = 'range'; s.min = 0; s.max = 1000; s.step = 'any'; s.value = toS(v);
      const num = el('input', 'num'); num.type = 'number'; num.step = d.step; num.value = fmt(v);
      s.addEventListener('input', () => { const x = clamp(rnd(fromS(+s.value)), rangeMin(n, d), rangeMax(n, d)); num.value = fmt(x); setParam(n, d.key, x, false); });
      s.addEventListener('change', () => setParam(n, d.key, n.params[d.key], true));
      num.addEventListener('change', () => {
        let x = parseFloat(num.value);
        if (isNaN(x)) { num.value = fmt(n.params[d.key]); return; }
        if (!d.minKey) x = clamp(x, d.min, d.max);
        num.value = fmt(x); s.value = toS(x); setParam(n, d.key, x, true);
      });
      stopKeys(num);
      n.ctl[d.key] = (x) => { s.value = toS(x); num.value = fmt(x); };
      r.append(s, num);
    } else if (d.kind === 'num') {
      const num = el('input', 'num wide'); num.type = 'number'; num.step = 'any'; num.value = v;
      num.addEventListener('change', () => {
        const x = parseFloat(num.value);
        if (isNaN(x)) { num.value = n.params[d.key]; return; }
        setParam(n, d.key, x, true);
        DEFS[n.type].params.filter((o) => o.minKey === d.key || o.maxKey === d.key).forEach((o) => n.ctl[o.key] && n.ctl[o.key](n.params[o.key]));
      });
      stopKeys(num);
      n.ctl[d.key] = (x) => { num.value = typeof x === 'number' ? +x.toFixed(4) : x; };
      r.appendChild(num);
    } else if (d.kind === 'wire') {
      // ช่องที่ต้องต่อเส้นเท่านั้น (ไม่มีช่องพิมพ์)
      const sp = el('span', 'wirehint wide');
      const paint = (x) => { const ok = Array.isArray(x); sp.classList.toggle('ok', ok); sp.innerHTML = ok ? esc(nice(x)) : '⚠ ' + esc(d.hint || 'ต้องต่อเส้น'); };
      paint(n.pe[d.key]);
      n.ctl[d.key] = paint;
      r.appendChild(sp);
    } else if (d.kind === 'anyval') {
      // ช่องค่าที่รับได้ทั้งตัวเลขและข้อความ (ค่าในรายการ)
      const tx = el('input', 'txt wide'); tx.type = 'text'; tx.spellcheck = false; tx.value = v;
      tx.placeholder = 'ตัวเลข หรือข้อความ';
      const parse = (s) => { s = s.trim(); return s !== '' && isFinite(s) ? +s : s; };
      tx.addEventListener('change', () => setParam(n, d.key, parse(tx.value), true));
      stopKeys(tx);
      n.ctl[d.key] = (x) => { if (document.activeElement !== tx) tx.value = Array.isArray(x) ? nice(x) : x == null ? '' : typeof x === 'number' ? +x.toFixed(4) : x; };
      r.appendChild(tx);
    } else if (d.kind === 'text') {
      const tx = el('input', 'txt wide'); tx.type = 'text'; tx.value = v; tx.spellcheck = false;
      tx.addEventListener('input', () => setParam(n, d.key, tx.value, false));
      tx.addEventListener('change', () => setParam(n, d.key, tx.value, true));
      stopKeys(tx);
      r.appendChild(tx);
    } else if (d.kind === 'area') {
      const ta = el('textarea', 'ta'); ta.value = v; ta.spellcheck = false;
      ta.addEventListener('input', () => setParam(n, d.key, ta.value, false));
      ta.addEventListener('change', () => setParam(n, d.key, ta.value, true));
      stopKeys(ta);
      r.appendChild(ta);
    } else if (d.kind === 'button') {
      const bt = el('button', 'evbtn wide'); bt.textContent = d.text || 'กด';
      bt.addEventListener('click', () => {
        if (!d.act) return fireNow(n, 0);
        n.audio[d.act]();
        if (d.act === 'restart' && !n.params.play && !n.driven.has('play')) { setParam(n, 'play', true, false); n.ctl.play && n.ctl.play(true); }
      });
      r.appendChild(bt);
    } else if (d.kind === 'file') {
      // รายการ: ไฟล์ในโปรเจกต์ (audio/) · ไฟล์ที่เลือกจากเครื่อง · เปิดไฟล์จากเครื่อง…
      const sel = el('select', 'dd wide fsel'); sel.title = 'เลือกไฟล์เสียง';
      const LIB = window.SN_LIBRARY || [];
      const paint = (name) => {
        sel.innerHTML = '';
        const add = (val, txt, parent = sel) => { const o = el('option'); o.value = val; o.textContent = txt; parent.appendChild(o); };
        if (!name) add('', '— เลือกไฟล์เสียง —');
        if (LIB.length) { const g = el('optgroup'); g.label = 'ไฟล์ในโปรเจกต์ (audio/)'; LIB.forEach(([p, t]) => add(p, '♪ ' + t, g)); sel.appendChild(g); }
        if (name && !LIB.some(([p]) => p === name)) { const g = el('optgroup'); g.label = 'จากเครื่องนี้'; add(name, '♪ ' + name, g); sel.appendChild(g); }
        add('__pick', '📂 เปิดไฟล์จากเครื่อง…');
        sel.value = name || '';
        sel.classList.toggle('has', !!name);
      };
      paint(v);
      sel.addEventListener('change', () => {
        const val = sel.value;
        if (val === '__pick') {
          sel.value = n.params.file || '';
          const fi = el('input'); fi.type = 'file'; fi.accept = 'audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.webm';
          fi.addEventListener('change', () => fi.files[0] && loadAudioFile(n, fi.files[0]));
          fi.click();
          return;
        }
        if (ctx.state !== 'running') ctx.resume();
        setParam(n, 'file', val, true); paint(val);
        log('เลือกไฟล์เสียง ' + val, 'sys', n);
      });
      n.ctl[d.key] = paint;
      r.appendChild(sel);
    } else if (d.kind === 'sigdef') {
      // เลือกสัญญาณของโปรเจกต์ (สร้างใหม่ได้จากที่นี่)
      const sel = el('select', 'dd wide');
      const fill = () => {
        const defs = sigDefs(), cur = n.params[d.key];
        sel.innerHTML = '';
        const add = (v, t) => { const o = el('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
        if (!cur || !defs.some((s) => s.name === cur)) add(cur || '', cur ? cur + ' (ไม่มีในโปรเจกต์)' : '— เลือกสัญญาณ —');
        defs.forEach((s) => add(s.name, '📡 ' + s.name + (s.params.length ? ` (${s.params.length})` : '')));
        add('__new', '＋ สร้างสัญญาณใหม่…');
        sel.value = cur || '';
      };
      fill(); n.refreshVars = fill;
      sel.addEventListener('change', () => {
        let v = sel.value;
        if (v === '__new') {
          const nm = (prompt('ชื่อสัญญาณใหม่ของโปรเจกต์', newSigName()) || '').trim();
          if (!nm) { fill(); return; }
          if (!sigDef(nm)) { sigOpen.add(nm); setSigDefs([...sigDefs(), { name: nm, params: [{ name: 'ค่า', type: 'num' }] }]); }
          v = nm;
          if (panels && !panels.left) setPanels(true, panels.right);
        }
        n.params[d.key] = n.pe[d.key] = v;
        syncSigNode(n); refreshVarNodes(); save('เลือกสัญญาณ “' + v + '”');
      });
      r.appendChild(sel);
    } else if (d.kind === 'select' || d.kind === 'varselect' || d.kind === 'localselect' || d.kind === 'listsel' || d.kind === 'sigselect' || d.kind === 'timersel') {
      const sel = el('select', 'dd wide');
      const dyn = d.kind !== 'select';
      const namesOf = (type) => [...new Set([...state.nodes.values()].filter((o) => o.type === type).map((o) => String(o.params.name)))].map((s) => [s, s]);
      const fill = () => {
        let opts = d.kind === 'varselect' ? state.vars.map((x) => [x.name, x.name])
          : d.kind === 'listsel' ? state.vars.filter((x) => x.type === 'list').map((x) => [x.name, x.name])
          : d.kind === 'localselect' ? namesOf('setlocal')
          : d.kind === 'sigselect' ? namesOf('signal')
          : d.kind === 'timersel' ? namesOf('timer_start')
          : d.options;
        if (d.any) opts = [['', '— ทุกตัวแปร —'], ...opts];
        sel.innerHTML = '';
        if (dyn && !opts.some(([o]) => o === n.params[d.key])) {
          const o = el('option'); o.value = n.params[d.key];
          const none = d.kind === 'listsel' ? '— เลือกตัวแปรรายการ / ต่อเส้น ◆ —' : d.kind === 'sigselect' ? '— เลือกสัญญาณ —' : d.kind === 'timersel' ? '— เลือกตัวจับเวลา —' : '— เลือกตัวแปร —';
          o.textContent = n.params[d.key] ? n.params[d.key] + ' (ยังไม่มี)' : none; sel.appendChild(o);
        }
        opts.forEach(([val, txt]) => { const o = el('option'); o.value = val; o.textContent = txt; sel.appendChild(o); });
        sel.value = n.params[d.key];
      };
      fill();
      if (dyn) n.refreshVars = fill;
      sel.addEventListener('change', () => setParam(n, d.key, sel.value, true));
      r.appendChild(sel);
    } else if (d.kind === 'toggle') {
      const [on, off] = d.labels || ['เปิด', 'ปิด'];
      const t = el('button', 'tg wide'); t.appendChild(document.createTextNode(''));
      const paint = (val) => { t.classList.toggle('on', !!val); t.lastChild.textContent = val ? on : off; };
      paint(v);
      t.addEventListener('click', () => { if (n.driven.has(d.key)) return; setParam(n, d.key, !n.params[d.key], true); paint(n.params[d.key]); });
      n.ctl[d.key] = paint;
      r.appendChild(t);
    }
    if (hasPort(d)) { r._src = el('span', 'src'); r.appendChild(r._src); }
    return r;
  }

  // กรณีของ “หลายสาขา”: แต่ละกรณีมีจุดออก ▶ ของตัวเอง เพิ่ม/ลบได้
  function casesBlock(n, d) {
    const box = el('div', 'cases');
    const cs = n.params[d.key];
    const sym = n.params.mode === 'lt' ? 'ถ้า x <' : 'ถ้า x =';
    cs.forEach((c, i) => {
      const r = el('div', 'prm case');
      const lab = el('label'); lab.textContent = `${i + 1} · ${sym}`;
      const num = el('input', 'num wide'); num.type = 'number'; num.step = 'any'; num.value = c;
      num.addEventListener('change', () => { const x = parseFloat(num.value); if (isNaN(x)) { num.value = cs[i]; return; } cs[i] = x; save('แก้ค่าของสาขา ' + (i + 1)); });
      stopKeys(num);
      r.append(lab, num, makePort('out', 'x' + (i + 1)));
      box.appendChild(r);
    });
    const ctl = el('div', 'casectl');
    const add = el('button', 'cbtn', '+ เพิ่มสาขา'), rm = el('button', 'cbtn', '− ลบสาขา');
    add.addEventListener('click', () => { cs.push(cs.length ? cs[cs.length - 1] + 1 : 1); rebuildNode(n); save('เพิ่มสาขา'); });
    rm.addEventListener('click', () => {
      if (!cs.length) return;
      const p = 'x' + cs.length;
      state.conns.filter((c) => c.from === n.id && c.fp === p).forEach((c) => removeConn(c.id, true));
      cs.pop(); rebuildNode(n); save('ลบสาขา');
    });
    rm.disabled = !cs.length;
    ctl.append(add, rm); box.appendChild(ctl);
    return box;
  }

  // ปุ่ม + / − สำหรับพารามิเตอร์ที่เพิ่มได้ (ประกอบรายการ, ส่งสัญญาณ, เมื่อได้รับสัญญาณ)
  function counterBlock(n, d) {
    const ctl = el('div', 'casectl');
    const add = el('button', 'cbtn', d.add || '+ เพิ่ม'), rm = el('button', 'cbtn', d.rm || '− ลบ');
    const cnt = () => +n.params[d.key] || 0;
    const setCount = (c) => { n.params[d.key] = c; n.pe[d.key] = c; rebuildNode(n); };
    add.addEventListener('click', () => {
      if (cnt() >= d.max) { toast(`เพิ่มได้สูงสุด ${d.max} ช่อง`); return; }
      setCount(cnt() + 1); save(d.add ? d.add.replace(/^\+\s*/, '') : 'เพิ่มพารามิเตอร์');
    });
    rm.addEventListener('click', () => {
      const c = cnt() - 1; if (c < (d.min || 0)) return;
      const pk = d.prefix ? d.prefix + c : null;
      state.conns.filter((x) => (pk && x.to === n.id && x.tp === 'p:' + pk) || (d.vouts && x.from === n.id && x.fp === 'v' + c)).forEach((x) => removeConn(x.id, true));
      if (pk && n.driven.has(pk)) release(n, pk);
      setCount(c); save(d.rm ? d.rm.replace(/^−\s*/, '') : 'ลบพารามิเตอร์');
    });
    add.disabled = cnt() >= d.max; rm.disabled = cnt() <= (d.min || 0);
    ctl.append(add, rm);
    return ctl;
  }

  /* ================= โหลดไฟล์เสียงเข้าโหนด ================= */
  async function loadAudioFile(n, f, quiet) {
    if (f.size > 200e6) { toast('ไฟล์ใหญ่เกินไป (เกิน 200 MB)'); return; }
    try {
      if (ctx.state !== 'running') ctx.resume();
      const buf = await window.SN_AUDIO.put(ctx, f.name, await f.arrayBuffer());
      if (!alive(n)) return;
      setParam(n, 'file', f.name, !quiet);
      n.ctl.file && n.ctl.file(f.name);
      if (!n.params.play) { setParam(n, 'play', true, false); n.ctl.play && n.ctl.play(true); }
      const msg = `เปิดไฟล์เสียง ${f.name} (${buf.duration.toFixed(1)} วินาที · ${buf.numberOfChannels === 1 ? 'โมโน' : 'สเตอริโอ'} · ${(buf.sampleRate / 1000).toFixed(1)} kHz)`;
      toast('♪ ' + msg); log(msg, 'sys', n);
    } catch (e) {
      toast('อ่านไฟล์นี้ไม่ได้ — ลองไฟล์ mp3 หรือ wav'); log('อ่านไฟล์เสียง ' + f.name + ' ไม่ได้: ' + (e.message || e), 'error', n);
    }
  }

  /* ================= การ์ดวิธีใช้ (ปุ่ม ? ข้างปุ่ม ×) ================= */
  const helpEl = $('#help');
  function showHelp(n) {
    if (!helpEl.hidden && helpEl._id === n.id) { closeHelp(); return; }
    const def = DEFS[n.type], cat = CATS[def.cat];
    const P = [];
    if (def.exec) {
      if (def.exec.in) P.push(['x', 'เข้า', 'รับงานจากเส้นขาว (ลำดับการทำงาน)']);
      def.exec.outs.forEach((o) => P.push(['x', 'ออก', o || 'ทำงานต่อ']));
      if (def.cases) P.push(['x', 'ออก', 'สาขาตามค่าที่ตั้ง (เพิ่ม/ลบได้)']);
    }
    def.inputs.forEach((l) => P.push(['a', 'เข้า', 'เสียง: ' + l]));
    def.outputs.forEach((l) => P.push(['a', 'ออก', 'เสียง: ' + l]));
    def.params.filter((d) => hasPort(d) && shownParam(n, d)).forEach((d) => P.push(['v', 'เข้า', d.label]));
    voutsOf(n).forEach((l) => P.push(['v', 'ออก', l]));
    const SYM = { x: '▶', a: '●', v: '◆' };
    const steps = def.help || [cat.use];
    helpEl.innerHTML = `
      <div class="hh" style="--c:${cat.color};--ink:${cat.ink}"><span class="ic">${cat.icon}</span><b></b><button class="hx" title="ปิด (Esc)">×</button></div>
      <div class="hb">
        <div class="hcat" style="--c:${cat.color}"><i></i>${esc(cat.name)} · ${esc(cat.th)}</div>
        ${n.title !== def.title ? `<div class="hren">ชื่อในกราฟ: ${esc(n.title)}</div>` : ''}
        <p class="hdesc">${esc(def.desc)}</p>
        <h5>วิธีใช้</h5>
        <ol>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        ${def.help ? `<div class="huse"><b>${esc(cat.name)}:</b> ${esc(cat.use)}</div>` : ''}
        ${P.length ? `<h5>จุดเชื่อม</h5><div class="hports">${P.map(([k, d, l]) => `<div class="hp ${k}"><span class="sym">${SYM[k]}</span><span class="dir">${d}</span><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
      </div>`;
    helpEl.querySelector('.hh b').textContent = def.title;
    helpEl.querySelector('.hx').addEventListener('click', closeHelp);
    helpEl._id = n.id; helpEl.hidden = false;
    // วางการ์ดข้างโหนด (ขวา ถ้าไม่พอจึงไปซ้าย)
    const cr = canvas.getBoundingClientRect(), nr = n.el.getBoundingClientRect(), w = helpEl.offsetWidth, h = helpEl.offsetHeight;
    let x = nr.right - cr.left + 12;
    if (x + w > cr.width - 8) x = nr.left - cr.left - w - 12;
    helpEl.style.left = clamp(x, 8, cr.width - w - 8) + 'px';
    helpEl.style.top = clamp(nr.top - cr.top, 8, cr.height - h - 8) + 'px';
  }
  function closeHelp() { helpEl.hidden = true; helpEl._id = null; }

  /* ================= บันทึก (Log) ที่แผงขวา ================= */
  const logs = [], LOG_MAX = 500, logList = $('#logList');
  const LV = { info: 'ข้อมูล', warn: 'คำเตือน', error: 'ข้อผิดพลาด', sys: 'ระบบ' };
  let rightTab = 'info', logUnread = 0;
  const tstr = (d) => d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  function log(msg, level = 'info', n) {
    msg = String(msg); if (!LV[level]) level = 'info';
    const nid = n ? n.id : null, last = logs[logs.length - 1];
    if (last && last.msg === msg && last.level === level && last.nid === nid) {
      last.count++; last.t = new Date(); paintLog(last);           // ข้อความซ้ำติดกัน → รวมบรรทัดพร้อมตัวนับ
    } else {
      const e = { msg, level, nid, title: n ? n.title : '', color: n ? CATS[DEFS[n.type].cat].color : null, t: new Date(), count: 1 };
      const atBottom = logList.scrollHeight - logList.scrollTop - logList.clientHeight < 30;
      e.el = el('div', 'lg lv-' + level);
      logs.push(e); paintLog(e); logList.appendChild(e.el);
      if (logs.length > LOG_MAX) logs.shift().el.remove();
      if (atBottom) logList.scrollTop = logList.scrollHeight;
      $('#logEmpty').hidden = true;
    }
    $('#logCount').textContent = logs.length + ' รายการ';
    if (rightTab !== 'log' && level !== 'sys') { logUnread++; const b = $('#logBadge'); b.hidden = false; b.textContent = logUnread > 99 ? '99+' : logUnread; }
  }
  function paintLog(e) {
    e.el.innerHTML = `<span class="lt">${tstr(e.t)}</span><span class="lb">${LV[e.level]}</span>`
      + (e.nid ? `<button class="lsrc" style="--c:${e.color}" title="ไปที่โหนดนี้"></button>` : '')
      + `<span class="lm"></span>${e.count > 1 ? `<span class="lc">×${e.count}</span>` : ''}`;
    e.el.querySelector('.lm').textContent = e.msg;
    const s = e.el.querySelector('.lsrc');
    if (s) { s.textContent = e.title; s.addEventListener('click', () => { const n = state.nodes.get(e.nid); if (n) { selectOnly(n.id); centerOn(n); } else toast('โหนดนี้ถูกลบไปแล้ว'); }); }
  }
  function clearLog() { logs.forEach((e) => e.el.remove()); logs.length = 0; $('#logCount').textContent = '0 รายการ'; $('#logEmpty').hidden = false; }
  function setRightTab(t) {
    rightTab = t;
    document.querySelectorAll('.rtabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    $('#info').hidden = t !== 'info'; $('#logPane').hidden = t !== 'log';
    $('[data-a="log"]').classList.toggle('on', t === 'log');
    if (t === 'log') { logUnread = 0; $('#logBadge').hidden = true; logList.scrollTop = logList.scrollHeight; }
  }
  document.querySelectorAll('.rtabs button').forEach((b) => b.addEventListener('click', () => setRightTab(b.dataset.t)));
  $('#logClear').addEventListener('click', clearLog);
  $('#logFilter').addEventListener('change', (e) => { logList.dataset.f = e.target.value; });

  /* ================= จอภาพสดในแท็บบันทึก: สะท้อนภาพจากโหนดสเปกตรัม/ออสซิลโลสโคป/มาตรวัด ================= */
  const monList = $('#monList'), monItems = new Map();   // id → { n, cv, g, ro }
  const MON_ORDER = { fft: 0, scope: 1, meter: 2, response: 3, watch: 4 };
  let monOpen = localStorage.getItem('soundnode.mon') !== '0';
  $('#monitor').classList.toggle('closed', !monOpen);
  $('#monHead').addEventListener('click', () => {
    monOpen = !monOpen; $('#monitor').classList.toggle('closed', !monOpen);
    try { localStorage.setItem('soundnode.mon', monOpen ? '1' : '0'); } catch (e) {}
  });
  function syncMonitor() {
    const want = [...state.nodes.values()].filter((n) => n.view)
      .sort((a, b) => (MON_ORDER[DEFS[a.type].view] ?? 9) - (MON_ORDER[DEFS[b.type].view] ?? 9) || a.y - b.y);
    const ids = want.map((n) => n.id).join(',');
    if (ids === monList.dataset.ids && want.every((n) => monItems.get(n.id).n === n)) {
      want.forEach((n) => { const m = monItems.get(n.id); if (m.t.textContent !== n.title) m.t.textContent = n.title; });
      return;
    }
    monList.dataset.ids = ids; monList.innerHTML = ''; monItems.clear();
    want.forEach((n) => {
      const cat = CATS[DEFS[n.type].cat], it = el('div', 'mon');
      const hd = el('button', 'monh'); hd.title = 'ไปที่โหนดนี้'; hd.style.setProperty('--c', cat.color);
      const t = el('span', 'mt'); t.textContent = n.title; hd.append(el('i'), t);
      hd.addEventListener('click', () => { selectOnly(n.id); centerOn(n); });
      const cv = el('canvas', 'monv'); cv.width = n.view.cv.width; cv.height = n.view.cv.height;
      cv.style.aspectRatio = `${n.view.W} / ${n.view.H}`;
      const ro = el('div', 'monro');
      it.append(hd, cv, ro); monList.appendChild(it);
      monItems.set(n.id, { n, cv, g: cv.getContext('2d'), ro, t });
    });
    $('#monCount').textContent = want.length ? want.length + ' จอ' : '';
    if (!want.length) monList.innerHTML = '<div class="monempty">ยังไม่มีโหนดสเปกตรัม ออสซิลโลสโคป หรือมาตรวัดในกราฟ — เพิ่มจากหมวด “วิเคราะห์” แล้วภาพจะแสดงที่นี่</div>';
  }
  function drawMonitor(tick) {
    if (tick % 30 === 1) syncMonitor();
    if (!monOpen || rightTab !== 'log' || !panels.right) return;
    for (const m of monItems.values()) {
      m.g.clearRect(0, 0, m.cv.width, m.cv.height);
      m.g.drawImage(m.n.view.cv, 0, 0);
      if (tick % 6 === 0 && m.n.readout && m.ro.innerHTML !== m.n.readout.innerHTML) m.ro.innerHTML = m.n.readout.innerHTML;
    }
  }

  /* ================= เส้นเชื่อม ================= */
  function portPos(id, dir, p) {
    const n = state.nodes.get(id);
    const pe = n && n.el.querySelector(`.port.${dir}[data-p="${p}"]`);
    if (!pe) return { x: n ? n.x : 0, y: n ? n.y : 0 };
    let x = pe.offsetLeft + pe.offsetWidth / 2, y = pe.offsetTop + pe.offsetHeight / 2, o = pe.offsetParent;
    while (o && o !== n.el) { x += o.offsetLeft + o.clientLeft; y += o.offsetTop + o.clientTop; o = o.offsetParent; }
    return { x: n.x + x + n.el.clientLeft, y: n.y + y + n.el.clientTop };
  }

  function curve(a, b) {
    const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
  }
  function midpoint(a, b) {
    const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
    return { x: 0.125 * a.x + 0.375 * (a.x + dx) + 0.375 * (b.x - dx) + 0.125 * b.x, y: 0.5 * a.y + 0.5 * b.y };
  }
  const wireColor = (c) => (c.kind === 'x' ? EXEC_COL : CATS[DEFS[state.nodes.get(c.from).type].cat].color);

  let wireEls = new Map();
  function drawWires() {
    let s = '';
    for (const c of state.conns) {
      const A = state.nodes.get(c.from); if (!A || !state.nodes.get(c.to)) continue;
      const pa = portPos(c.from, 'out', c.fp), pb = portPos(c.to, 'in', c.tp), d = curve(pa, pb);
      c._mid = midpoint(pa, pb); c._lit = false;
      s += `<g class="wg ${c.kind}" data-id="${c.id}"><path class="wire ${c.kind}" d="${d}" stroke="${wireColor(c)}"/><path class="flowline ${c.kind}" d="${d}"/><path class="hit" d="${d}"><title>คลิกเพื่อลบเส้น · คลิกขวาเพื่อดูเมนู</title></path></g>`;
    }
    wg.innerHTML = s;
    wireEls = new Map();
    wg.querySelectorAll('.wg').forEach((g) => wireEls.set(g.dataset.id, g));
    world.querySelectorAll('.port.live').forEach((p) => p.classList.remove('live'));
    for (const c of state.conns) {
      const A = state.nodes.get(c.from), B = state.nodes.get(c.to);
      const pa = A && A.el.querySelector(`.port.out[data-p="${c.fp}"]`), pb = B && B.el.querySelector(`.port.in[data-p="${c.tp}"]`);
      if (pa) pa.classList.add('live'); if (pb) pb.classList.add('live');
    }
  }

  /* ================= โหมดแสดงการไหล ================= */
  const tapBuf = new Float32Array(256);
  function updateFlow(tick) {
    // เส้นดำเนินการ: เส้นสว่างวาบเมื่อมีการทำงานผ่าน + โหนดเรืองแสงตอนกำลังทำงาน (แสดงตลอด)
    const T = nowMs();
    for (const n of state.nodes.values()) {
      const on = !!n._ran && T - n._ran < 280;
      if (on !== !!n._lit) { n._lit = on; n.el.classList.toggle('run', on); }
    }
    for (const c of state.conns) {
      if (c.kind !== 'x') continue;
      const on = !!c._t && T - c._t < 420;
      if (on !== !!c._lit) { c._lit = on; const g = wireEls.get(c.id); if (g) g.classList.toggle('pulse', on); }
    }
    if (!state.flow) return;
    // สัญญาณเสียง: ความเร็วการไหลตามความดัง, หยุดไหลเมื่อเงียบ
    if (tick % 8 === 0) {
      const lv = new Map();
      for (const c of state.conns) {
        if (c.kind !== 'a') continue;
        const key = c.from + c.fp;
        if (!lv.has(key)) {
          const n = state.nodes.get(c.from), tap = n && n.taps[portNum(c.fp)];
          let s = 0;
          if (tap && ctx.state === 'running') { tap.getFloatTimeDomainData(tapBuf); for (let i = 0; i < 256; i++) s += tapBuf[i] * tapBuf[i]; }
          lv.set(key, Math.sqrt(s / 256));
        }
        const g = wireEls.get(c.id); if (!g) continue;
        const r = lv.get(key), db = 20 * Math.log10(r + 1e-9), idle = r < 2e-4;
        const dur = (0.35 + (1 - clamp((db + 60) / 60, 0, 1)) * 1.2).toFixed(2) + 's';
        g.classList.toggle('idle', idle);
        const fl = g.children[1];
        if (fl.style.animationDuration !== dur) fl.style.animationDuration = dur;
      }
    }
    // ค่าตัวเลข: แสดงค่าบนกลางเส้น
    if (tick % 6 === 0) {
      let s = '';
      for (const c of state.conns) {
        if (c.kind !== 'v' || !c._mid) continue;
        const n = state.nodes.get(c.from); if (!n) continue;
        const val = n.vout[portNum(c.fp)], off = val == null;
        const g = wireEls.get(c.id); if (g) g.classList.toggle('idle', off);
        const txt = off ? '—' : Array.isArray(val) ? `[${val.length} ค่า]` : fmtV(val), w = txt.length * 6.2 + 10, col = off ? '#55555f' : CATS[DEFS[n.type].cat].color;
        s += `<g transform="translate(${c._mid.x},${c._mid.y})"><rect x="${-w / 2}" y="-8" width="${w}" height="16" rx="8" fill="#141417" stroke="${col}" stroke-opacity=".6"/><text text-anchor="middle" y="3.5" fill="${col}">${txt}</text></g>`;
      }
      wl.innerHTML = s;
    }
  }

  function setFlow(on) {
    state.flow = on;
    canvas.classList.toggle('flow', on);
    $('#btnFlow').classList.toggle('on', on);
    if (!on) wl.innerHTML = '';
    try { localStorage.setItem('soundnode.flow', on ? '1' : '0'); } catch (e) {}
  }

  /* ================= มุมมอง (เลื่อน / ซูม) ================= */
  function applyView() {
    const { x, y, k } = state.view;
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    const M = 120 * k, m = 24 * k;
    canvas.style.backgroundSize = `${M}px ${M}px, ${M}px ${M}px, ${m}px ${m}px, ${m}px ${m}px`;
    canvas.style.backgroundPosition = `${x}px ${y}px`;
    $('#zv').textContent = Math.round(k * 100) + '%';
  }
  function toWorld(cx, cy) {
    const r = canvas.getBoundingClientRect(), v = state.view;
    return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k };
  }
  function fitView(ids) {
    const list = ids && ids.size ? [...ids].map((i) => state.nodes.get(i)).filter(Boolean) : [...state.nodes.values()];
    if (!list.length) { state.view = { x: 60, y: 60, k: 1 }; applyView(); return; }
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const n of list) {
      x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x + n.el.offsetWidth); y1 = Math.max(y1, n.y + n.el.offsetHeight);
    }
    const r = canvas.getBoundingClientRect(), pad = 48, top = 44, bottom = 70;
    const k = clamp(Math.min((r.width - pad * 2) / (x1 - x0), (r.height - top - bottom) / (y1 - y0)), 0.25, 1.25);
    state.view = { k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: top + (r.height - top - bottom - (y1 - y0) * k) / 2 - y0 * k };
    applyView();
  }
  function zoomTo(k2, cx, cy) {
    const r = canvas.getBoundingClientRect(), v = state.view;
    const mx = cx == null ? r.width / 2 : cx, my = cy == null ? r.height / 2 : cy;
    k2 = clamp(k2, 0.25, 2.5);
    v.x = mx - ((mx - v.x) * k2) / v.k; v.y = my - ((my - v.y) * k2) / v.k; v.k = k2;
    applyView();
  }
  function centerOn(n) {
    const r = canvas.getBoundingClientRect(), v = state.view;
    v.x = r.width / 2 - (n.x + n.el.offsetWidth / 2) * v.k;
    v.y = r.height / 2 - (n.y + n.el.offsetHeight / 2) * v.k;
    applyView();
  }

  /* ================= การเลือกโหนด ================= */
  function setSelection(set) {
    for (const id of state.sel) if (!set.has(id)) { const n = state.nodes.get(id); if (n) n.el.classList.remove('sel'); }
    state.sel = new Set([...set].filter((id) => state.nodes.has(id)));
    for (const id of state.sel) state.nodes.get(id).el.classList.add('sel');
    updateSelInfo();
  }
  const selectOnly = (id) => setSelection(new Set(id ? [id] : []));
  const toggleSel = (id) => { const s = new Set(state.sel); if (s.has(id)) s.delete(id); else s.add(id); setSelection(s); };
  function updateSelInfo() {
    const box = $('#selinfo'), k = state.sel.size;
    box.hidden = k < 2;
    if (k >= 2) box.innerHTML = `เลือก <b>${k}</b> โหนด · ลากเพื่อย้ายพร้อมกัน · Ctrl+C คัดลอก · Ctrl+D ทำสำเนา · Delete ลบ`;
  }

  /* ================= เมาส์ ================= */
  function track(e, move, up) {
    const id = e.pointerId;
    const mm = (ev) => { if (ev.pointerId === id) move(ev); };
    const uu = (ev) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', mm); window.removeEventListener('pointerup', uu); window.removeEventListener('pointercancel', uu);
      if (up) up(ev);
    };
    window.addEventListener('pointermove', mm); window.addEventListener('pointerup', uu); window.addEventListener('pointercancel', uu);
  }

  const isUi = (t) => t.closest('#dock, #pop, #menu, #hint, #selinfo, #help, .edge, #recpill');
  let lastMouse = null, suppressCtx = 0;
  canvas.addEventListener('pointermove', (e) => { lastMouse = toWorld(e.clientX, e.clientY); });
  canvas.addEventListener('pointerleave', () => { lastMouse = null; });

  canvas.addEventListener('pointerdown', (e) => {
    const t = e.target;
    if (isUi(t)) return;
    if (e.button === 1 || e.button === 2) { if (e.button === 1) e.preventDefault(); startPan(e); return; } // ปุ่มกลาง/ขวา ลาก = เลื่อนมุมมอง
    if (e.button !== 0) return;
    closeMenu(); closePop();
    if (t.classList.contains('port')) return startWire(e, t);
    const nodeEl = t.closest('.node');
    if (nodeEl) {
      const id = nodeEl.dataset.id, add = e.shiftKey || e.ctrlKey || e.metaKey;
      if (add) { toggleSel(id); if (!state.sel.has(id)) return; }
      else if (!state.sel.has(id)) selectOnly(id);
      if (!t.closest('input, select, textarea, button, canvas.view')) startDrag(e, id, add);
      return;
    }
    startMarquee(e);   // เริ่มบนพื้นที่ว่างหรือบนเส้นก็ได้ (คลิกเส้นเฉยๆ ยังลบเส้นเหมือนเดิม)
  });

  canvas.addEventListener('click', (e) => {
    const g = e.target.closest && e.target.closest('.wg');
    if (g && e.target.classList.contains('hit')) removeConn(g.dataset.id);
  });

  function startPan(e) {
    const sx = e.clientX, sy = e.clientY, vx = state.view.x, vy = state.view.y;
    let moved = false;
    track(e, (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      if (!moved) { moved = true; canvas.classList.add('panning'); closeMenu(); closeHelp(); }
      state.view.x = vx + ev.clientX - sx; state.view.y = vy + ev.clientY - sy; applyView();
    }, () => { canvas.classList.remove('panning'); if (moved) suppressCtx = nowMs(); });
  }

  function startDrag(e, id, additive) {
    const w0 = toWorld(e.clientX, e.clientY), sx = e.clientX, sy = e.clientY;
    const starts = [...state.sel].map((i) => state.nodes.get(i)).filter(Boolean).map((n) => ({ n, x: n.x, y: n.y }));
    let moved = false;
    track(e, (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      if (!moved) { moved = true; closeHelp(); const n = state.nodes.get(id); if (n) world.appendChild(n.el); }
      const m = toWorld(ev.clientX, ev.clientY), dx = m.x - w0.x, dy = m.y - w0.y;
      for (const s of starts) { s.n.x = Math.round((s.x + dx) / 4) * 4; s.n.y = Math.round((s.y + dy) / 4) * 4; placeNode(s.n); }
      drawWires();
    }, () => {
      if (moved) save(starts.length > 1 ? `ย้าย ${starts.length} โหนด` : 'ย้ายโหนด');
      else if (!additive) selectOnly(id);
    });
  }

  // ลากบนพื้นที่ว่าง = กรอบเลือกหลายโหนด (กด Shift ค้างเพื่อเลือกเพิ่ม)
  function startMarquee(e) {
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    const base = add ? new Set(state.sel) : new Set();
    if (!add) selectOnly(null);
    const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, box = $('#marquee');
    let on = false;
    track(e, (ev) => {
      const x = ev.clientX - r.left, y = ev.clientY - r.top;
      if (!on && Math.hypot(x - sx, y - sy) < 4) return;
      on = true; box.hidden = false;
      const x0 = Math.min(sx, x), y0 = Math.min(sy, y), w = Math.abs(x - sx), h = Math.abs(y - sy);
      box.style.left = x0 + 'px'; box.style.top = y0 + 'px'; box.style.width = w + 'px'; box.style.height = h + 'px';
      const a = toWorld(x0 + r.left, y0 + r.top), b = toWorld(x0 + w + r.left, y0 + h + r.top);
      const next = new Set(base);
      for (const n of state.nodes.values()) {
        if (n.x < b.x && n.x + n.el.offsetWidth > a.x && n.y < b.y && n.y + n.el.offsetHeight > a.y) next.add(n.id);
      }
      setSelection(next);
    }, () => { box.hidden = true; });
  }

  function startWire(e, portEl) {
    e.preventDefault(); e.stopPropagation();
    const nid = portEl.closest('.node').dataset.id, p = portEl.dataset.p;
    const dir = portEl.classList.contains('in') ? 'in' : 'out';
    let anchor = { nid, p, dir };
    if (dir === 'in') { // หยิบเส้นเดิมขึ้นมาย้าย
      const ex = [...state.conns].reverse().find((c) => c.to === nid && c.tp === p);
      if (ex) { removeConn(ex.id); anchor = { nid: ex.from, p: ex.fp, dir: 'out' }; }
    }
    const kind = kindOf(anchor.p);
    const a = portPos(anchor.nid, anchor.dir, anchor.p);
    tmp.setAttribute('stroke', kind === 'x' ? EXEC_COL : CATS[DEFS[state.nodes.get(anchor.nid).type].cat].color);
    tmp.setAttribute('class', 'wire tmp ' + kind);
    tmp.style.display = '';
    document.body.classList.add('wiring-' + anchor.dir, 'wiring-' + kind);
    const upd = (ev) => {
      const m = toWorld(ev.clientX, ev.clientY);
      tmp.setAttribute('d', anchor.dir === 'out' ? curve(a, m) : curve(m, a));
    };
    upd(e);
    track(e, upd, (ev) => {
      tmp.style.display = 'none';
      document.body.classList.remove('wiring-out', 'wiring-in', 'wiring-a', 'wiring-v', 'wiring-x');
      const t = document.elementFromPoint(ev.clientX, ev.clientY);
      const pt = t && t.closest && t.closest('.port');
      if (pt) {
        const nid2 = pt.closest('.node').dataset.id, p2 = pt.dataset.p, dir2 = pt.classList.contains('in') ? 'in' : 'out';
        if (dir2 !== anchor.dir) {
          if (anchor.dir === 'out') connect(anchor.nid, anchor.p, nid2, p2);
          else connect(nid2, p2, anchor.nid, anchor.p);
        }
      } else if (t && canvas.contains(t) && !t.closest('.node') && !isUi(t)) {
        openMenu(ev.clientX, ev.clientY, { ...anchor, kind });
      }
    });
  }

  canvas.addEventListener('wheel', (e) => {
    if (e.target.closest('#menu, #pop')) return; // ให้เลื่อนรายการในเมนูได้
    e.preventDefault(); closeHelp();
    const r = canvas.getBoundingClientRect();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomTo(state.view.k * Math.exp(-dy * 0.0015), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  /* ================= คลิกขวา / เมนู =================
   * ปิดเมนูคลิกขวาของเบราว์เซอร์ (คัดลอก/วาง/ตรวจสอบ) และการลากเลือกข้อความทั้งแอป
   * ยกเว้นช่องพิมพ์ข้อความ — เพื่อให้คลิกขวาบนกราฟเปิดเมนูของ SoundNode ได้ทุกครั้ง
   */
  const isTextField = (t) => t && t.matches && t.matches('input[type=text], textarea');
  const asEl = (t) => (t && t.nodeType === 1 ? t : t && t.parentElement);
  document.addEventListener('contextmenu', (e) => {
    const t = asEl(e.target);
    if (isTextField(t) && !canvas.contains(t)) return;
    e.preventDefault();
    if (nowMs() - suppressCtx < 400) return;           // เพิ่งคลิกขวาลากเลื่อนมุมมอง
    if (!t || !canvas.contains(t) || isUi(t)) return;
    if (window.getSelection) window.getSelection().removeAllRanges();
    const nodeEl = t.closest('.node'), wgEl = t.closest('.wg');
    if (nodeEl) openNodeMenu(e.clientX, e.clientY, nodeEl.dataset.id);
    else if (wgEl) openWireMenu(e.clientX, e.clientY, wgEl.dataset.id);
    else openMenu(e.clientX, e.clientY, null);
  });
  document.addEventListener('selectstart', (e) => { const t = asEl(e.target); if (!(t && t.closest('input, textarea'))) e.preventDefault(); });
  document.addEventListener('copy', (e) => { const t = asEl(document.activeElement); if (!(t && t.closest('input, textarea'))) e.preventDefault(); });

  // หาพอร์ตแรกของโหนดใหม่ที่ต่อกับเส้นที่ลากค้างไว้ได้
  function firstPort(def, pending) {
    if (pending.kind === 'x') {
      if (!def.exec) return null;
      return pending.dir === 'out' ? (def.exec.in ? 'xi' : null) : (def.exec.outs.length ? 'x0' : null);
    }
    if (pending.dir === 'out') {
      if (pending.kind === 'a') return def.inputs.length ? 'a0' : null;
      const d = def.params.find(hasPort); return d ? 'p:' + d.key : null;
    }
    if (pending.kind === 'a') return def.outputs.length ? 'a0' : null;
    return (def.vouts || []).length ? 'v0' : null;
  }

  function showMenu(cx, cy) {
    const r = canvas.getBoundingClientRect();
    menu.hidden = false;
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    menu.style.left = clamp(cx - r.left, 8, r.width - mw - 8) + 'px';
    menu.style.top = clamp(cy - r.top, 8, r.height - mh - 8) + 'px';
  }

  // เมนูคำสั่งสั้นๆ (คลิกขวาบนโหนด / เส้น)
  function actionMenu(cx, cy, title, color, items) {
    menu.innerHTML = '';
    const h = el('div', 'mtitle'); h.textContent = title; menu.appendChild(h);
    items.forEach(([label, fn, danger, key]) => {
      const bt = el('button', danger ? 'danger' : ''); bt.style.setProperty('--c', danger ? '#f0584e' : color);
      bt.appendChild(document.createTextNode(label));
      if (key) bt.appendChild(el('kbd', '', key));
      bt.addEventListener('click', () => { closeMenu(); fn(); });
      menu.appendChild(bt);
    });
    showMenu(cx, cy);
  }

  function renameNode(n) {
    const t = prompt('ชื่อโหนด', n.title);
    if (t && t.trim()) { n.title = t.trim(); n.el.querySelector('.nt').textContent = n.title; graphChanged(); save('เปลี่ยนชื่อโหนด'); }
  }

  function openNodeMenu(cx, cy, id) {
    const n = state.nodes.get(id); if (!n) return;
    if (!state.sel.has(id)) selectOnly(id);
    const k = state.sel.size;
    if (k > 1) {
      actionMenu(cx, cy, `เลือกไว้ ${k} โหนด`, '#ececf2', [
        [`ทำสำเนา ${k} โหนด`, duplicateSel, false, 'Ctrl+D'],
        ['คัดลอก', copySel, false, 'Ctrl+C'],
        ['จัดมุมมองให้เห็นโหนดที่เลือก', () => fitView(state.sel)],
        ['ตัดเส้นทั้งหมดของโหนดที่เลือก', () => { state.conns.filter((c) => state.sel.has(c.from) || state.sel.has(c.to)).forEach((c) => removeConn(c.id, true)); drawWires(); save('ตัดเส้น'); }],
        [`ลบ ${k} โหนด`, () => removeNodes(state.sel), true, 'Delete'],
      ]);
      return;
    }
    actionMenu(cx, cy, n.title, CATS[DEFS[n.type].cat].color, [
      ['ทำสำเนาโหนด', duplicateSel, false, 'Ctrl+D'],
      ['คัดลอก', copySel, false, 'Ctrl+C'],
      ['เปลี่ยนชื่อ', () => renameNode(n)],
      ['ตัดเส้นทั้งหมดของโหนดนี้', () => { state.conns.filter((c) => c.from === id || c.to === id).forEach((c) => removeConn(c.id, true)); drawWires(); save('ตัดเส้น'); }],
      ['ลบโหนด', () => removeNode(id), true, 'Delete'],
    ]);
  }

  function openWireMenu(cx, cy, cid) {
    const c = state.conns.find((o) => o.id === cid); if (!c) return;
    const A = state.nodes.get(c.from), B = state.nodes.get(c.to);
    actionMenu(cx, cy, `${A.title} → ${B.title}`, wireColor(c), [['ลบเส้นนี้', () => removeConn(cid), true]]);
  }

  function openMenu(cx, cy, pending) {
    const pos = toWorld(cx, cy);
    menu.innerHTML = '';
    const KT = { a: 'เพิ่มโหนดแล้วต่อสัญญาณเสียง', v: 'เพิ่มโหนดแล้วต่อค่าตัวเลข', x: 'เพิ่มโหนดแล้วต่อเส้นดำเนินการ' };
    menu.appendChild(el('div', 'mtitle', pending ? KT[pending.kind] : 'เพิ่มโหนด'));
    menu.classList.add('libmenu');
    if (!pending && clip) {
      const bt = el('button', 'paste'); bt.style.setProperty('--c', '#ececf2');
      bt.append(document.createTextNode(`วาง ${clip.nodes.length} โหนดที่คัดลอกไว้`), el('kbd', '', 'Ctrl+V'));
      bt.addEventListener('click', () => { closeMenu(); paste(pos); });
      menu.appendChild(bt);
    }
    const lib = nodeLibrary({
      key: 'menu', compact: true, openAll: !!pending,
      filter: pending ? (type, d) => !!firstPort(d, pending) : null,
      onPick(type, d) {
        const n = addNode(type, pending ? pos.x - (pending.dir === 'out' ? 6 : 204) : pos.x, pos.y - 30);
        if (n && pending) {
          const fp = firstPort(d, pending);
          if (pending.dir === 'out') connect(pending.nid, pending.p, n.id, fp);
          else connect(n.id, fp, pending.nid, pending.p);
        }
        if (n) selectOnly(n.id);
        closeMenu();
      },
      onEscape: closeMenu,
    });
    menu.appendChild(lib.el);
    showMenu(cx, cy);
    lib.focus();
  }

  /* =====================================================================
   *  คลังโหนด: หมวดพับเก็บได้ (▸ ไอคอน ชื่อหมวด จำนวน) + ช่องค้นหา + ปุ่มกรองตามหมวดย่อย
   *  ใช้ทั้งเมนูคลิกขวา (compact) และแผงซ้าย (ลากลงกราฟได้)
   * ===================================================================== */
  const TOPICS = window.SN_TOPICS || [{ id: 'all', name: 'ทั้งหมด', icon: '☰' }];
  const topicOf = (type) => TOPICS.filter((t) => t.types && t.types.includes(type)).map((t) => t.name).join(' ');
  let libTopic = 'all';
  try { const t = localStorage.getItem('soundnode.paltab'); if (TOPICS.some((x) => x.id === t)) libTopic = t; } catch (e) {}
  const FUNNEL = '<svg viewBox="0 0 20 20"><path d="M3.5 4.5 H16.5 L11.5 10.5 V15.5 L8.5 14 V10.5 Z"/></svg>';
  const LOUPE = '<svg viewBox="0 0 20 20"><circle cx="8.5" cy="8.5" r="5"/><path d="M12.2 12.2 L16.5 16.5"/></svg>';
  function nodeLibrary(opt) {
    const KEY = 'soundnode.lib.' + opt.key;
    let open;
    try { open = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { open = new Set(); }
    const keep = () => { try { localStorage.setItem(KEY, JSON.stringify([...open])); } catch (e) {} };
    const root = el('div', 'lib' + (opt.compact ? ' compact' : ''));
    root.innerHTML = `<div class="lbar"><label class="lsearch">${LOUPE}<input type="text" spellcheck="false" placeholder="ค้นหาโหนด…"></label><button class="lfilt" title="กรองตามหมวดย่อย (รายการ ตัวจับเวลา ตัวแปร …)">${FUNNEL}</button></div>
      <div class="lfmenu" hidden></div><div class="lchip" hidden></div><div class="lgroups"></div>`;
    const q = (s) => root.querySelector(s);
    const input = q('.lsearch input'), groupsEl = q('.lgroups'), fmenu = q('.lfmenu'), chip = q('.lchip'), fbtn = q('.lfilt');
    const typesOf = () => {
      const t = TOPICS.find((x) => x.id === libTopic);
      return Object.entries(DEFS).filter(([k, d]) => (!t || !t.types || t.types.includes(k)) && (!opt.filter || opt.filter(k, d)));
    };
    const makeItem = (type, d, cat) => {
      let it;
      if (opt.compact) { it = el('button', 'litem'); it.textContent = d.title; it.title = d.desc; }
      else {
        it = el('div', 'pal', `<span class="sw${d.create ? '' : ' v'}"></span><span><span class="nm"></span><span class="ds"></span></span>`);
        it.querySelector('.nm').textContent = d.title; it.querySelector('.ds').textContent = d.desc;
        it.draggable = true;
        it.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', 'sn:' + type); e.dataTransfer.effectAllowed = 'copy'; });
      }
      it.style.setProperty('--c', cat.color);
      it.dataset.q = (d.title + ' ' + d.desc + ' ' + cat.name + ' ' + topicOf(type) + ' ' + type).toLowerCase();
      it.addEventListener('click', () => opt.onPick(type, d));
      return it;
    };
    let groups = [];
    function build() {
      groupsEl.innerHTML = ''; groups = [];
      const items = typesOf();
      Object.entries(CATS).forEach(([ck, cat]) => {
        const mine = items.filter(([, d]) => d.cat === ck);
        const t = TOPICS.find((x) => x.id === libTopic);
        if (t && t.types) mine.sort((a, b) => t.types.indexOf(a[0]) - t.types.indexOf(b[0]));
        if (!mine.length) return;
        const g = el('div', 'lg'); g.style.setProperty('--c', cat.color);
        const h = el('button', 'lgh', `<span class="larr"></span><span class="lic">${cat.icon || ''}</span><span class="lnm"></span><span class="lcnt"></span>`);
        h.querySelector('.lnm').textContent = cat.name; h.title = cat.th;
        const body = el('div', 'lgb');
        const its = mine.map(([type, d]) => { const it = makeItem(type, d, cat); body.appendChild(it); return it; });
        g.append(h, body); groupsEl.appendChild(g);
        const gr = { key: ck, g, h, its, cnt: h.querySelector('.lcnt') };
        h.addEventListener('click', () => {
          const isOpen = g.classList.toggle('open');
          if (!input.value.trim()) { if (isOpen) open.add(ck); else open.delete(ck); keep(); }
        });
        groups.push(gr);
      });
      apply();
    }
    function apply() {
      const s = input.value.trim().toLowerCase();
      let shown = 0;
      groups.forEach((gr) => {
        let n = 0;
        gr.its.forEach((it) => { const ok = !s || it.dataset.q.includes(s); it.hidden = !ok; if (ok) n++; });
        gr.cnt.textContent = n;
        gr.g.hidden = !n; shown += n;
        gr.g.classList.toggle('open', s ? n > 0 : opt.openAll || open.has(gr.key));
      });
      root.classList.toggle('empty', !shown);
      const t = TOPICS.find((x) => x.id === libTopic);
      chip.hidden = !t || !t.types;
      if (!chip.hidden) { chip.innerHTML = `<span>กรอง: ${t.icon || ''} ${esc(t.name)}</span><button title="ล้างตัวกรอง">×</button>`; chip.querySelector('button').addEventListener('click', () => setTopic('all')); }
      fbtn.classList.toggle('on', !chip.hidden);
    }
    function setTopic(id) {
      libTopic = id; try { localStorage.setItem('soundnode.paltab', id); } catch (e) {}
      fmenu.hidden = true; build();
      if (opt.key !== 'left' && leftLib) leftLib.refresh();     // ตัวกรองใช้ร่วมกันทั้งสองที่
    }
    fbtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!fmenu.hidden) { fmenu.hidden = true; return; }
      fmenu.innerHTML = '';
      TOPICS.forEach((t) => {
        const cnt = Object.entries(DEFS).filter(([k, d]) => (!t.types || t.types.includes(k)) && (!opt.filter || opt.filter(k, d))).length;
        if (!cnt && t.types) return;
        const b = el('button', 'lft' + (t.id === libTopic ? ' on' : ''), `<span class="pi"></span><span class="pn"></span><span class="pc">${cnt}</span>`);
        b.querySelector('.pi').textContent = t.icon || ''; b.querySelector('.pn').textContent = t.name;
        b.addEventListener('click', () => setTopic(t.id));
        fmenu.appendChild(b);
      });
      fmenu.hidden = false;
    });
    input.addEventListener('input', apply);
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const it = groups.flatMap((g) => g.its).find((x) => !x.hidden); if (it) it.click(); }
      else if (e.key === 'Escape') { if (input.value) { input.value = ''; apply(); } else if (opt.onEscape) opt.onEscape(); }
    });
    build();
    return { el: root, focus: () => input.focus(), refresh: build };
  }

  let leftLib = null;
  function buildPalette() {
    const pal = $('#palette');
    pal.innerHTML = '';
    const old = $('#paltabs'); if (old) old.remove();
    leftLib = nodeLibrary({
      key: 'left',
      onPick(type) {
        const r = canvas.getBoundingClientRect();
        const c = toWorld(r.left + r.width / 2, r.top + r.height / 2);
        const jitter = (state.nodes.size % 5) * 16;
        const n = addNode(type, c.x - 105 + jitter, c.y - 70 + jitter);
        if (n) selectOnly(n.id);
      },
    });
    pal.appendChild(leftLib.el);
  }
  function closeMenu() { menu.hidden = true; }
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target)) closeMenu();
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('#dock')) closePop();
    if (!helpEl.hidden && !helpEl.contains(e.target) && !e.target.closest('.nq')) closeHelp();
  });

  /* ================= คัดลอก / วาง / ทำสำเนา ================= */
  let clip = null;
  function copySel(quiet) {
    const ids = [...state.sel]; if (!ids.length) return false;
    const set = new Set(ids);
    clip = {
      nodes: ids.map((id) => { const n = state.nodes.get(id); return { id, type: n.type, x: n.x, y: n.y, title: n.title, params: cloneVal(n.params) }; }),
      conns: state.conns.filter((c) => set.has(c.from) && set.has(c.to)).map((c) => [c.from, c.fp, c.to, c.tp]),
    };
    if (quiet !== true) toast(`คัดลอก ${ids.length} โหนดแล้ว — กด Ctrl+V เพื่อวาง`);
    return true;
  }
  function paste(at) {
    if (!clip || !clip.nodes.length) return;
    const x0 = Math.min(...clip.nodes.map((n) => n.x)), y0 = Math.min(...clip.nodes.map((n) => n.y));
    const off = at ? { x: at.x - x0, y: at.y - y0 } : { x: 40, y: 40 };
    const map = {};
    clip.nodes.forEach((nd) => { const n = addNode(nd.type, nd.x + off.x, nd.y + off.y, nd.params, { title: nd.title, batch: true }); if (n) map[nd.id] = n.id; });
    clip.conns.forEach(([a, ap, b, bp]) => { if (map[a] && map[b]) connect(map[a], ap, map[b], bp, true); });
    if (!at) clip.nodes.forEach((n) => { n.x += 40; n.y += 40; });   // วางซ้ำจะเลื่อนลงทีละขั้น
    resync(); refreshVarNodes(); drawWires();
    setSelection(new Set(Object.values(map)));
    save(`วาง ${Object.keys(map).length} โหนด`);
  }
  function duplicateSel() {
    const keep = clip;
    if (copySel(true)) paste(null);
    clip = keep || clip;
  }

  /* ================= คีย์บอร์ด ================= */
  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod) {
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 'a') { e.preventDefault(); setSelection(new Set(state.nodes.keys())); }
      else if (k === 'c') { e.preventDefault(); copySel(); }
      else if (k === 'v') { e.preventDefault(); paste(lastMouse); }
      else if (k === 'd') { e.preventDefault(); duplicateSel(); }
      else if (k === 's' && e.shiftKey) { e.preventDefault(); saveProject(); }
      else if (k === 's') { e.preventDefault(); exportFile(); }
      else if (k === 'f') { e.preventDefault(); openFind(); }
      return;
    }
    // อีเวนต์ “เมื่อกดแป้นพิมพ์” มาก่อนคีย์ลัด
    if (!e.repeat && [...state.nodes.values()].some((n) => n.type === 'ev_key' && String(n.params.key).toLowerCase() === k)) {
      keyEvents.push(k); e.preventDefault(); return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel.size) { removeNodes(state.sel); e.preventDefault(); }
    else if (k === 'f') fitView();
    else if (k === 'l') setFlow(!state.flow);
    else if (e.key === '[') setPanels(!panels.left, panels.right);
    else if (e.key === ']') setPanels(panels.left, !panels.right);
    else if (e.key === '\\') toggleFull();
    else if (k === 'r') (rec.on ? stopRec() : startRec());
    else if (k === 'p') openReport();
    else if (e.key === 'Escape') { closeMenu(); closePop(); closeHelp(); selectOnly(null); }
    else if (e.key === ' ') { e.preventDefault(); togglePower(); }
    else if (/^[0-9]$/.test(e.key)) { const P = PRESETS[e.key === '0' ? 9 : +e.key - 1]; if (P) applyPreset(P.id); }
  });

  /* ================= แถบเครื่องมือล่าง ================= */
  function openPop(btn, build) {
    if (!pop.hidden && pop._btn === btn) { closePop(); return; }
    pop.innerHTML = ''; pop._btn = btn; build(pop);
    pop.hidden = false;
    const r = canvas.getBoundingClientRect(), b = btn.getBoundingClientRect();
    pop.style.left = clamp(b.left - r.left + b.width / 2 - pop.offsetWidth / 2, 8, r.width - pop.offsetWidth - 8) + 'px';
    pop.style.bottom = (r.bottom - b.top + 8) + 'px';
    btn.classList.add('open');
  }
  function closePop() { if (pop._btn) pop._btn.classList.remove('open'); pop.hidden = true; pop._btn = null; }

  function openFind() {
    openPop($('[data-a="find"]'), (p) => {
      p.appendChild(el('div', 'ptitle', 'ค้นหาโหนดในกราฟ'));
      const inp = el('input', 'msearch'); inp.type = 'text'; inp.placeholder = 'พิมพ์ชื่อโหนด…'; p.appendChild(inp);
      const list = el('div', 'plist'); p.appendChild(list);
      const fill = () => {
        const q = inp.value.trim().toLowerCase();
        list.innerHTML = '';
        const found = [...state.nodes.values()].filter((n) => !q || (n.title + ' ' + DEFS[n.type].title).toLowerCase().includes(q));
        if (!found.length) list.appendChild(el('div', 'pempty', 'ไม่พบโหนด'));
        found.slice(0, 60).forEach((n) => {
          const bt = el('button'); bt.style.setProperty('--c', CATS[DEFS[n.type].cat].color);
          bt.append(document.createTextNode(n.title), el('span', 'pk', CATS[DEFS[n.type].cat].name));
          bt.addEventListener('click', () => { selectOnly(n.id); centerOn(n); closePop(); });
          list.appendChild(bt);
        });
      };
      inp.addEventListener('input', fill);
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const b = list.querySelector('button'); if (b) b.click(); } else if (e.key === 'Escape') closePop(); });
      fill(); setTimeout(() => inp.focus(), 0);
    });
  }
  function openZoom(btn) {
    openPop(btn, (p) => {
      p.appendChild(el('div', 'ptitle', 'ซูม'));
      const list = el('div', 'plist');
      [25, 50, 75, 100, 125, 150, 200].forEach((z) => {
        const bt = el('button', Math.round(state.view.k * 100) === z ? 'cur' : ''); bt.textContent = z + '%';
        bt.addEventListener('click', () => { zoomTo(z / 100); closePop(); });
        list.appendChild(bt);
      });
      const fit = el('button'); fit.append(document.createTextNode('พอดีจอ'), el('kbd', '', 'F'));
      fit.addEventListener('click', () => { fitView(); closePop(); });
      list.appendChild(fit);
      p.appendChild(list);
    });
  }
  function openHist(btn) {
    openPop(btn, (p) => {
      p.appendChild(el('div', 'ptitle', 'ประวัติการแก้ไข <span>คลิกเพื่อย้อนไป</span>'));
      const list = el('div', 'plist hist');
      hist.list.map((h, i) => [h, i]).reverse().forEach(([h, i]) => {
        const bt = el('button', i === hist.idx ? 'cur' : i > hist.idx ? 'future' : '');
        bt.append(document.createTextNode(h.label), el('span', 'pk', h.time.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })));
        bt.addEventListener('click', () => goHist(i));
        list.appendChild(bt);
      });
      p.appendChild(list);
    });
  }
  /* ================= ซ่อน/แสดงแผงซ้าย-ขวา ================= */
  const PANEL_KEY = 'soundnode.panels';
  const panels = (() => { try { return { left: true, right: true, ...JSON.parse(localStorage.getItem(PANEL_KEY) || '{}') }; } catch (e) { return { left: true, right: true }; } })();
  let beforeFull = null;
  function setPanels(left, right) {
    // จุดกึ่งกลางของมุมมองให้อยู่ที่เดิมบนจอ ไม่กระโดดเมื่อพื้นที่กราฟกว้างขึ้น/แคบลง
    const r0 = canvas.getBoundingClientRect(), mid = toWorld(r0.left + r0.width / 2, r0.top + r0.height / 2);
    panels.left = left; panels.right = right;
    document.body.classList.toggle('noleft', !left);
    document.body.classList.toggle('noright', !right);
    $('[data-a="vars"]').classList.toggle('on', left);
    $('[data-a="right"]').classList.toggle('on', right);
    $('[data-a="full"]').classList.toggle('on', !left && !right);
    $('#edgeL').title = (left ? 'ซ่อน' : 'แสดง') + 'แผงซ้าย ( [ )'; $('#edgeR').title = (right ? 'ซ่อน' : 'แสดง') + 'แผงขวา ( ] )';
    try { localStorage.setItem(PANEL_KEY, JSON.stringify({ left, right })); } catch (e) {}
    const r1 = canvas.getBoundingClientRect(), v = state.view;
    v.x = r1.width / 2 - mid.x * v.k; v.y = r1.height / 2 - mid.y * v.k;
    applyView(); drawWires();
  }
  function toggleFull() {
    if (panels.left || panels.right) { beforeFull = { ...panels }; setPanels(false, false); }
    else { const b = beforeFull || { left: true, right: true }; setPanels(b.left, b.right); }
  }
  $('#edgeL').addEventListener('click', () => setPanels(!panels.left, panels.right));
  $('#edgeR').addEventListener('click', () => setPanels(panels.left, !panels.right));

  function updateDock() {
    $('[data-a="undo"]').disabled = hist.idx <= 0;
    $('[data-a="redo"]').disabled = hist.idx >= hist.list.length - 1;
    $('[data-a="save"]').classList.toggle('dirty', !!cleanSnap && snapNow() !== cleanSnap);
  }
  function exportFile() {
    const blob = new Blob([JSON.stringify(serialize(), null, 2)], { type: 'application/json' });
    const nm = docName().replace(/[\\/:*?"<>|]+/g, '-').trim();
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = nm ? nm + '.json' : `soundnode-${state.preset || 'lab'}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    markClean(); toast('บันทึกเป็นไฟล์ ' + a.download + ' แล้ว'); log('บันทึกเป็นไฟล์ ' + a.download, 'sys');
  }

  /* =====================================================================
   *  ส่งออก: อัดเสียง WAV · ภาพกราฟ PNG · รายงานการทดลอง (พิมพ์/บันทึก PDF)
   * ===================================================================== */
  const AUTHOR = 'น้ำ กรวิชญ์';
  const timeTag = () => { const d = new Date(), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  const thaiDate = () => new Date().toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'short' });
  const curTitle = () => { const P = PRESETS.find((p) => p.id === state.preset); return P ? P.title : 'การทดลองของฉัน'; };
  const fileBase = () => 'SoundNode-' + (state.preset || 'lab') + '-' + timeTag();
  function download(blob, name) {
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- อัดเสียงจากเอาต์พุตหลัก (หลังตัวจำกัดเสียง = เสียงที่ได้ยินจริง) ---------- */
  const rec = { on: false, chunks: [[], []], len: 0, sp: null, sink: null, timer: null };
  const REC_MAX_S = 600;
  const recPill = $('#recpill');
  const fmtDur = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function startRec() {
    if (rec.on) return;
    if (ctx.state !== 'running') { userPaused = false; ctx.resume(); }
    rec.chunks = [[], []]; rec.len = 0;
    rec.sp = ctx.createScriptProcessor(4096, 2, 2);
    rec.sink = ctx.createGain(); rec.sink.gain.value = 0;
    rec.sp.onaudioprocess = (e) => {
      if (!rec.on) return;
      const b = e.inputBuffer;
      for (let c = 0; c < 2; c++) rec.chunks[c].push(new Float32Array(b.getChannelData(Math.min(c, b.numberOfChannels - 1))));
      rec.len += b.length;
      if (rec.len >= ctx.sampleRate * REC_MAX_S) { toast('อัดครบ 10 นาทีแล้ว — บันทึกไฟล์ให้อัตโนมัติ'); stopRec(); }
    };
    limiter.connect(rec.sp); rec.sp.connect(rec.sink); rec.sink.connect(ctx.destination);
    rec.on = true; document.body.classList.add('recording');
    recPill.hidden = false; updRec(); rec.timer = setInterval(updRec, 250);
    log('เริ่มอัดเสียง (' + (ctx.sampleRate / 1000).toFixed(1) + ' kHz สเตอริโอ)', 'sys');
  }
  function updRec() { $('#recTime').textContent = fmtDur(rec.len / ctx.sampleRate); }
  function stopRec(discard) {
    if (!rec.on) return;
    rec.on = false; clearInterval(rec.timer); document.body.classList.remove('recording'); recPill.hidden = true;
    try { limiter.disconnect(rec.sp); } catch (e) {}
    rec.sp.disconnect(); rec.sink.disconnect(); rec.sp.onaudioprocess = null;
    const secs = rec.len / ctx.sampleRate;
    if (discard) { log('ยกเลิกการอัดเสียง', 'sys'); return; }
    if (secs < 0.2) { toast('ยังไม่มีเสียงที่อัดไว้ — เปิดเสียง (Space) แล้วลองใหม่'); return; }
    const name = fileBase() + '.wav';
    download(encodeWav(rec.chunks, rec.len, ctx.sampleRate), name);
    rec.chunks = [[], []];
    toast(`⏺ บันทึกเสียง ${fmtDur(secs)} เป็น ${name} แล้ว`);
    log(`บันทึกเสียง ${secs.toFixed(1)} วินาที เป็นไฟล์ ${name}`, 'sys');
  }
  function encodeWav(chunks, len, sr) {
    const nc = 2, buf = new ArrayBuffer(44 + len * nc * 2), dv = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); dv.setUint32(4, 36 + len * nc * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, nc, true); dv.setUint32(24, sr, true);
    dv.setUint32(28, sr * nc * 2, true); dv.setUint16(32, nc * 2, true); dv.setUint16(34, 16, true);
    ws(36, 'data'); dv.setUint32(40, len * nc * 2, true);
    let o = 44;
    for (let k = 0; k < chunks[0].length; k++) {
      const L = chunks[0][k], R = chunks[1][k];
      for (let i = 0; i < L.length; i++) {
        const l = Math.max(-1, Math.min(1, L[i])), r = Math.max(-1, Math.min(1, R[i]));
        dv.setInt16(o, l < 0 ? l * 0x8000 : l * 0x7fff, true); dv.setInt16(o + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true); o += 4;
      }
    }
    return new Blob([buf], { type: 'audio/wav' });
  }
  $('#recStop').addEventListener('click', () => stopRec());
  $('#recCancel').addEventListener('click', () => stopRec(true));

  /* ---------- วาดกราฟโหนดลงภาพ (ไม่ใช้ไลบรารี: อ่านตำแหน่งและสไตล์จริงจากหน้าจอ) ---------- */
  const alphaOf = (c) => { if (!c || c === 'transparent') return 0; const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return 1; const p = m[1].split(/[\s,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };
  function rrect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function paintText(g, text, cs, box, clipBox, align) {
    if (!text) return;
    g.save();
    if (clipBox) { g.beginPath(); g.rect(clipBox.x, clipBox.y, clipBox.w, clipBox.h); g.clip(); }
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    g.fillStyle = cs.color; g.textBaseline = 'middle';
    const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    align = align || cs.textAlign;
    if (align === 'right' || align === 'end') { g.textAlign = 'right'; g.fillText(text, box.x + box.w - pr, box.y + box.h / 2); }
    else if (align === 'center') { g.textAlign = 'center'; g.fillText(text, box.x + box.w / 2, box.y + box.h / 2); }
    else { g.textAlign = 'left'; g.fillText(text, box.x + pl, box.y + box.h / 2); }
    g.restore();
  }
  function paintPort(g, e, cs, b) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, col = cs.borderTopColor;
    g.fillStyle = cs.backgroundColor;
    if (e.classList.contains('x')) {
      const s = e.offsetWidth / 2;
      g.beginPath(); g.moveTo(cx - s * 0.75, cy - s); g.lineTo(cx + s, cy); g.lineTo(cx - s * 0.75, cy + s); g.closePath(); g.fill();
    } else if (e.classList.contains('v')) {
      const s = e.offsetWidth * 0.72;
      g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx + s, cy); g.lineTo(cx, cy + s); g.lineTo(cx - s, cy); g.closePath();
      g.fill(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke();
    } else {
      g.beginPath(); g.arc(cx, cy, e.offsetWidth / 2 - 1, 0, Math.PI * 2); g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke();
    }
  }
  function paintNode(g, n) {
    const k = state.view.k;
    const box = (r) => { const p = toWorld(r.left, r.top); return { x: p.x, y: p.y, w: r.width / k, h: r.height / k }; };
    const range = document.createRange();
    for (const e of [n.el, ...n.el.querySelectorAll('*')]) {
      const tag = e.tagName.toLowerCase();
      if (tag !== 'svg' && e.closest('svg')) continue;
      if (tag === 'option' || tag === 'optgroup') continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const b = box(r);
      g.save(); g.globalAlpha = Math.min(1, parseFloat(cs.opacity) || 1);
      if (e.classList.contains('port')) { paintPort(g, e, cs, b); g.restore(); continue; }
      const rad = cs.borderTopLeftRadius.endsWith('%') ? Math.min(b.w, b.h) / 2 : parseFloat(cs.borderTopLeftRadius) || 0;
      if (alphaOf(cs.backgroundColor) > 0) { g.fillStyle = cs.backgroundColor; rrect(g, b.x, b.y, b.w, b.h, rad); g.fill(); }
      const bw = parseFloat(cs.borderTopWidth) || 0;
      if (bw > 0 && cs.borderTopStyle !== 'none' && alphaOf(cs.borderTopColor) > 0) {
        g.lineWidth = bw; g.strokeStyle = cs.borderTopColor; if (cs.borderTopStyle === 'dashed') g.setLineDash([3, 3]);
        rrect(g, b.x + bw / 2, b.y + bw / 2, b.w - bw, b.h - bw, rad); g.stroke(); g.setLineDash([]);
      }
      if (tag === 'canvas') g.drawImage(e, b.x, b.y, b.w, b.h);
      else if (tag === 'input' && e.type === 'range') {
        const f = (+e.value - +e.min) / ((+e.max - +e.min) || 1), y = b.y + b.h / 2;
        g.fillStyle = '#2c2c33'; rrect(g, b.x, y - 1.5, b.w, 3, 1.5); g.fill();
        const acc = getComputedStyle(n.el).getPropertyValue('--c').trim() || '#8a8a96';
        g.fillStyle = acc; rrect(g, b.x, y - 1.5, b.w * f, 3, 1.5); g.fill();
        g.beginPath(); g.arc(b.x + b.w * f, y, 4.5, 0, Math.PI * 2); g.fillStyle = '#e8e8ee'; g.fill();
      } else if (tag === 'input' || tag === 'textarea') {
        if (tag === 'textarea') {
          const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45, pt = parseFloat(cs.paddingTop) || 0;
          e.value.split('\n').forEach((ln, i) => paintText(g, ln, cs, { x: b.x, y: b.y + pt + i * lh, w: b.w, h: lh }, b));
        } else paintText(g, e.value, cs, b, b);
      } else if (tag === 'select') {
        paintText(g, (e.selectedOptions[0] || {}).textContent || '', cs, { x: b.x, y: b.y, w: b.w - 14, h: b.h }, b, 'left');
        g.strokeStyle = cs.color; g.lineWidth = 1.2; const ax = b.x + b.w - 10, ay = b.y + b.h / 2;
        g.beginPath(); g.moveTo(ax - 3, ay - 1.5); g.lineTo(ax, ay + 1.5); g.lineTo(ax + 3, ay - 1.5); g.stroke();
      } else if (tag === 'svg') {
        if (e._img) g.drawImage(e._img, b.x, b.y, b.w, b.h);
      } else {
        for (const t of e.childNodes) {
          if (t.nodeType !== 3 || !t.textContent.trim()) continue;
          range.selectNodeContents(t); const tr = range.getBoundingClientRect(); if (!tr.width) continue;
          const tb = box(tr);
          paintText(g, t.textContent.replace(/\s+/g, ' ').trim(), cs, { x: tb.x, y: tb.y, w: tb.w + 40, h: tb.h }, cs.overflow === 'visible' ? null : b, 'left');
        }
      }
      g.restore();
    }
  }
  // แปลงไอคอน SVG บนหัวโหนดเป็นภาพก่อนวาด (ต้องรอโหลด จึงเป็น async)
  async function prepIcons(list) {
    const jobs = [];
    for (const n of list) for (const s of n.el.querySelectorAll('svg')) {
      const color = getComputedStyle(s).color;
      const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(s).replace(/currentColor/g, color));
      const im = new Image(); s._img = im;
      jobs.push(new Promise((res) => { im.onload = res; im.onerror = () => { s._img = null; res(); }; im.src = src; }));
    }
    await Promise.all(jobs);
  }
  async function renderGraph(ids, scale = 2) {
    const list = (ids ? [...ids].map((id) => state.nodes.get(id)) : [...state.nodes.values()]).filter(Boolean);
    if (!list.length) return null;
    closeHelp(); closeMenu();
    const wasSel = [...state.sel]; setSelection([]);                      // ไม่ให้กรอบเลือกติดไปในภาพ
    drawWires();
    await prepIcons(list);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const n of list) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.el.offsetWidth); y1 = Math.max(y1, n.y + n.el.offsetHeight); }
    const pad = 40, head = 70, W = x1 - x0 + pad * 2, H = y1 - y0 + pad * 2 + head;
    let s = scale; const maxPx = 12000;
    if (W * s > maxPx || H * s > maxPx) s = Math.min(maxPx / W, maxPx / H);
    const cv = el('canvas'); cv.width = Math.ceil(W * s); cv.height = Math.ceil(H * s);
    const g = cv.getContext('2d'); g.scale(s, s);
    g.fillStyle = '#151518'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.045)';
    for (let x = 12; x < W; x += 24) for (let y = head + 12; y < H; y += 24) g.fillRect(x, y, 1.2, 1.2);
    const SANS = '"IBM Plex Sans Thai", Inter, system-ui, sans-serif';
    g.fillStyle = '#ececf2'; g.font = '700 20px ' + SANS; g.textBaseline = 'alphabetic'; g.fillText(curTitle(), pad, 38);
    g.fillStyle = '#8a8a96'; g.font = '12px ' + SANS;
    g.fillText(`${thaiDate()} · ${list.length} โหนด · SoundNode ห้องแล็บฟิสิกส์เสียง · โดย ${AUTHOR}`, pad, 58);
    g.fillStyle = '#2a2a31'; g.fillRect(pad, head - 2, W - pad * 2, 1);
    g.save(); g.translate(pad - x0, pad + head - y0);
    const inc = new Set(list.map((n) => n.id));
    g.lineCap = 'round';
    for (const c of state.conns) {
      if (!inc.has(c.from) || !inc.has(c.to)) continue;
      const p = wg.querySelector(`g[data-id="${c.id}"] path.wire`); if (!p) continue;
      const cs = getComputedStyle(p);
      g.globalAlpha = parseFloat(cs.opacity) || 1; g.strokeStyle = p.getAttribute('stroke'); g.lineWidth = parseFloat(cs.strokeWidth) || 2;
      g.stroke(new Path2D(p.getAttribute('d')));
    }
    g.globalAlpha = 1;
    for (const n of list) paintNode(g, n);
    g.restore();
    g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.06)'; g.font = '700 30px ' + SANS; g.fillText('โหนดกราฟเสียง', W - pad, H - 18);
    setSelection(wasSel);
    return cv;
  }
  async function exportPng(ids) {
    toast('กำลังสร้างภาพ…');
    const cv = await renderGraph(ids, 2);
    if (!cv) { toast('ยังไม่มีโหนดในกราฟ'); return; }
    const name = fileBase() + (ids ? '-selected' : '') + '.png';
    cv.toBlob((b) => { download(b, name); toast(`🖼 บันทึกภาพ ${cv.width}×${cv.height} px เป็น ${name} แล้ว`); log(`บันทึกภาพกราฟ${ids ? ' (เฉพาะโหนดที่เลือก)' : ''} เป็นไฟล์ ${name}`, 'sys'); }, 'image/png');
  }
  // ภาพจอวิเคราะห์ทุกจอ (สเปกตรัม รูปคลื่น มาตรวัด) รวมเป็นภาพเดียว
  function exportScopes() {
    const vs = [...state.nodes.values()].filter((n) => n.view);
    if (!vs.length) { toast('ยังไม่มีโหนดสเปกตรัม ออสซิลโลสโคป หรือมาตรวัด'); return; }
    const S = 3, cw = 480, pad = 24, head = 56, gap = 18, lab = 34;
    const hs = vs.map((n) => (cw * n.view.H) / n.view.W);
    const W = cw + pad * 2, H = head + pad + hs.reduce((a, h) => a + h + lab + gap, 0);
    const cv = el('canvas'); cv.width = W * S; cv.height = H * S; const g = cv.getContext('2d'); g.scale(S, S);
    const SANS = '"IBM Plex Sans Thai", Inter, system-ui, sans-serif';
    g.fillStyle = '#151518'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ececf2'; g.font = '700 16px ' + SANS; g.fillText(curTitle(), pad, 30);
    g.fillStyle = '#8a8a96'; g.font = '11px ' + SANS; g.fillText(`${thaiDate()} · SoundNode · โดย ${AUTHOR}`, pad, 47);
    let y = head + pad / 2;
    vs.forEach((n, i) => {
      g.fillStyle = CATS[DEFS[n.type].cat].color; g.fillRect(pad, y + 6, 7, 7);
      g.fillStyle = '#e8e8ee'; g.font = '600 12px ' + SANS; g.fillText(n.title, pad + 13, y + 13);
      g.fillStyle = '#9a9aa6'; g.font = '11px "JetBrains Mono", monospace'; g.textAlign = 'right';
      g.fillText(n.readout ? n.readout.textContent.trim() : '', W - pad, y + 13); g.textAlign = 'left';
      y += lab - 10;
      g.fillStyle = '#0e0e11'; g.fillRect(pad, y, cw, hs[i]); g.drawImage(n.view.cv, pad, y, cw, hs[i]);
      y += hs[i] + gap;
    });
    const name = fileBase() + '-scopes.png';
    cv.toBlob((b) => { download(b, name); toast('📈 บันทึกภาพจอวิเคราะห์เป็น ' + name + ' แล้ว'); log('บันทึกภาพจอวิเคราะห์ ' + vs.length + ' จอ เป็นไฟล์ ' + name, 'sys'); }, 'image/png');
  }

  /* ---------- รายงานการทดลอง: หน้าพิมพ์สีอ่อน ขนาด A4 → พิมพ์ หรือ “บันทึกเป็น PDF” ---------- */
  function paramText(n, d) {
    const v = n.pe[d.key];
    let s;
    if (d.kind === 'toggle') s = (d.labels || ['เปิด', 'ปิด'])[v ? 0 : 1];
    else if (d.kind === 'select') s = ((d.options || []).find(([k]) => String(k) === String(v)) || [0, v])[1];
    else if (typeof v === 'number') s = fmtV(v);
    else if (Array.isArray(v)) s = nice(v);
    else s = String(v ?? '');
    return n.driven.has(d.key) ? s + ' ◆' : s;
  }
  let reportFrame = null;
  async function openReport() {
    toast('กำลังเตรียมรายงาน…');
    const P = PRESETS.find((p) => p.id === state.preset), info = P ? P.info : null;
    const graph = await renderGraph(null, 1.6);
    const gsrc = graph ? graph.toDataURL('image/png') : '';
    const views = [...state.nodes.values()].filter((n) => n.view).map((n) => ({ t: n.title, src: n.view.cv.toDataURL('image/png'), ro: n.readout ? n.readout.textContent.trim() : '' }));
    const nodes = [...state.nodes.values()].filter((n) => n.type !== 'note').sort((a, b) => a.x - b.x || a.y - b.y);
    const notes = [...state.nodes.values()].filter((n) => n.type === 'note').map((n) => n.params.text).filter(Boolean);
    const rows = nodes.map((n) => {
      const def = DEFS[n.type], cat = CATS[def.cat];
      const ps = def.params.filter((d) => d.label && shownParam(n, d) && !['button', 'cases', 'area', 'counter'].includes(d.kind)).map((d) => `<span>${esc(d.label)} = <b>${esc(paramText(n, d))}</b></span>`);
      if (def.cases) ps.push(`<span>สาขา = <b>${esc((n.params.cases || []).join(', '))}</b></span>`);
      return `<tr><td><i style="background:${cat.color}"></i>${esc(n.title)}</td><td>${esc(cat.name)}</td><td class="ps">${ps.join(' ') || '—'}</td></tr>`;
    }).join('');
    const vrows = state.vars.map((v) => `<tr><td>${esc(v.name)}</td><td><b>${esc(v.type === 'list' ? nice(v.value) : fmtV(+v.value))}</b> ${esc(v.unit || '')}</td><td>${esc(v.desc || '')}</td></tr>`).join('');
    const lrows = logs.slice(-80).map((e) => `<tr class="${e.level}"><td>${tstr(e.t)}</td><td>${LV[e.level]}</td><td>${esc(e.title || '')}</td><td>${esc(e.msg)}${e.count > 1 ? ` <small>×${e.count}</small>` : ''}</td></tr>`).join('');
    const lines = (k) => Array.from({ length: k }, () => '<div class="ln"></div>').join('');
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>รายงานการทดลอง — ${esc(curTitle())}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 14mm 13mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "IBM Plex Sans Thai", "Leelawadee UI", Tahoma, sans-serif; color: #1d1d22; font-size: 10.5pt; line-height: 1.55; margin: 0; }
h1 { font-size: 19pt; margin: 0 0 2px; letter-spacing: -.01em; }
h2 { font-size: 12.5pt; margin: 18px 0 7px; padding-bottom: 4px; border-bottom: 2px solid #1d1d22; break-after: avoid; }
.top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid #c9c9d2; padding-bottom: 8px; }
.eyebrow { font-size: 8.5pt; letter-spacing: .12em; color: #6b6b78; text-transform: uppercase; }
.meta { text-align: right; font-size: 8.5pt; color: #6b6b78; }
.who { display: grid; grid-template-columns: 2.4fr 1fr 1fr; gap: 16px; margin: 14px 0 4px; font-size: 10pt; }
.who div { border-bottom: 1px dotted #888; padding-bottom: 2px; }
pre { font-family: "JetBrains Mono", Consolas, monospace; font-size: 9pt; background: #f3f3f6; border-left: 3px solid #1f86c4; padding: 8px 10px; white-space: pre-wrap; margin: 6px 0; }
img.graph { width: 100%; border-radius: 6px; border: 1px solid #c9c9d2; }
.views { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.views figure { margin: 0; break-inside: avoid; border: 1px solid #c9c9d2; border-radius: 6px; overflow: hidden; }
.views img { width: 100%; display: block; background: #111; }
.views figcaption { font-size: 8.5pt; padding: 4px 8px; display: flex; justify-content: space-between; gap: 8px; }
.views figcaption span { font-family: "JetBrains Mono", monospace; color: #555; }
table { width: 100%; border-collapse: collapse; font-size: 8.8pt; }
th, td { text-align: left; vertical-align: top; padding: 4px 6px; border-bottom: 1px solid #e0e0e6; }
th { background: #f0f0f4; font-weight: 600; }
tr { break-inside: avoid; }
td i { display: inline-block; width: 7px; height: 7px; border-radius: 2px; margin-right: 6px; vertical-align: 1px; }
td.ps span { display: inline-block; margin-right: 10px; color: #444; }
tr.warn td { background: #fff7e3; } tr.error td { background: #fdeceb; } tr.sys td { color: #777; }
ol li { margin-bottom: 3px; }
.box { border: 1px solid #c9c9d2; border-radius: 6px; padding: 8px 12px; background: #fafafc; }
.ln { border-bottom: 1px dotted #999; height: 26px; }
.q { margin: 10px 0 2px; font-weight: 600; }
.foot { margin-top: 22px; font-size: 8pt; color: #888; text-align: center; }
.muted { color: #777; }
</style></head><body>
<div class="top"><div><div class="eyebrow">รายงานการทดลอง · SoundNode</div><h1>${esc(curTitle())}</h1></div>
<div class="meta">${esc(thaiDate())}<br>จัดทำด้วย SoundNode — ห้องแล็บฟิสิกส์เสียง<br>พัฒนาโดย ${esc(AUTHOR)}</div></div>
<div class="who"><div>ชื่อ–สกุล</div><div>ชั้น</div><div>เลขที่</div></div>

<h2>1. หลักการและสูตรที่เกี่ยวข้อง</h2>
${info ? `<pre>${esc(info.formula)}</pre><p>${esc(info.about)}</p>` : '<p class="muted">กราฟที่สร้างเอง — เขียนหลักการที่เกี่ยวข้อง</p>' + lines(3)}
${notes.length ? `<div class="box">${notes.map((t) => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`).join('')}</div>` : ''}

<h2>2. แผนภาพการทดลอง (กราฟโหนด)</h2>
${gsrc ? `<img class="graph" src="${gsrc}">` : '<p class="muted">ยังไม่มีโหนดในกราฟ</p>'}

<h2>3. ผลการวัด</h2>
${views.length ? `<div class="views">${views.map((v) => `<figure><img src="${v.src}"><figcaption><b>${esc(v.t)}</b><span>${esc(v.ro)}</span></figcaption></figure>`).join('')}</div>` : '<p class="muted">ไม่มีโหนดสเปกตรัม ออสซิลโลสโคป หรือมาตรวัดในกราฟ</p>'}
${vrows ? `<p class="q">ค่าตัวแปรของกราฟ ณ เวลาที่ออกรายงาน</p><table><tr><th>ตัวแปร</th><th>ค่า</th><th>คำอธิบาย</th></tr>${vrows}</table>` : ''}

<h2>4. ค่าที่ตั้งในแต่ละโหนด</h2>
<table><tr><th style="width:24%">โหนด</th><th style="width:16%">กลุ่ม</th><th>การตั้งค่า (◆ = รับค่าจากเส้น)</th></tr>${rows}</table>

${lrows ? `<h2>5. บันทึก (Log)</h2><table><tr><th style="width:11%">เวลา</th><th style="width:10%">ระดับ</th><th style="width:20%">จากโหนด</th><th>ข้อความ</th></tr>${lrows}</table>` : ''}

<h2>${lrows ? 6 : 5}. ขั้นตอนที่ลองทำและผลที่สังเกตได้</h2>
${info ? `<ol>${info.steps.map((s) => `<li>${esc(s)}<div class="ln"></div></li>`).join('')}</ol>` : lines(6)}

<h2>${lrows ? 7 : 6}. สรุปผลการทดลอง</h2>
${lines(5)}
${info ? `<p class="q">การนำไปใช้ประโยชน์</p><div class="box">${esc(info.real)}</div>` : ''}
<p class="q">ข้อเสนอแนะ / คำถามที่อยากรู้ต่อ</p>${lines(3)}
<div class="foot">สร้างจาก SoundNode — ห้องแล็บฟิสิกส์เสียง · พัฒนาโดย ${esc(AUTHOR)}</div>
<script>
window.addEventListener('load', function () {
  var go = function () { setTimeout(function () { window.focus(); window.print(); }, 250); };
  (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 2500); })]).then(go) : go();
});
<\/script></body></html>`;
    if (reportFrame) reportFrame.remove();
    reportFrame = el('iframe'); reportFrame.className = 'reportframe'; reportFrame.title = 'รายงานการทดลอง';
    reportFrame.srcdoc = html; document.body.appendChild(reportFrame);
    toast('📄 เปิดหน้าพิมพ์แล้ว — เลือก “บันทึกเป็น PDF” ที่ปลายทาง');
    log('สร้างรายงานการทดลอง “' + curTitle() + '”', 'sys');
  }

  function openExport(btn) {
    openPop(btn, (p) => {
      p.appendChild(el('div', 'ptitle', 'ส่งออก'));
      const list = el('div', 'plist');
      const item = (icon, text, hint, fn, color) => {
        const bt = el('button'); if (color) bt.style.setProperty('--c', color);
        bt.append(el('span', 'xi', icon), document.createTextNode(text)); if (hint) bt.appendChild(el('kbd', '', hint));
        bt.addEventListener('click', () => { closePop(); fn(); }); list.appendChild(bt);
      };
      if (rec.on) item('⏹', 'หยุดอัดและบันทึก WAV', 'R', () => stopRec(), '#f0584e');
      else item('⏺', 'อัดเสียงเป็น WAV', 'R', startRec, '#f0584e');
      item('🖼', 'ภาพกราฟโหนด PNG', '', () => exportPng(), '#7f9cff');
      if (state.sel.size) item('🖼', `เฉพาะ ${state.sel.size} โหนดที่เลือก PNG`, '', () => exportPng([...state.sel]), '#7f9cff');
      if ([...state.nodes.values()].some((n) => n.view)) item('📈', 'ภาพจอวิเคราะห์ PNG', '', exportScopes, '#8ea3bb');
      item('📄', 'รายงานการทดลอง (PDF)', 'P', openReport, '#a6d34a');
      item('💾', 'ไฟล์การทดลอง .json', 'Ctrl+S', exportFile, '#9a9aa6');
      p.appendChild(list);
    });
  }

  $('#dock').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'fit') fitView();
    else if (a === 'note') {
      const r = canvas.getBoundingClientRect(), c = toWorld(r.left + r.width / 2, r.top + r.height / 2);
      const n = addNode('note', c.x - 105, c.y - 50); if (n) selectOnly(n.id);
    } else if (a === 'find') openFind();
    else if (a === 'vars') setPanels(!panels.left, panels.right);
    else if (a === 'right') setPanels(panels.left, !panels.right);
    else if (a === 'export') openExport(b);
    else if (a === 'full') toggleFull();
    else if (a === 'flow') setFlow(!state.flow);
    else if (a === 'log') { if (!panels.right) { setPanels(panels.left, true); setRightTab('log'); } else setRightTab(rightTab === 'log' ? 'info' : 'log'); }
    else if (a === 'zoom') openZoom(b);
    else if (a === 'hist') openHist(b);
    else if (a === 'undo') undo();
    else if (a === 'redo') redo();
    else if (a === 'save') exportFile();
    else if (a === 'open') $('#fileIn').click();
    else if (a === 'proj') openProject(b);
  });

  /* ---------- โปรเจกต์: ทุกแท็บ + ไฟล์เสียงที่ใช้ ในไฟล์ .snproj.json ไฟล์เดียว ---------- */
  async function saveProject() {
    if (!SH) { toast('บันทึกโปรเจกต์ได้เมื่อเปิดผ่าน index.html (มีแถบแท็บ)'); return; }
    const r = await SH.saveProject(); if (!r) return;
    toast(`บันทึกโปรเจกต์ ${r.file} แล้ว (${r.files} ไฟล์${r.audio ? ` · ไฟล์เสียง ${r.audio} ไฟล์` : ''})`);
    log(`บันทึกโปรเจกต์ ${r.file}: ${r.files} ไฟล์, ไฟล์เสียง ${r.audio} ไฟล์`, 'sys');
  }
  function openProject(btn) {
    openPop(btn, (p) => {
      p.appendChild(el('div', 'ptitle', SH ? 'โปรเจกต์ “' + esc(SH.project) + '” · ' + SH.tabs().length + ' แท็บ' : 'โปรเจกต์'));
      const list = el('div', 'plist');
      const item = (icon, text, hint, fn, color) => {
        const bt = el('button'); if (color) bt.style.setProperty('--c', color);
        bt.append(el('span', 'xi', icon), document.createTextNode(text)); if (hint) bt.appendChild(el('kbd', '', hint));
        bt.addEventListener('click', () => { closePop(); fn(); }); list.appendChild(bt);
      };
      item('🗂', 'บันทึกโปรเจกต์ (ทุกแท็บ + ไฟล์เสียง)', 'Ctrl+Shift+S', saveProject, '#3ddc84');
      item('📂', 'นำเข้าโปรเจกต์ .snproj.json', '', () => $('#fileIn').click(), '#7f9cff');
      item('💾', 'บันทึกเฉพาะไฟล์นี้ .json', 'Ctrl+S', exportFile, '#9a9aa6');
      p.appendChild(list);
    });
  }

  /* ================= แผงซ้าย: การทดลอง + ตัวแปร + โหนด ================= */
  function buildLeft() {
    // การทดลองแบ่งเป็นหมวด พับเก็บได้ (จำหมวดที่เปิดไว้)
    const pl = $('#presets');
    const PG = (window.SN_PRESET_GROUPS || []).map((g) => ({ ...g, ids: g.ids.filter((id) => PRESETS.some((p) => p.id === id)) }));
    const rest = PRESETS.filter((p) => !PG.some((g) => g.ids.includes(p.id))).map((p) => p.id);
    if (rest.length) PG.push({ id: 'other', name: PG.length ? 'อื่น ๆ' : 'การทดลองทั้งหมด', icon: '•', ids: rest });
    let pgOpen;
    try { pgOpen = new Set(JSON.parse(localStorage.getItem('soundnode.pgopen') || 'null') || [PG[0] && PG[0].id]); } catch (e) { pgOpen = new Set(); }
    const keepPg = () => { try { localStorage.setItem('soundnode.pgopen', JSON.stringify([...pgOpen])); } catch (e) {} };
    PG.forEach((g) => {
      if (!g.ids.length) return;
      const box = el('div', 'pg' + (pgOpen.has(g.id) ? ' open' : '')); box.dataset.g = g.id;
      const h = el('button', 'pgh', `<span class="larr"></span><span class="pgi"></span><span class="pgn"></span><span class="lcnt">${g.ids.length}</span>`);
      h.querySelector('.pgi').textContent = g.icon || ''; h.querySelector('.pgn').textContent = g.name;
      h.addEventListener('click', () => { if (box.classList.toggle('open')) pgOpen.add(g.id); else pgOpen.delete(g.id); keepPg(); });
      const body = el('div', 'pgb');
      g.ids.forEach((id) => {
        const p = PRESETS.find((x) => x.id === id), i = PRESETS.indexOf(p);
        const b = el('button', 'preset', `<span class="t"></span><span class="f"></span>${i < 10 ? `<span class="k">${(i + 1) % 10}</span>` : ''}`);
        b.querySelector('.t').textContent = p.title; b.querySelector('.f').textContent = p.tag;
        b.dataset.id = p.id;
        b.addEventListener('click', () => applyPreset(p.id));
        body.appendChild(b);
      });
      box.append(h, body); pl.appendChild(box);
    });

    buildPalette();

    $('#addVar').addEventListener('click', () => {
      let i = state.vars.length + 1; while (state.vars.some((v) => v.name === 'ตัวแปร' + i)) i++;
      state.vars.push({ ...normVar({ name: 'ตัวแปร' + i, value: 1, min: 0, max: 10 }), _open: true });
      renderVars(); graphChanged(); save('เพิ่มตัวแปร');
    });
  }

  /* ---------- ตัวแปรระดับกราฟ ----------
   * ใช้ร่วมกันทั้งกราฟ ปรับมือได้ที่แผงซ้าย บันทึกลงไฟล์
   * โหมดตั้งค่า ⚙: ชนิด (ตัวเลข / จำนวนเต็ม / จริง-เท็จ), ช่วง, ขั้น, หน่วย, คำอธิบาย
   */
  const VAR_TYPES = [['num', 'ตัวเลข'], ['int', 'จำนวนเต็ม'], ['bool', 'จริง / เท็จ'], ['list', 'รายการ']];
  function normVar(v) {
    const type = v.type || 'num';
    const value = type === 'list' ? (Array.isArray(v.value) ? v.value.map(listItem) : []) : +v.value || 0;
    return { name: v.name, value, min: v.min ?? 0, max: v.max ?? 10, type, step: v.step ?? 0, unit: v.unit || '', desc: v.desc || '' };
  }
  const VAR_NODES = ['getvar', 'setvar', 'addvar', 'ev_var'];
  // แยกด้วยจุลภาค (ชื่อไฟล์มีช่องว่างได้) · ตัวเลข → ตัวเลข, อื่น ๆ → ข้อความ
  const parseList = (s) => String(s).split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map(listItem);
  const showItem = (a) => (typeof a === 'number' ? String(+a.toFixed(4)) : a);
  const varUI = new Map();
  function renderVars() {
    const box = $('#vars'); box.innerHTML = ''; varUI.clear();
    if (!state.vars.length) box.appendChild(el('div', 'vempty', 'ยังไม่มีตัวแปร — กด + เพื่อสร้าง แล้วใช้โหนด “รับตัวแปรโหนดกราฟ” อ่านค่า หรือ “ตั้งค่าตัวแปรโหนดกราฟ” เขียนค่า'));
    state.vars.forEach((v, idx) => {
      const r = el('div', 'var' + (v._open ? ' open' : ''));
      r.innerHTML = `
        <div class="vr1"><i></i><input class="vn" spellcheck="false" title="ชื่อตัวแปร"><span class="vval"></span><span class="vu"></span>
          <button class="vgear" title="โหมดตั้งค่าตัวแปร">⚙</button><button class="vx" title="ลบตัวแปร">×</button></div>
        <div class="vr2"></div>
        <div class="vset">
          <label>ชนิด</label><select class="dd vt">${VAR_TYPES.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>
          <label>ต่ำสุด</label><input class="num vlo" type="number" step="any">
          <label>สูงสุด</label><input class="num vhi" type="number" step="any">
          <label>ขั้นละ</label><input class="num vst" type="number" step="any" min="0" title="0 = ละเอียดที่สุด">
          <label>หน่วย</label><input class="txt vun" maxlength="8" placeholder="เช่น Hz, dB">
          <label>คำอธิบาย</label><input class="txt vds" placeholder="ตัวแปรนี้ใช้ทำอะไร">
        </div>
        <div class="vdesc"></div>`;
      const q = (s) => r.querySelector(s);
      const vn = q('.vn'), vval = q('.vval'), vr2 = q('.vr2');
      vn.value = v.name; q('.vu').textContent = v.unit; q('.vdesc').textContent = v.desc;
      q('.vt').value = v.type; q('.vlo').value = v.min; q('.vhi').value = v.max; q('.vst').value = v.step; q('.vun').value = v.unit; q('.vds').value = v.desc;

      // ช่องค่า: จริง/เท็จ = ปุ่มสลับ, อื่นๆ = ช่องตัวเลข + แถบเลื่อน
      let upd;
      if (v.type === 'bool') {
        const t = el('button', 'tg'); t.appendChild(document.createTextNode(''));
        upd = () => { t.classList.toggle('on', !!v.value); t.lastChild.textContent = v.value ? 'จริง' : 'เท็จ'; };
        t.addEventListener('click', () => { userSetVar(v, v.value ? 0 : 1); upd(); save(); });
        vval.appendChild(t);
      } else if (v.type === 'list') {
        // รายการ: พิมพ์ค่าคั่นด้วยจุลภาค เช่น 261.63, 329.63, 392
        const tx = el('input', 'txt vv vlist'); tx.type = 'text'; tx.spellcheck = false; tx.placeholder = 'เช่น 220, 330, 440';
        tx.title = 'ค่าในรายการ คั่นด้วยจุลภาค — ID เริ่มจาก 0';
        const cnt = el('span', 'vcnt');
        upd = () => {
          if (document.activeElement !== tx) tx.value = v.value.map(showItem).join(', ');
          tx.title = 'ค่าในรายการ คั่นด้วยจุลภาค — ID เริ่มจาก 0\n' + v.value.map((a, i) => `ID ${i}: ${showItem(a)}`).join('\n');
          cnt.textContent = v.value.length ? `${v.value.length} ค่า · ID 0–${v.value.length - 1}` : 'รายการว่าง';
        };
        tx.addEventListener('change', () => { userSetVar(v, parseList(tx.value)); tx.blur(); upd(); save('แก้ค่าในรายการ'); });
        vval.appendChild(tx); vr2.appendChild(cnt);
      } else {
        const num = el('input', 'num vv'); num.type = 'number'; num.step = v.step || 'any';
        const rg = el('input', 'rng'); rg.type = 'range'; rg.min = 0; rg.max = 1000; rg.step = 'any';
        upd = () => { if (document.activeElement !== num) num.value = +(+v.value).toFixed(4); rg.value = ((v.value - v.min) / (v.max - v.min || 1)) * 1000; };
        const snap = (x) => { if (v.step > 0) x = Math.round(x / v.step) * v.step; return +coerceVar(v, x).toFixed(4); };
        rg.addEventListener('input', () => { userSetVar(v, snap(v.min + (rg.value / 1000) * (v.max - v.min))); num.value = v.value; });
        rg.addEventListener('change', () => save());
        num.addEventListener('change', () => { const x = parseFloat(num.value); if (!isNaN(x)) { userSetVar(v, snap(x)); upd(); save(); } });
        vval.appendChild(num); vr2.appendChild(rg);
      }
      upd(); varUI.set(v, { upd, last: v.value });

      vn.addEventListener('change', () => {
        const nm = vn.value.trim();
        if (!nm || state.vars.some((o, j) => j !== idx && o.name === nm)) { toast('ชื่อตัวแปรว่างหรือซ้ำ'); vn.value = v.name; return; }
        const old = v.name; v.name = nm;
        for (const n of state.nodes.values()) {
          if (VAR_NODES.includes(n.type) && n.params.name === old) setParam(n, 'name', nm, false);
          if (DEFS[n.type].params.some((d) => d.kind === 'listsel') && n.params.list === old) setParam(n, 'list', nm, false);
        }
        graphChanged(); refreshVarNodes(); save('เปลี่ยนชื่อตัวแปร');
      });
      q('.vgear').addEventListener('click', () => { v._open = !v._open; r.classList.toggle('open', v._open); });
      q('.vt').addEventListener('change', (e) => { v.type = e.target.value; if (v.type === 'bool') { v.min = 0; v.max = 1; } v.value = coerceVar(v, v.value); renderVars(); save('เปลี่ยนชนิดตัวแปร'); });
      const numSet = (sel, key) => q(sel).addEventListener('change', (e) => { const x = parseFloat(e.target.value); if (!isNaN(x)) { v[key] = x; renderVars(); save('ตั้งค่าตัวแปร'); } });
      numSet('.vlo', 'min'); numSet('.vhi', 'max'); numSet('.vst', 'step');
      q('.vun').addEventListener('change', (e) => { v.unit = e.target.value.trim(); q('.vu').textContent = v.unit; save('ตั้งค่าตัวแปร'); });
      q('.vds').addEventListener('change', (e) => { v.desc = e.target.value.trim(); q('.vdesc').textContent = v.desc; save('ตั้งค่าตัวแปร'); });
      q('.vx').addEventListener('click', () => { state.vars.splice(idx, 1); renderVars(); graphChanged(); save('ลบตัวแปร'); });
      r.querySelectorAll('input').forEach((i) => stopKeys(i));
      box.appendChild(r);
    });
    refreshVarNodes();
  }
  /* ---------- แผงสัญญาณของโปรเจกต์: สร้างสัญญาณ ตั้งชื่อ ชื่อพารามิเตอร์ และประเภทพารามิเตอร์ ---------- */
  const sigOpen = new Set();
  function newSigName() { let k = 1; while (sigDef('สัญญาณ' + k)) k++; return 'สัญญาณ' + k; }
  function renderSignals() {
    const box = $('#sigs'); if (!box || closed) return;
    const list = sigDefs().map((s) => JSON.parse(JSON.stringify(s)));
    const commit = (renames, label) => { setSigDefs(list, renames); if (label) log(label, 'sys'); };
    box.innerHTML = '';
    if (!list.length) { box.appendChild(el('div', 'vempty', 'ยังไม่มีสัญญาณ — กด + สร้าง แล้วใช้โหนด “ส่งสัญญาณ” และ “เมื่อได้รับสัญญาณ” (ใช้ได้ทุกไฟล์ในโปรเจกต์)')); return; }
    list.forEach((s, si) => {
      const used = [...state.nodes.values()].filter((n) => isSigNode(n) && n.params.name === s.name).length;
      const card = el('div', 'sigc' + (sigOpen.has(s.name) ? ' open' : ''));
      card.innerHTML = `<div class="sr1"><button class="sarr" title="แสดง/ซ่อนพารามิเตอร์"></button><input class="sn" spellcheck="false" title="ชื่อสัญญาณ"><span class="sc"></span><button class="sx" title="ลบสัญญาณ">×</button></div><div class="sbody"></div>`;
      const q = (x) => card.querySelector(x), sn = q('.sn'), body = q('.sbody');
      sn.value = s.name;
      q('.sc').textContent = `${s.params.length} พารามิเตอร์${used ? ' · ใช้ ' + used + ' โหนด' : ''}`;
      q('.sc').title = s.params.map((p) => `${p.name} : ${(SIGT.find((t) => t[0] === p.type) || ['', p.type])[1]}`).join('\n') || 'ไม่มีพารามิเตอร์';
      const toggle = () => { if (sigOpen.has(s.name)) sigOpen.delete(s.name); else sigOpen.add(s.name); card.classList.toggle('open'); };
      q('.sarr').addEventListener('click', toggle);
      q('.sc').addEventListener('click', toggle);
      sn.addEventListener('change', () => {
        const nm = sn.value.trim();
        if (!nm || list.some((o, j) => j !== si && o.name === nm)) { toast('ชื่อสัญญาณว่างหรือซ้ำ'); sn.value = s.name; return; }
        const old = s.name; s.name = nm; if (sigOpen.delete(old)) sigOpen.add(nm);
        commit({ [old]: nm }, `เปลี่ยนชื่อสัญญาณ “${old}” เป็น “${nm}”`);
      });
      q('.sx').addEventListener('click', () => {
        if (used && !confirm(`สัญญาณ “${s.name}” ใช้อยู่ ${used} โหนดในไฟล์นี้ (อาจมีในไฟล์อื่นด้วย) — ลบเลยไหม?`)) return;
        list.splice(si, 1); commit(null, `ลบสัญญาณ “${s.name}”`);
      });
      // พารามิเตอร์: ชื่อ + ประเภท
      s.params.forEach((p, pi) => {
        const r = el('div', 'sp');
        r.innerHTML = `<span class="si">${pi + 1}</span><input class="spn" spellcheck="false" title="ชื่อพารามิเตอร์"><select class="dd spt" title="ประเภทพารามิเตอร์">${SIGT.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button class="spx" title="ลบพารามิเตอร์">×</button>`;
        const pn = r.querySelector('.spn'), pt = r.querySelector('.spt');
        pn.value = p.name; pt.value = p.type;
        pn.addEventListener('change', () => { p.name = pn.value.trim() || 'ค่า'; commit(); });
        pt.addEventListener('change', () => { p.type = pt.value; commit(); });
        r.querySelector('.spx').addEventListener('click', () => { s.params.splice(pi, 1); commit(); });
        body.appendChild(r);
      });
      const add = el('button', 'spadd', '+ เพิ่มพารามิเตอร์');
      add.disabled = s.params.length >= 8;
      add.addEventListener('click', () => { s.params.push({ name: 'ค่า' + (s.params.length + 1), type: 'num' }); sigOpen.add(s.name); commit(); });
      body.appendChild(add);
      card.querySelectorAll('input').forEach((i) => stopKeys(i));
      box.appendChild(card);
    });
  }
  if ($('#addSig')) $('#addSig').addEventListener('click', () => {
    const nm = newSigName(); sigOpen.add(nm);
    setSigDefs([...sigDefs(), { name: nm, params: [{ name: 'ค่า', type: 'num' }] }]);
    log(`สร้างสัญญาณ “${nm}”`, 'sys');
    requestAnimationFrame(() => { const i = [...document.querySelectorAll('#sigs .sn')].pop(); if (i) { i.focus(); i.select(); } });
  });

  // ค่าตัวแปรที่ถูกโหนด “ตั้งค่าตัวแปรโหนดกราฟ” เขียน → อัปเดตแผงซ้ายตามจริง
  function syncVarsUI() {
    if (!varsDirty) return;
    varsDirty = false;
    for (const [v, u] of varUI) if (u.last !== v.value) { u.last = v.value; u.upd(); }
  }

  // ตัวแปรเฉพาะที่: แสดงแบบอ่านอย่างเดียว (ค่าถูกเขียนจากในกราฟเท่านั้น)
  let localsSig = '';
  function renderLocals() {
    const names = [...new Set([...state.nodes.values()].filter((n) => n.type === 'setlocal').map((n) => n.params.name))];
    const box = $('#locals');
    const sig = names.join('|');
    if (sig !== localsSig) {
      localsSig = sig;
      box.innerHTML = names.length ? names.map(() => '<div class="loc"><i></i><span class="ln"></span><span class="lv"></span></div>').join('')
        : '<div class="vempty">สร้างด้วยโหนด “ตั้งค่าตัวแปรเฉพาะที่” ในกราฟ</div>';
      box.querySelectorAll('.ln').forEach((s, i) => { s.textContent = names[i]; });
    }
    box.querySelectorAll('.loc').forEach((row, i) => {
      const nm = names[i], has = env.locals.has(nm);
      row.querySelector('.lv').textContent = has ? fmtAny(env.locals.get(nm)) : 'ยังไม่ถูกตั้งค่า';
      row.classList.toggle('unset', !has);
    });
  }

  function refreshVarNodes() {
    for (const n of state.nodes.values()) if (n.refreshVars) n.refreshVars();
    const names = new Set([...state.nodes.values()].filter((n) => n.type === 'setlocal').map((n) => n.params.name));
    for (const k of [...env.locals.keys()]) if (!names.has(k)) env.locals.delete(k);
  }

  canvas.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    // ลากไฟล์เสียงจากเครื่องมาวาง → สร้างโหนด “ไฟล์เสียง” (วางบนโหนดไฟล์เสียงเดิม = เปลี่ยนไฟล์)
    const files = [...(e.dataTransfer.files || [])].filter((f) => /^audio\//.test(f.type) || /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name));
    if (files.length) {
      const hitEl = e.target.closest && e.target.closest('.node');
      const hit = hitEl && [...state.nodes.values()].find((o) => o.el === hitEl && o.type === 'file');
      if (hit && files.length === 1) { loadAudioFile(hit, files[0]); return; }
      const w = toWorld(e.clientX, e.clientY);
      const made = files.map((f, i) => { const n = addNode('file', w.x - 110 + i * 30, w.y - 20 + i * 30, { file: '' }, { batch: true }); loadAudioFile(n, f, true); return n; });
      setSelection(made.map((n) => n.id)); drawWires(); save('เพิ่มไฟล์เสียง');
      return;
    }
    const s = e.dataTransfer.getData('text/plain');
    if (!s.startsWith('sn:')) return;
    const w = toWorld(e.clientX, e.clientY);
    const n = addNode(s.slice(3), w.x - 105, w.y - 11);
    if (n) selectOnly(n.id);
  });

  function markPreset() {
    document.querySelectorAll('.preset').forEach((b) => b.classList.toggle('active', b.dataset.id === state.preset));
    // หมวดของการทดลองที่เปิดอยู่: กางให้เห็นเสมอ
    const a = document.querySelector('.preset.active'), g = a && a.closest('.pg');
    if (g) { g.classList.add('open'); g.classList.add('hasact'); }
    document.querySelectorAll('.pg').forEach((x) => { if (x !== g) x.classList.remove('hasact'); });
  }

  /* ================= แผงขวา: คำอธิบายฟิสิกส์ ================= */
  function renderInfo() {
    const P = PRESETS.find((p) => p.id === state.preset);
    const info = P ? P.info : INTRO, title = P ? P.title : INTRO.title;
    const idx = P ? PRESETS.indexOf(P) + 1 : 0;
    const legend = ['logic', 'audio'].map((f) => `<div class="lfam">${FAMS[f]}</div>` +
      Object.values(CATS).filter((c) => c.fam === f).map((c) => `<div style="--c:${c.color}"><i></i>${c.name}</div>`).join('')).join('');
    $('#info').innerHTML = `
      <div class="eyebrow">${P ? 'การทดลองที่ ' + idx : 'SoundNode'}</div>
      <h2>${esc(title)}</h2>
      <div class="formula">${esc(info.formula)}</div>
      <p>${esc(info.about)}</p>
      <h4>ลองทำ</h4>
      <ol>${info.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <h4>ประโยชน์ต่อมนุษย์</h4>
      <div class="real">${esc(info.real)}</div>
      <h4>สีของโหนด</h4>
      <div class="legend">${legend}</div>
      <h4>ชนิดของเส้น</h4>
      <div class="wkey">
        <div><svg width="44" height="12"><path d="M2 6 H36" stroke="${EXEC_COL}" stroke-width="3.2" stroke-linecap="round"/><path d="M36 2 L42 6 L36 10 Z" fill="${EXEC_COL}"/></svg><span><b>▶ เส้นขาวหนา</b> ลำดับการทำงาน (ดำเนินการ)</span></div>
        <div><svg width="44" height="10"><path d="M2 5 H42" stroke="${CATS.source.color}" stroke-width="2.4" stroke-linecap="round"/></svg><span><b>● เส้นสี</b> สัญญาณเสียง</span></div>
        <div><svg width="44" height="10"><path d="M2 5 H42" stroke="${CATS.calc.color}" stroke-width="1.2" stroke-linecap="round"/></svg><span><b>◆ เส้นบาง</b> ค่าตัวเลข / ตัวแปร</span></div>
      </div>
      <div class="credit">SoundNode · ห้องแล็บฟิสิกส์เสียง<br>พัฒนาโดย <b>น้ำ กรวิชญ์</b></div>`;
  }

  function applyPreset(id) {
    const P = PRESETS.find((p) => p.id === id); if (!P) return;
    flushPendingSave();
    state.preset = id;
    loadGraph(P, { label: 'โหลดการทดลอง “' + P.title + '”' });
    renderInfo(); markPreset();
    requestAnimationFrame(() => { fitView(); });
    flushSave(); markClean(); nameDocFromPreset();
    log('โหลดการทดลอง “' + P.title + '”', 'sys');
    if (!userPaused && ctx.state !== 'running') ctx.resume();
  }

  /* ================= แถบบน ================= */
  const btnPower = $('#power');
  let userPaused = false;
  function updatePower() {
    const on = ctx.state === 'running';
    btnPower.classList.toggle('on', on);
    btnPower.querySelector('.lbl').textContent = on ? 'เสียงเปิดอยู่' : '▶ เริ่มเสียง';
    $('#sr').textContent = `${(ctx.sampleRate / 1000).toFixed(1)} kHz · ${on ? 'ทำงาน' : 'หยุด'}`;
    if (closed) return;
    if (SH) SH.report(DOC_ID, on);
    renderTabs();
  }
  function togglePower() {
    if (ctx.state === 'running') { userPaused = true; ctx.suspend(); }
    else { userPaused = false; ctx.resume(); }
  }
  ctx.onstatechange = updatePower;
  btnPower.addEventListener('click', togglePower);
  window.addEventListener('pointerdown', (e) => {
    if (!userPaused && ctx.state === 'suspended' && !btnPower.contains(e.target)) ctx.resume();
  }, { capture: true });

  $('#master').addEventListener('input', (e) => master.gain.setTargetAtTime(+e.target.value, ctx.currentTime, 0.02));
  $('#btnSync').addEventListener('click', () => { resync(); toast('⟲ จัดให้ตัวกำเนิดคลื่นทุกตัวเริ่มพร้อมกันแล้ว'); });
  $('#btnClear').addEventListener('click', () => { clearAll(); state.vars = []; renderVars(); state.preset = null; renderInfo(); markPreset(); save('ล้างกราฟ'); });
  $('#fileIn').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => {
      const d = JSON.parse(t);
      if (d && d.kind === 'project') {                       // ไฟล์โปรเจกต์ = เปิดทุกแท็บในโปรเจกต์
        if (!SH) { toast('เปิดโปรเจกต์ได้เมื่อเปิดผ่าน index.html (มีแถบแท็บ)'); return; }
        SH.importProject(d);
        return;
      }
      if (!d || !Array.isArray(d.nodes)) throw new Error('bad');
      const name = f.name.replace(/\.json$/i, '');
      if (SH) { SH.newDoc(name, d); return; }                // เปิดไฟล์ = แท็บใหม่ (ทำงานในกรอบของตัวเอง)
      newDoc(name, d);
      flushSave(); markClean();
      toast('เปิดไฟล์ ' + f.name + ' ในแท็บใหม่แล้ว'); log('เปิดไฟล์ ' + f.name, 'sys');
    }).catch(() => toast('ไฟล์ไม่ถูกต้อง'));
    e.target.value = '';
  });

  let toastT = 0;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800);
  }

  /* ================= ลูปหลัก: คำนวณ → อีเวนต์ → วาด → แสดงการไหล ================= */
  let tick = 0, lastFrame = 0;
  function frame() {
    if (closed) return;
    lastFrame = nowMs();
    tick++;
    evaluate(ctx.currentTime, tick);
    for (const n of state.nodes.values()) {
      if (!n.view) continue;
      try { DEFS[n.type].draw(n, n.view.g, n.view.W, n.view.H, ctx, tick); } catch (e) { console.error(e); }
    }
    updateFlow(tick);
    drawMonitor(tick);
    requestAnimationFrame(frame);
  }
  // แท็บที่ซ่อนอยู่ (เบราว์เซอร์ไม่วาดภาพให้) ยังต้องคำนวณ อีเวนต์ และตัวจับเวลาต่อ → ทำงานโดยไม่วาด
  setInterval(() => {
    if (closed || nowMs() - lastFrame < 150) return;
    tick++;
    try { evaluate(ctx.currentTime, tick); } catch (e) { console.error(e); }
  }, 50);

  window.addEventListener('resize', () => drawWires());

  /* ================= เริ่มต้น ================= */
  buildLeft();
  applyView();
  try { setFlow(localStorage.getItem('soundnode.flow') !== '0'); } catch (e) { setFlow(true); }
  let restored = false;
  if (SH) {                                    // ไฟล์ของกรอบนี้ (ตัวจัดการแท็บเก็บรายการแท็บไว้)
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DOC_KEY(DOC_ID)) || 'null'); } catch (e) {}
    if (d && Array.isArray(d.nodes)) {
      state.preset = PRESETS.some((p) => p.id === d.preset) ? d.preset : null;
      loadGraph(d, { label: 'เปิด “' + docName() + '”' });
    } else { state.preset = PRESETS[0].id; loadGraph(PRESETS[0], { label: 'เริ่มต้น' }); SH.rename(DOC_ID, curTitle(), false); }
    restored = true;
  }
  if (!SH) try {                               // แท็บไฟล์ที่เปิดค้างไว้ครั้งก่อน
    const saved = JSON.parse(localStorage.getItem(DOCS_KEY) || 'null');
    if (saved && Array.isArray(saved.list) && saved.list.length) {
      docs.list = saved.list.map((d) => ({ id: d.id || newDocId(), name: d.name || 'ไฟล์', named: !!d.named, data: d.data || BLANK() }));
      docs.cur = clamp(saved.cur | 0, 0, docs.list.length - 1);
      const d = docs.list[docs.cur].data;
      state.preset = PRESETS.some((p) => p.id === d.preset) ? d.preset : null;
      loadGraph(d, { label: 'เปิดกราฟล่าสุด' }); restored = true;
    }
  } catch (e) {}
  if (!restored) {
    try {                                      // รุ่นก่อนมีแท็บ: กราฟเดียวใน soundnode.v4
      const raw = localStorage.getItem(STORE);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && d.nodes && d.nodes.length) {
          state.preset = PRESETS.some((p) => p.id === d.preset) ? d.preset : null;
          loadGraph(d, { label: 'เปิดกราฟล่าสุด' }); restored = true;
        }
      }
    } catch (e) {}
    if (!restored) { state.preset = PRESETS[0].id; loadGraph(PRESETS[0], { label: 'เริ่มต้น' }); }
    docs.list = [{ id: newDocId(), name: curTitle(), named: false, data: null }]; docs.cur = 0;
  }
  renderVars(); renderSignals(); renderInfo(); markPreset(); updatePower();
  flushSave(); markClean(); renderTabs();
  setPanels(panels.left, panels.right);
  requestAnimationFrame(() => { fitView(); drawWires(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => drawWires());
  requestAnimationFrame(frame);
  // ลิงก์ตรงไปยังการทดลอง เช่น index.html?preset=studio
  try { const q = new URLSearchParams(location.search).get('preset'); if (q && PRESETS.some((p) => p.id === q)) applyPreset(q); } catch (e) {}

  window.SoundNode = {
    state, ctx, applyPreset, fitView, setFlow, undo, redo, hist, setSelection, copySel, paste, setPanels, panels, docs, newDoc, switchDoc, closeDoc,
    docId: DOC_ID, serialize: () => serialize(), onSignals: (r) => onSignalsChanged(r), receiveSignal, sigDefs, markClean: () => { markClean(); updateDock(); },
    isDirty: () => !!cleanSnap && snapNow() !== cleanSnap,
    wake: () => requestAnimationFrame(() => drawWires()),
    // ปิดแท็บ: หยุดทุกอย่างและคืนทรัพยากรเสียง (ไมโครโฟน ฯลฯ)
    shutdown() {
      if (closed) return;
      if (saveT) flushSave();
      closed = true;
      try { if (rec.on) stopRec(true); } catch (e) {}
      try { clearAll(); } catch (e) {}
      try { ctx.close(); } catch (e) {}
    },
  };
})();
