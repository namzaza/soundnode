/* SoundNode — ตัวแก้ไขโหนดกราฟ
 * สัญญาณเสียง (เส้นหนาสี) · ค่าตัวเลข (เส้นบาง ◆) · เส้นดำเนินการ (เส้นขาว ▶)
 * เลือกหลายโหนด · เลิกทำ/ทำซ้ำ · ประวัติ · แสดงการไหล
 */
(() => {
  'use strict';
  if (window.SN_IS_SHELL) return;               // หน้านี้เป็นตัวจัดการแท็บ (js/shell.js) — ตัวแก้ไขกราฟอยู่ในกรอบ

  // อยู่ในกรอบของตัวจัดการแท็บ → แต่ละไฟล์ทำงานแยกกัน (เสียง ตัวแปร ตัวจับเวลา ของตัวเอง)
  // SN_EMBED = กรอบในแอปที่ส่งออก (ไฟล์ .html เดี่ยว — ไม่มี ?embed= ใน URL)
  const DOC_ID = window.SN_EMBED || new URLSearchParams(location.search).get('embed');
  let SH = null;
  try { SH = DOC_ID && window.parent !== window && window.parent.SN_SHELL ? window.parent.SN_SHELL : null; } catch (e) { SH = null; }
  const DOC_KEY = (id) => 'soundnode.doc.' + id;
  let closed = false;
  // แท็บ “ตัวจัดการจุดเชื่อม”: กราฟข้างในของจุดเชื่อมผสม (uid ของนิยาม)
  const MACRO = (() => { try { const d = SH && SH.get && SH.get(DOC_ID); return d && d.kind === 'macro' ? d.mid : null; } catch (e) { return null; } })();
  if (MACRO) document.documentElement.classList.add('macro-mode');
  // ไฟล์ “ควบคุมบอร์ด”: ไม่มีโหนดเสียง มีโหนดขาบอร์ดแทน · คุยกับไฟล์เสียงด้วยสัญญาณ
  const BOARD = (() => { try { const d = SH && SH.get && SH.get(DOC_ID); return !!d && d.kind === 'board'; } catch (e) { return false; } })();
  if (BOARD) document.documentElement.classList.add('board-mode');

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
  // ประเภทข้อมูลของพอร์ต ◆ (นิยามใน js/nodes/core.js)
  const TYPES = window.SN_TYPES, canFlow = window.SN_canFlow, paramType = window.SN_paramType, toType = window.SN_toType;
  const typeName = (t) => (TYPES[t] || TYPES.any).name;
  const typeColor = (t) => (TYPES[t] || TYPES.any).color;
  const isListT = (t) => !!(TYPES[t] && TYPES[t].list);
  const elemOf = (t) => (TYPES[t] && TYPES[t].list) || 'any';
  // ช่องสัญญาณเข้า/ออกของเส้นดำเนินการ: xi, xi1, xi2 … (โหนดส่วนใหญ่มีจุดเข้าเดียว)
  const xinsOf = (def) => (def.exec ? def.exec.ins || (def.exec.in ? [''] : []) : []);
  const xinPort = (i) => (i ? 'xi' + i : 'xi');
  const xoutsOf = (n) => { const def = DEFS[n.type]; return def.xouts ? def.xouts(n) : def.exec ? def.exec.outs : []; };

  /* ================= เสียงหลัก ================= */
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'interactive' });
  const master = ctx.createGain(); master.gain.value = 0.35;
  const limiter = ctx.createDynamicsCompressor(); // ตัวจำกัดเสียง ถนอมหู
  limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.002; limiter.release.value = 0.12;
  master.connect(limiter); limiter.connect(ctx.destination);

  /* ---------- รัน / หยุด ----------
   * หยุดอยู่ = ไม่คำนวณ ไม่มีอีเวนต์ ไม่มีเสียง (แก้กราฟได้ตามปกติ) · รัน = เริ่มใหม่จากอีเวนต์ “เริ่มทำงาน” */
  let running = false, settle = 0;
  let measured = null;                                     // ลายเซ็นของกราฟตอนหยุดครั้งล่าสุด → รู้ว่าผลวัดบนจอยังตรงกับกราฟไหม
  const graphSig = () => JSON.stringify([[...state.nodes.values()].filter((n) => n.type !== 'note').map((n) => [n.id, n.type, n.params]), state.conns.map((c) => [c.from, c.fp, c.to, c.tp])]);
  const STOPPED = 'หยุดอยู่ — กด ▶ รัน (Space) ก่อน';
  const touch = () => { settle = 60; };                    // แก้กราฟขณะหยุด → วาดจอ/ป้ายบนโหนดใหม่ช่วงสั้น ๆ แล้วนิ่ง
  const wakeAudio = () => { if (running && ctx.state !== 'running') ctx.resume(); };
  function setRun(on) {
    if (closed) return;
    on = !!on;
    if (on !== running) {
      running = on; env.runId++;                            // งานที่ตั้งเวลาไว้จากรอบก่อนใช้ไม่ได้แล้ว
      [timers, keyEvents, busEvents, varEvents, sigEvents].forEach((q) => { q.length = 0; }); namedTimers.clear();
      startPending = on;
      for (const n of state.nodes.values()) {
        if (on) n._next = null;
        else if (n.audio.runReset) try { n.audio.runReset(); } catch (e) { console.error(e); }
      }
      if (BOARD) { if (on) { runAt = performance.now(); varStart = state.vars.map((v) => [v, v.value]); syncPins(); checkRefs(); } else { if (PINS) { PINS.stop(); pinSig = ''; } (varStart || []).forEach(([v, x]) => { v.value = x; }); varStart = null; varsDirty = true; } }   // ไฟล์บอร์ด: ตัวแปรกลับเป็นค่าเริ่มต้นทุกครั้งที่หยุด เหมือนเปิดบอร์ดใหม่
      if (!on) { checkRefs(); measured = graphSig(); if (rec.on) stopRec(); }   // กดหยุดขณะอัด WAV → บันทึกส่วนที่อัดไว้
      touch();
    }
    if (on) ctx.resume(); else ctx.suspend();
    updatePower();
  }
  // ผู้ใช้กดรัน/หยุดเอง → ไฟล์ที่คู่กัน (ควบคุมบอร์ด ↔ กราฟเสียง) ทำตามด้วย
  function userRun(on) { if (SH && SH.pairRun) SH.pairRun(DOC_ID, on); if (!SH || !SH.pairRun) setRun(on); }

  /* ================= สถานะ ================= */
  const canvas = $('#canvas'), world = $('#world'), wg = $('#wg'), wl = $('#wl'), tmp = $('#tmp'), menu = $('#menu'), pop = $('#pop');
  const state = { nodes: new Map(), conns: [], vars: [], view: { x: 60, y: 60, k: 1 }, sel: new Set(), preset: null, uid: 1, flow: true };
  const uid = (p) => p + (state.uid++).toString(36);
  const bumpUid = (id) => { const m = /^[nc]([0-9a-z]+)$/.exec(id); if (m) state.uid = Math.max(state.uid, parseInt(m[1], 36) + 1); };
  const env = { master, toast, vars: () => state.vars, locals: new Map(), setVar, addVar, listOf, listEdit, signal, sigDef, fire, later, log: (...a) => log(...a), pulling: false,
    runId: 0, running: () => running,
    emit: (kind, data) => { if (running) busEvents.push({ kind, data }); },
    fireNow: (n, out) => fireNow(n, out),
    varType: (name) => { const v = state.vars.find((x) => x.name === name); return v ? v.type : null; },
    srcType: (n, key) => srcType(n, key),
    setParam: (n, k, v) => { setParam(n, k, v, true); if (n.ctl[k]) n.ctl[k](v); },
    usedBy: (n) => usedBy(n),
    nodes: () => state.nodes };
  let varsDirty = false, varStart = null;               // varStart = ค่าเริ่มต้นของตัวแปรตอนกดรัน (ไฟล์บอร์ด)

  /* ---------- บอร์ดของไฟล์นี้ (เฉพาะไฟล์ควบคุมบอร์ด) ----------
   * bcfg = { dev: 'sim' | รหัสอุปกรณ์, sim: ชนิดบอร์ดจำลอง, pair: รันพร้อมไฟล์คู่ } · PINS = ที่จับบอร์ด (js/devices.js) */
  const BD = window.SN_BOARD, normBoard = (b) => ({ dev: b && b.dev ? String(b.dev) : 'sim', sim: b && b.sim === 'esp32' ? 'esp32' : 'uno', pair: !(b && b.pair === false) });
  const BN = window.SN_BOARDNODES; if (BOARD) BN.trim();
  let runAt = 0, bcfg = normBoard(null), PINS = null, pinMap = {}, pinBad = new Set(), pinSig = '', pinOpts = '';
  function openBoard() {                                 // เลือกบอร์ดใหม่ / รายการอุปกรณ์เปลี่ยน
    if (!BOARD || !SH.devices || closed) return;
    SH.devices.pinsFree(DOC_ID, bcfg.dev === 'sim' ? 'sim@' + DOC_ID : bcfg.dev);
    PINS = SH.devices.pins(DOC_ID, bcfg); pinSig = ''; syncPins(); touch();
  }
  // โหมดของขามาจากโหนดที่ใช้ขานั้น → ส่งให้บอร์ดเฉพาะเมื่อเปลี่ยน
  function syncPins() {
    const m = {}, bad = new Set();
    for (const n of state.nodes.values()) for (const [raw, md] of DEFS[n.type].pins ? DEFS[n.type].pins(n) : []) { const p = BD.pinName(raw); if (!p) continue; if (m[p] && m[p] !== md) bad.add(p); else m[p] = md; }
    pinMap = m; pinBad = bad;
    const os = JSON.stringify([PINS && PINS.type(), bcfg.sim, [...state.nodes.values()].map((n) => DEFS[n.type].board && n.params.mode)]);
    if (os !== pinOpts) { pinOpts = os; for (const n of state.nodes.values()) if (DEFS[n.type].board && n.refreshDev) n.refreshDev(); }   // ชนิดบอร์ดหรือแบบเปลี่ยน → รายการขาเปลี่ยน
    if (!running || !PINS) return;
    const t = PINS.type(), ok = {}; for (const p in m) if (!BD.pinError(t, p, m[p], m)) ok[p] = m[p];
    const sig = JSON.stringify(ok); if ((sig !== pinSig || PINS.owner() !== DOC_ID) && PINS.use(ok)) pinSig = sig;
  }
  const pinClash = (p) => (p && pinBad.has(p) ? `ขา ${p} ถูกใช้สองแบบในไฟล์นี้ — เลือกแบบให้ตรงกัน หรือย้ายขา` : null);
  if (BOARD) window.SN_BOARDCTX = { doc: DOC_ID, pins: () => PINS, modes: () => pinMap, clash: pinClash, nameOf: (id) => (SH.get(id) || {}).name || 'อื่น', since: () => (running ? Math.floor(performance.now() - runAt) : 0) };
  function receivePin(pin, val) { if (!closed && running && busEvents.length < 190) env.emit('pin', { pin, val }); }
  // โหนดที่ใช้ได้ในไฟล์ชนิดนี้ (ไฟล์บอร์ด: เฉพาะสิ่งที่บอร์ดทำได้ — BN.OK)
  function fits(type, depth = 0) {
    const d = DEFS[type]; if (!d) return false;
    if (!BOARD) return !d.board;
    if (d.mc) { const m = depth < 8 && macroGet(d.mc); return !!m && (m.graph.nodes || []).every((n) => /^mc_(in|out)$/.test(n.type) || fits(n.type, depth + 1)); }
    return BN.OK.has(type);
  }
  // ไฟล์บอร์ดที่มีโหนดหรือตัวแปรซึ่งบอร์ดทำไม่ได้ (เช่น สร้างไว้ก่อนมีขอบเขตนี้) → ยังเปิดได้ แต่โหนดขึ้นสีแดงและไม่ทำงาน
  const keepOld = (type) => { const d = DEFS[type]; return BOARD && !!d && !(d.inputs || []).length && !(d.outputs || []).length; };
  function limitError(n) {
    if (!BOARD) return null;
    if (!fits(n.type)) { const alt = BN.INSTEAD[n.type]; return DEFS[n.type].mc ? 'ข้างในมีโหนดที่บอร์ดทำไม่ได้' : 'บอร์ดทำโหนดนี้ไม่ได้' + (alt ? ` — ใช้ “${DEFS[alt].title}” แทน` : /^list_|^table$/.test(n.type) ? ' — บอร์ดไม่มีที่พอเก็บรายการ' : ''); }
    if (VAR_NODES.includes(n.type)) { const v = state.vars.find((x) => x.name === n.params.name); if (v && !BN.VARS.includes(v.type)) return `ตัวแปร “${v.name}” เป็น${TYPES[v.type].name} — บอร์ดเก็บได้เฉพาะทศนิยม จำนวนเต็ม และจริง/เท็จ`; }
    if (isSigNode(n)) { const s = sigDef(n.params.name), p = s && s.params.find((x) => !['any', ...BN.VARS].includes(x.type)); if (p) return `พารามิเตอร์ “${p.name}” ของสัญญาณนี้เป็น${TYPES[p.type] ? TYPES[p.type].name : 'ข้อมูล'} — บอร์ดรับส่งได้เฉพาะตัวเลข`; }
    if (n.type === 'random2' && n.params.mode === 'pick') return 'บอร์ดไม่มีรายการให้สุ่มหยิบ — วางโหนดสุ่มทศนิยมใหม่';
    if (n.type === 'convert' && !BN.CONV_OK.includes(n.params.to)) return 'บอร์ดแปลงเป็นประเภทนี้ไม่ได้';
    return null;
  }
  const misfit = () => (BOARD ? 'บอร์ดทำโหนดนี้ไม่ได้ — วางในไฟล์เสียง แล้วคุยกันด้วยโหนด “ส่งสัญญาณ”' : 'โหนดของบอร์ดใช้ได้ในไฟล์ “ควบคุมบอร์ด” (ปุ่ม + ที่แถบแท็บ) — คุยกับไฟล์นี้ด้วยโหนด “ส่งสัญญาณ”');

  // ค่าในรายการ: ตัวเลข หรือข้อความ (เช่น ชื่อไฟล์เสียง)
  function listItem(a) {
    if (typeof a === 'number') return isFinite(a) ? a : 0;
    const s = String(a == null ? '' : a).trim();
    return s !== '' && isFinite(s) ? +s : s;
  }
  // ตัวแปรกราฟมีประเภทเดียวกับพอร์ต: ทศนิยม / จำนวนเต็ม / จริง-เท็จ / สตริง / รายการแต่ละประเภท
  function coerceVar(x, v) {
    if (x.type === 'num') { if (Array.isArray(v)) v = v.length; return typeof v === 'number' ? v : toType(v, 'num'); }
    return toType(v, x.type);
  }
  function setVar(name, v, ev = true) {
    const x = state.vars.find((o) => o.name === name);
    if (!x || v == null) return null;
    if (isListT(x.type) && !Array.isArray(v)) return null;
    if ((x.type === 'num' || x.type === 'int') && typeof v === 'number' && !isFinite(v)) return null;
    v = coerceVar(x, v);
    if (x.value !== v) { const old = x.value; x.value = v; varsDirty = true; if (ev) varEvents.push({ name, old, now: v }); }
    return v;
  }
  function addVar(name, by) {
    const x = state.vars.find((o) => o.name === name);
    return x && (x.type === 'num' || x.type === 'int') ? setVar(name, x.value + (+by || 0)) : null;
  }

  /* ---------- รายการ (list) ----------
   * ช่อง “รายการ” รับได้ทั้งชื่อตัวแปรรายการ (เลือกในโหนด) หรือค่ารายการที่ส่งมาตามเส้น ◆
   * การแก้รายการเป็นแบบคัดลอกแล้วเขียนทับ → ตัวแปรเกิดอีเวนต์ “เปลี่ยนแปลง” และหน้าต่างตัวแปรอัปเดต
   */
  function listRef(ref) {
    if (Array.isArray(ref)) {
      const x = state.vars.find((o) => o.value === ref);
      if (x) return { arr: ref, x };
      for (const [k, v] of env.locals) if (v === ref) return { arr: ref, local: k };
      return { arr: ref };
    }
    const x = state.vars.find((o) => o.name === ref && isListT(o.type));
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
  function receiveSignal(name, vals, from) { if (closed || !running) return false; sigEvents.push({ name: String(name), vals, from }); return true; }

  /* ---------- จุดเชื่อมผสม: นิยามของโปรเจกต์ (เก็บที่ตัวจัดการแท็บ · เปิดหน้าเดี่ยวเก็บในเครื่อง) ---------- */
  const MC = window.SN_MACRO;
  const MAC_KEY = 'soundnode.macros';
  let localMacros = [];
  try { localMacros = JSON.parse(localStorage.getItem(MAC_KEY) || '[]') || []; } catch (e) { localMacros = []; }
  const hasShellMacros = () => !!(SH && SH.macros);
  const macroList = () => (hasShellMacros() ? SH.macros() : localMacros);
  const macroGet = (uid) => (hasShellMacros() ? SH.macro(uid) : JSON.parse(JSON.stringify(localMacros.find((m) => m.uid === uid) || null)));
  function macroPut(m, quiet) {
    if (hasShellMacros()) { SH.setMacro(m, quiet ? DOC_ID : null); return; }
    const i = localMacros.findIndex((x) => x.uid === m.uid); if (i < 0) localMacros.push(m); else localMacros[i] = m;
    try { localStorage.setItem(MAC_KEY, JSON.stringify(localMacros)); } catch (e) {}
    if (!quiet) onMacros();
  }
  function macroAdd(list) {
    if (!list || !list.length) return 0;
    if (hasShellMacros()) return SH.addMacros(list) || 0;
    let k = 0; list.forEach((m) => { if (m && m.uid && !localMacros.some((x) => x.uid === m.uid)) { localMacros.push(m); k++; } });
    if (k) { try { localStorage.setItem(MAC_KEY, JSON.stringify(localMacros)); } catch (e) {} onMacros(); }
    return k;
  }
  const isMcType = (t) => /^mc_/.test(t) && t !== 'mc_in' && t !== 'mc_out';
  // นิยามที่กราฟนี้ใช้ (รวมที่ซ้อนอยู่ข้างใน) → แนบไปกับไฟล์ .snode
  function macrosUsed(types) {
    const out = new Map(), st = [...types].filter(isMcType).map((t) => t.slice(3));
    while (st.length) {
      const uid = st.pop(); if (out.has(uid)) continue;
      const m = macroGet(uid); if (!m) continue;
      out.set(uid, m);
      (m.graph.nodes || []).forEach((n) => { if (isMcType(n.type)) st.push(n.type.slice(3)); });
    }
    return [...out.values()];
  }

  /* ---------- นิยามสัญญาณของโปรเจกต์: [{ name, params: [{ name, type }] }] ---------- */
  const SIG_KEY = 'soundnode.signals';
  const SIGT = window.SN_SIGTYPES || [['any', 'ค่าใดก็ได้']];
  let localSigs = [];
  try { localSigs = JSON.parse(localStorage.getItem(SIG_KEY) || '[]') || []; } catch (e) { localSigs = []; }
  const normSig = (s) => ({
    name: String((s && s.name) || '').trim(),
    params: ((s && s.params) || []).slice(0, 8).map((p) => ({ name: String((p && p.name) || '').trim() || 'ค่า', type: window.SN_sigType ? window.SN_sigType(p && p.type) : 'any' })),
  });
  function sigDefs() { try { return SH && SH.signals ? SH.signals() : localSigs; } catch (e) { return localSigs; } }
  function sigDef(name) { return name ? sigDefs().find((s) => s.name === String(name)) || null : null; }
  // หน้าต่าง “การจัดการสัญญาณของโปรเจกต์” อยู่ที่ตัวจัดการแท็บ (js/hub.js) · name = สัญญาณที่จะเลือกไว้ให้
  function openSignals(name) { try { const H = SH && window.parent.SN_HUB; if (H) H.open('signals', name); else toast('สร้างสัญญาณ “' + name + '” แล้ว'); } catch (e) {} }
  const nextSigName = () => { let k = 1; while (sigDef('สัญญาณ' + k)) k++; return 'สัญญาณ' + k; };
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
  // ผู้ใช้ปรับค่าตัวแปรเองที่หน้าต่างตัวแปร → เกิดอีเวนต์ “ตัวแปรเปลี่ยน” ด้วย
  function userSetVar(v, x) {
    const old = v.value; v.value = x; const st = varStart && varStart.find((o) => o[0] === v); if (st) st[1] = x;
    if (old !== x) varEvents.push({ name: v.name, old, now: x });
  }

  /* ================= โหนด ================= */
  const cloneVal = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

  function addNode(type, x, y, params = {}, opt = {}) {
    const def = DEFS[type]; if (!def) return null;
    if (!fits(type) && !(opt.old && keepOld(type))) { toast(misfit()); return null; }
    const p = {};
    def.params.forEach((d) => { p[d.key] = cloneVal(params[d.key] !== undefined ? params[d.key] : d.def); });
    if (def.init) def.init(p, params);   // ปรับค่าจากไฟล์รุ่นก่อน (เช่น เดาประเภทสมาชิกของรายการ)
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
    // วางโหนดกลุ่มควบคุม UI → เปิดจอ UI ลอยให้เห็นผลทันที
    if (!opt.batch && /^(ev_ui|ui_)/.test(type) && window.SoundNode && window.SoundNode.showUiWin) window.SoundNode.showUiWin(true);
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

  const KIND_TH = { a: 'เสียง ●', v: 'ค่า ◆', x: 'ดำเนินการ ▶' };
  /* ---------- ประเภทของพอร์ต ◆ ----------
   * ช่องเข้า: d.type → (ไม่ระบุ) ตามชนิดช่อง · โหนดที่ประเภทเปลี่ยนตามการตั้งค่า (ตัวแปร สัญญาณ รายการ) มี def.ptype(n, d, env)
   * จุดออก: def.vtypes = [..] หรือฟังก์ชัน (n, env) → [..] · ไม่ระบุ = ทศนิยม */
  function inType(n, key) {
    const d = paramDef(n, key); if (!d) return 'any';
    const def = DEFS[n.type], t = def.ptype && def.ptype(n, d, env);
    return t || paramType(d);
  }
  function outType(n, i) {
    const def = DEFS[n.type]; if (!def.vtypes) return 'num';
    const a = typeof def.vtypes === 'function' ? def.vtypes(n, env) : def.vtypes;
    return (a && a[i]) || 'num';
  }
  // ประเภทของค่าที่ต่อเข้าช่อง key (ไม่ได้ต่อ = null)
  function srcType(n, key, depth = 0) {
    if (depth > 30) return null;
    const c = state.conns.find((o) => o.kind === 'v' && o.to === n.id && o.tp === 'p:' + key);
    const A = c && state.nodes.get(c.from);
    return A ? outType(A, portNum(c.fp)) : null;
  }
  // แปลงจากประเภท o ไปเป็นประเภท i: เลือกปลายทางของโหนดแปลงประเภทข้อมูล
  function convTarget(o, i) {
    if (i === 'list') return 'list_' + (['num', 'int', 'str', 'file'].includes(o) ? o : o === 'bool' ? 'int' : 'str');
    return TYPES[i] && i !== 'any' ? i : null;
  }
  // ต่อเส้นค่าต่างประเภท → แทรกโหนด “แปลงประเภทข้อมูล” ไว้กลางเส้นให้เอง
  function insertConvert(a, ap, b, bp, o, i, silent) {
    const to = convTarget(o, i); if (!to) return false;
    const pa = portPos(a, 'out', ap), pb = portPos(b, 'in', bp);
    const cv = addNode('convert', (pa.x + pb.x) / 2 - 95, (pa.y + pb.y) / 2 - 40, { to }, { batch: true });
    if (!cv) return false;
    connect(a, ap, cv.id, 'p:x', true, true); connect(cv.id, 'v0', b, bp, true, true);
    if (!silent) { toast(`ต่อ ${typeName(o)} → ${typeName(i)} โดยแทรกโหนด “แปลงประเภทข้อมูล” ให้แล้ว`); drawWires(); save('ต่อเส้นผ่านโหนดแปลงประเภท'); }
    return true;
  }
  function connect(a, ap, b, bp, silent, noConv) {
    if (a === b) return false;
    const kind = kindOf(ap);
    if (kind !== kindOf(bp)) { if (!silent) toast(`ต่อได้เฉพาะชนิดเดียวกัน: ${KIND_TH[kind]} ต่อกับ ${KIND_TH[kind]} เท่านั้น`); return false; }
    if (state.conns.some((c) => c.from === a && c.fp === ap && c.to === b && c.tp === bp)) return false;
    if (reaches(b, a, kind === 'x')) { if (!silent) toast(kind === 'x' ? 'ต่อเส้นดำเนินการวนกลับไม่ได้ — ใช้อีเวนต์ “ทุก ๆ ช่วงเวลา” แทน' : 'ต่อวนกลับไม่ได้ (เกิดลูปป้อนกลับ)'); return false; }
    if (kind === 'v' && bp.startsWith('p:')) {   // ต่อได้เฉพาะประเภทเดียวกัน — ต่างประเภทแทรกโหนดแปลงให้
      const A = state.nodes.get(a), B = state.nodes.get(b);
      const o = outType(A, portNum(ap)), i = inType(B, bp.slice(2));
      // โหนดคำนวณ/สูตรที่ต่อเข้าช่องจำนวนเต็ม → เปลี่ยนผลลัพธ์ของโหนดนั้นเป็นจำนวนเต็มแทนการแทรกโหนดแปลง
      if (!canFlow(o, i) && o === 'num' && i === 'int' && A.params.otype === 'num' && DEFS[A.type].params.some((d) => d.key === 'otype')) {
        env.setParam(A, 'otype', 'int');
        if (!silent) toast('ตั้งผลลัพธ์ของโหนดนี้เป็น “จำนวนเต็ม (ปัดเศษ)” ให้ตรงกับช่องที่ต่อ');
        return connect(a, ap, b, bp, silent, noConv);
      }
      if (!canFlow(o, i)) {
        if (!noConv) {
          const old = state.conns.find((c) => c.to === b && c.tp === bp);
          if (old) removeConn(old.id, true);
          if (insertConvert(a, ap, b, bp, o, i, silent)) return true;
        }
        if (!silent) toast(`ต่อไม่ได้: ${typeName(o)} → ${typeName(i)} (ต่างประเภท)`);
        return false;
      }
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
    if (!silent) { if (kind === 'v') retypeFrom(b); drawWires(); save('เชื่อมเส้น'); }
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
    if (!silent) { if (c.kind === 'v') retypeFrom(c.to); drawWires(); save('ลบเส้น'); }
  }
  // โหนดที่ประเภทจุดออกขึ้นกับสิ่งที่ต่อเข้ามา (เช่น รับค่าจากรายการ → ประเภทของสมาชิก) → วาดใหม่ต่อกันเป็นทอด ๆ
  const dynTyped = (n) => typeof DEFS[n.type].vtypes === 'function' || !!DEFS[n.type].ptype;
  function retypeFrom(id, depth = 0) {
    const n = state.nodes.get(id); if (!n || !n.el || depth > 20 || !dynTyped(n)) return;
    rebuildNode(n);
    state.conns.filter((c) => c.from === id && c.kind === 'v').forEach((c) => retypeFrom(c.to, depth + 1));
  }

  function clearAll() {
    for (const n of state.nodes.values()) {
      try { n.audio.dispose && n.audio.dispose(); } catch (e) {}
      n.taps.forEach((t) => t.disconnect());
      n.el.remove();
    }
    state.nodes.clear(); state.conns = []; state.sel.clear();
    env.locals.clear(); timers.length = 0; varEvents.length = 0; keyEvents.length = 0; sigEvents.length = 0; busEvents.length = 0; namedTimers.clear();
    graphChanged(); drawWires(); updateSelInfo();
  }

  function resync() {
    const t = ctx.currentTime + 0.05;
    for (const n of state.nodes.values()) if (n.audio.start) n.audio.start(t);
  }

  // ค่าที่ผู้ใช้ปรับเอง → params, ค่าที่ใช้จริง → pe (ถูกแทนด้วยเส้นตัวเลขได้)
  function setParam(n, k, v, commit) {
    n.params[k] = v; touch();
    if (!n.driven.has(k)) { n.pe[k] = v; if (n.audio.set) n.audio.set(k, v); }
    if (commit) {
      const def = DEFS[n.type];
      if (def.osc && k === 'freq') resync();
      if (k === 'name') { graphChanged(); refreshVarNodes(); }
      if (def.rebuildOn && def.rebuildOn.includes(k)) {   // วาดใหม่ (จำนวนจุดเชื่อม/ประเภทเปลี่ยน) แล้วไล่ประเภทต่อไปยังปลายทาง
        rebuildNode(n);
        state.conns.filter((c) => c.from === n.id && c.kind === 'v').forEach((c) => retypeFrom(c.to));
      }
      save('ปรับค่า “' + ((paramDef(n, k) || {}).label || k) + '”');
    }
  }

  /* ================= เครื่องคำนวณค่าตัวเลข (dataflow) ================= */
  let order = [], vin = new Map(), orderDirty = true, useMap = new Map();
  /* ค่าจากโหนดนี้ถูกใช้อย่างไร: null = ไม่ได้ต่อ · 'run' = ใช้เฉพาะตอนเส้นขาวมาถึง · 'live' = ต้องใช้ต่อเนื่อง (เสียง จอแสดงผล อีเวนต์ที่เฝ้าค่า) */
  function usedBy(n) {
    if (state.nodes.get(n.id) !== n) return 'live';      // อยู่ข้างในจุดเชื่อมผสม
    if (useMap.has(n.id)) return useMap.get(n.id);
    useMap.set(n.id, null); let r = null;
    for (const c of state.conns) {
      if (c.kind !== 'v' || c.from !== n.id || c.bad) continue;
      const B = state.nodes.get(c.to), D = B && DEFS[B.type]; if (!D) continue;
      const u = D.poll ? 'live' : D.exec ? (D.compute ? 'live' : 'run') : D.compute && !D.create ? usedBy(B) : 'live';
      if (u === 'live') { r = u; break; } if (u) r = u;
    }
    useMap.set(n.id, r); return r;
  }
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
      // ประเภทเปลี่ยนภายหลัง (เช่น เปลี่ยนประเภทตัวแปร/สัญญาณ) → เส้นนี้ใช้ไม่ได้: แสดงเป็นเส้นแดงประ ไม่ส่งค่า
      const A0 = state.nodes.get(c.from), B0 = state.nodes.get(c.to);
      c.bad = !!(A0 && B0) && !canFlow(outType(A0, portNum(c.fp)), inType(B0, c.tp.slice(2)));
      if (c.bad) continue;
      if (!vin.has(c.to)) vin.set(c.to, []);
      vin.get(c.to).push({ key: c.tp.slice(2), from: c.from, idx: portNum(c.fp) });
      // ป้ายบอกว่าค่าในช่องนี้มาจากไหน (เหมือนภาพตัวอย่าง: “ชื่อโหนด - พอร์ต”)
      const A = state.nodes.get(c.from), B = state.nodes.get(c.to), r = B && B.rows[c.tp.slice(2)];
      if (A && r && r._src) r._src.textContent = `${shownTitle(A)} - ${(DEFS[A.type].vouts || [])[portNum(c.fp)] || ''}`;
    }
    order.forEach((n, i) => { n.ordEl.textContent = i + 1; });
    orderDirty = false; useMap.clear();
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

  /* ---------- ตัวตรวจการประมวลผล: วัดเฉพาะตอนเปิดหน้าต่าง (PERF = null = ไม่วัด ไม่เสียเวลา) ---------- */
  let PERF = null;
  const perfReset = () => { PERF = { at: nowMs(), frames: 0, total: 0, max: 0, nodes: new Map() }; };
  function perfAdd(n, ms, run) { let o = PERF.nodes.get(n.id); if (!o) PERF.nodes.set(n.id, o = { ms: 0, runs: 0 }); o.ms += ms; if (run) o.runs++; }
  function perfFrame(t0) { if (!PERF) return; const ms = nowMs() - t0; PERF.frames++; PERF.total += ms; if (ms > PERF.max) PERF.max = ms; }
  // อ่านผลแล้วเริ่มนับรอบใหม่ (หน่วย: ms และครั้ง ต่อวินาที)
  function perfRead() {
    if (!PERF) { perfReset(); return null; }
    const P = PERF, s = Math.max(0.001, (nowMs() - P.at) / 1000); perfReset();
    return { fps: P.frames / s, busy: P.total / s, frame: P.frames ? P.total / P.frames : 0, max: P.max, count: state.nodes.size, audio: [...state.nodes.values()].filter((n) => n.audio.inputs.length || n.audio.outputs.length).length,
      audioOn: running && ctx.state === 'running', latency: ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000,
      nodes: [...P.nodes].filter(([id]) => state.nodes.has(id)).map(([id, o]) => ({ id, title: shownTitle(state.nodes.get(id)), cat: DEFS[state.nodes.get(id).type].cat, ms: o.ms / s, runs: o.runs / s })) };
  }
  function evalNode(n, t) {
    const def = DEFS[n.type], t0 = PERF ? nowMs() : 0;
    const inactive = applyInputs(n);
    if (def.compute) {
      if (inactive || n._limit) n.vout = n.vout.map(() => null);
      else { try { n.vout = def.compute(n, t, env); } catch (e) { n.vout = n.vout.map(() => 0); } }
    }
    if (PERF) perfAdd(n, nowMs() - t0);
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
    if (tick % 6 === 0) { syncVarsUI(); if (BOARD) syncPins(); checkRefs(); }
    if (tick % 10 === 0) renderLocals();
  }

  /* ---------- ชื่อที่โหนดอ้างถึงไม่มีอยู่จริง → โหนดขึ้นสีแดงขณะกราฟทำงาน ----------
   * ตัวแปร (เลือกเอง หรือชื่อที่ได้จากเส้นสตริง) · ตัวแปรรายการ · สัญญาณของโปรเจกต์ · รวมโหนดข้างในจุดเชื่อมผสม */
  function refError(n, inner) {
    const q = (s) => '“' + (String(s).length > 24 ? String(s).slice(0, 23) + '…' : s) + '”', has = (nm) => state.vars.some((v) => v.name === nm);
    if (VAR_NODES.includes(n.type)) {
      const wired = n.driven.has('name'), nm = wired ? String(n.pe.name ?? '') : n.params.name;
      if (!nm && !wired) return n._ran && n.type !== 'ev_var' ? 'ยังไม่ได้เลือกตัวแปร' : null;
      return has(nm) ? null : nm ? 'ไม่พบตัวแปร ' + q(nm) : 'ไม่พบตัวแปร (ชื่อที่ต่อเข้ามาว่าง)';
    }
    if (DEFS[n.type] && DEFS[n.type].check) return DEFS[n.type].check(n);
    if (isSigNode(n)) return n.params.name && !sigDef(n.params.name) ? 'ไม่พบสัญญาณ ' + q(n.params.name) : null;
    const L = DEFS[n.type] && DEFS[n.type].params.find((d) => d.kind === 'listsel');
    if (L) return !n.driven.has(L.key) && n.params[L.key] && !has(n.params[L.key]) ? 'ไม่พบตัวแปร ' + q(n.params[L.key]) : null;
    const M = n.pe._mc;
    if (M && M.nodes && !inner) for (const o of M.nodes.values()) { const e = refError(o, true); if (e) return 'ข้างใน: ' + e; }
    return null;
  }
  function checkRefs() {
    for (const n of state.nodes.values()) {
      n._limit = limitError(n);
      const msg = n._limit || (running ? refError(n) : null); if (msg === (n._refErr || null) && (!msg || n.errEl.isConnected)) continue;
      const fresh = msg && msg !== n._refErr; n._refErr = msg;
      n.el.classList.toggle('bad', !!msg);
      if (!msg) { if (n.errEl) n.errEl.remove(); continue; }
      if (!n.errEl) { n.errEl = el('div', 'nerr'); n.errEl.setAttribute('role', 'alert'); }
      n.errEl.textContent = '⚠ ' + msg; n.errEl.title = msg; n.el.appendChild(n.errEl);
      if (fresh) log(msg, 'warn', n);
    }
  }

  /* ================= เส้นดำเนินการ (exec) =================
   * อีเวนต์ยิง → เดินตามเส้นขาวทีละโหนด → โหนดดึงค่าตัวเลขล่าสุดก่อนทำงาน
   */
  const varEvents = [], timers = [], keyEvents = [], sigEvents = [], busEvents = [];
  let steps = 0, stamp = 0, overflowAt = 0, startPending = false;

  function fire(n, out) {
    if (n._limit) return;                                  // โหนดที่บอร์ดทำไม่ได้ ไม่ทำงาน
    const p = 'x' + out;
    for (const c of state.conns.slice()) if (c.kind === 'x' && c.from === n.id && c.fp === p) {
      c._t = nowMs();
      const B = state.nodes.get(c.to); if (B) runNode(B, c.tp === 'xi' ? 0 : +c.tp.slice(2) || 0);
    }
  }
  // inIdx = จุดเข้า ▶ ที่งานมาถึง (โหนดที่มีหลายจุดเข้า เช่น ประตูกั้น: เข้า / เปิด / ปิด)
  function runNode(n, inIdx = 0) {
    if (++steps > 4000) {
      if (nowMs() - overflowAt > 3000) { overflowAt = nowMs(); toast('เส้นดำเนินการทำงานซ้ำมากเกินไป — หยุดไว้ก่อนเพื่อไม่ให้ค้าง'); log('เส้นดำเนินการทำงานเกิน 4000 ขั้นในเฟรมเดียว จึงหยุดไว้ก่อน — ตรวจดูว่ามีอีเวนต์ที่กระตุ้นตัวเองซ้ำหรือไม่', 'error'); }
      return;
    }
    if (orderDirty) computeOrder();
    if (n._limit) return;
    const def = DEFS[n.type];
    stamp++; env.pulling = true;
    try { pull(n, 0); } finally { env.pulling = false; }
    const t0 = n._ran = nowMs();
    let r = null;
    try { r = def.run ? def.run(n, env, inIdx) : 0; } catch (e) { console.error(e); r = null; }
    if (PERF) perfAdd(n, nowMs() - t0, true);
    if (r == null) return;
    if (Array.isArray(r)) r.forEach((i) => fire(n, i)); else fire(n, r);
  }
  // ดึงค่าใหม่จากโหนดค้นหา/คำนวณที่อยู่ต้นทาง (เช่น ตัวแปรที่เพิ่งถูกตั้งค่าในขั้นก่อนหน้า)
  function pull(n, depth) {
    const ins = vin.get(n.id);
    if (ins && depth < 64) for (const d of ins) {
      const S = state.nodes.get(d.from); if (!S || S._stamp === stamp) continue;
      const sd = DEFS[S.type];
      if (sd.compute && (!sd.create || sd.pullable) && !sd.exec && !sd.noPull) { S._stamp = stamp; pull(S, depth + 1); evalNode(S, ctx.currentTime); }
    }
    applyInputs(n);
  }
  function later(sec, n, out, ok) { if (running) timers.push({ at: nowMs() + Math.max(0, +sec || 0) * 1000, n, out, ok }); }
  function fireNow(n, out) { if (!running) return; steps = 0; n._ran = nowMs(); fire(n, out); }
  const alive = (n) => state.nodes.get(n.id) === n;

  function runEvents() {
    steps = 0;
    const T = nowMs() / 1000, all = [...state.nodes.values()];
    if (startPending) { startPending = false; all.filter((n) => n.type === 'ev_start').forEach((n) => fireNow(n, 0)); }
    for (const n of all) {
      const def = DEFS[n.type]; if (!def.poll) continue;
      let r = null; try { r = def.poll(n, T, env); } catch (e) {}
      if (r != null) { n._ran = nowMs(); if (PERF) perfAdd(n, 0, true); fire(n, r); }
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
    // อีเวนต์ทั่วไปจากโหนด/แอป (ปล่อยแป้น เสียงเล่นจบ MIDI …): โหนดที่มี def.on ตรงกันรับไปจัดการ
    let bg = 0;
    while (busEvents.length && bg++ < 200) {
      const e = busEvents.shift();
      for (const n of [...state.nodes.values()]) {
        const def = DEFS[n.type]; if (!def.handle || !(Array.isArray(def.on) ? def.on.includes(e.kind) : def.on === e.kind)) continue;
        let r = null; try { r = def.handle(n, e.data, env, e.kind); } catch (err) { console.error(err); }
        if (r == null) continue;
        n._ran = nowMs(); if (PERF) perfAdd(n, 0, true);
        if (Array.isArray(r)) r.forEach((i) => fire(n, i)); else fire(n, r);
      }
    }
    busEvents.length = 0;
    let guard = 0;
    while ((varEvents.length || sigEvents.length) && guard++ < 400) {
      if (varEvents.length) {
        const e = varEvents.shift();
        for (const n of state.nodes.values()) if (n.type === 'ev_var' && (n.driven.has('name') ? String(n.pe.name) === e.name : !n.params.name || n.params.name === e.name)) {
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
  // อุปกรณ์ที่โหนดใช้ (ไม่รวมรหัสผ่าน — อยู่ในเครื่องเท่านั้น) · เลือก “ทุกอุปกรณ์” = แนบทั้งหมด
  function devsUsed(lists) {
    const ids = new Set(); let any = false;
    lists.forEach((L) => L.forEach((n) => { const d = DEFS[n.type] && DEFS[n.type].params.some((x) => x.kind === 'devsel') && (n.params || n.p || {}).dev; if (d) ids.add(d); else if (d === '' && n.type === 'ev_device') any = true; }));
    if (BOARD && bcfg.dev !== 'sim') ids.add(bcfg.dev);
    return SH.devices.defs().filter((d) => any || ids.has(d.id) || ids.has(d.name));
  }
  function serialize(forHistory) {
    // นิยามสัญญาณที่ไฟล์นี้ใช้ แนบไปด้วย → เปิดไฟล์ .json ที่อื่นได้สัญญาณครบ
    const used = [...new Set([...state.nodes.values()].filter(isSigNode).map((n) => n.params.name))].map(sigDef).filter(Boolean);
    const mcs = forHistory ? [] : macrosUsed(new Set([...state.nodes.values()].map((n) => n.type)));
    const devs = forHistory || !SH || !SH.devices ? [] : devsUsed([[...state.nodes.values()], ...mcs.map((m) => m.graph.nodes || [])]);
    return {
      app: 'SoundNode', v: 4, author: 'น้ำ กรวิชญ์', preset: state.preset,
      ...(BOARD ? { kind: 'board', board: { ...bcfg } } : {}),
      ...(used.length && !forHistory ? { signals: used.map(normSig) } : {}),
      ...(mcs.length ? { macros: mcs } : {}),
      ...(devs.length ? { devices: devs } : {}),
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
    if (MACRO) saveMacroGraph(data);                 // แท็บตัวจัดการจุดเชื่อม: กราฟข้างในเก็บในนิยามของโปรเจกต์
    else if (SH) { if (!SH.player) try { localStorage.setItem(DOC_KEY(DOC_ID), JSON.stringify(data)); } catch (e) {} }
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
    wakeAudio();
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
    if (dirty && !confirm(`“${d.name}” ยังมีการแก้ไขที่ยังไม่ได้บันทึกเป็นไฟล์ .snode — ปิดแท็บนี้เลยไหม?`)) return;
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
    const live = running;
    // ไฟเขียว = กำลังทำงาน (หลายแท็บพร้อมกันได้) · จุดเทา = เปิดอยู่แต่หยุดไว้ · วงโปร่ง = ยังไม่ได้เปิด
    const tabs = SH ? SH.tabs().map((t) => (t.id === DOC_ID ? { ...t, live } : t))
      : docs.list.map((d, i) => ({ id: i, name: d.name, cur: i === docs.cur, loaded: i === docs.cur, live: i === docs.cur && live }));
    ftList.innerHTML = '';
    tabs.forEach((d, i) => {
      const on = d.cur;
      const t = el('div', 'ftab' + (on ? ' on' : '') + (d.loaded ? ' loaded' : '') + (d.live ? ' live' : '') + (d.kind && d.kind !== 'graph' ? ' ' + d.kind : ''));
      t.title = (d.live ? '● กำลังทำงานอยู่' : d.loaded ? '● เปิดอยู่ แต่หยุดไว้ (กด ▶ รัน)' : 'ยังไม่ได้เปิด — คลิกเพื่อเปิด')
        + ' — ' + d.name + (on ? ' · ดับเบิลคลิกเพื่อเปลี่ยนชื่อ' : '');
      t.innerHTML = '<i class="run"></i><span class="ftn"></span><button class="ftx" title="ปิดแท็บ">×</button>';
      const nm = t.querySelector('.ftn'); nm.textContent = d.name;
      t.addEventListener('click', (e) => { if (!e.target.closest('.ftx') && !e.target.closest('.ftin')) (SH ? SH.switchTo(d.id) : switchDoc(i)); });
      nm.addEventListener('dblclick', () => { if (on) renameDoc(i, nm); });
      t.querySelector('.ftx').addEventListener('click', (e) => { e.stopPropagation(); SH ? SH.close(d.id) : closeDoc(i); });
      if (SH && !SH.player) t.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); const H = window.parent.SN_HUB; if (H) H.tabMenu(d.id, e.clientX, e.clientY); });
      ftList.appendChild(t);
    });
    const a = ftList.querySelector('.ftab.on'); if (a) a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  window.SN_renderTabs = renderTabs;
  // ปุ่ม + : เลือกสร้างไฟล์กราฟ หรือไฟล์ “การจัดการ กลุ่มควบคุม UI”
  if ($('#ftadd')) $('#ftadd').addEventListener('click', (e) => (SH && SH.newUiDoc && window.SN_UI ? window.SN_UI.newFileMenu(e.currentTarget, SH) : SH ? SH.newDoc() : newDoc()));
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
    if (Array.isArray(data.devices) && SH && SH.devices) SH.devices.merge(data.devices);   // อุปกรณ์ที่ไฟล์นี้ใช้
    if (BOARD) { const b = normBoard(data.board), same = PINS && JSON.stringify(b) === JSON.stringify(bcfg); bcfg = b; if (!same) openBoard(); }
    // จุดเชื่อมผสมที่ติดมากับไฟล์/การทดลอง → เพิ่มเข้าโปรเจกต์ (ถ้ายังไม่มี) แล้วลงทะเบียนชนิดโหนด
    if (Array.isArray(data.macros) && data.macros.length) macroAdd(data.macros);
    MC.register(macroList());
    const map = {};
    (data.nodes || []).forEach((nd) => {
      const n = addNode(nd.type, nd.x, nd.y, nd.params || nd.p || {}, { title: nd.title, batch: true, id: nd.id, old: true });
      if (n) map[nd.id] = n.id;
    });
    (data.conns || []).forEach((c) => {
      let [a, ap, b, bp] = Array.isArray(c) ? c : [c.from, c.fp, c.to, c.tp];
      if (typeof ap === 'number') ap = 'a' + ap;
      if (typeof bp === 'number') bp = 'a' + bp;
      if (map[a] && map[b]) connect(map[a], ap, map[b], bp, true);
    });
    // วาดโหนดที่ประเภทพอร์ตขึ้นกับเส้นที่ต่อเข้ามาใหม่ ตามลำดับการไหล (สีพอร์ตถูกต้องหลังต่อเส้นครบ)
    computeOrder();
    order.filter(dynTyped).forEach((n) => rebuildNode(n));
    resync(); drawWires();
    if (!opt.noStart) startPending = true;
    save(opt.label);
  }

  /* ================= วาดโหนด ================= */
  const PORT_TIP = { a: 'พอร์ตสัญญาณเสียง', v: 'พอร์ตค่าตัวเลข', x: 'จุดเชื่อมดำเนินการ (ลำดับการทำงาน)' };
  function makePort(dir, p, type) {
    const e = el('div', `port ${dir} ${kindOf(p)}`); e.dataset.p = p;
    e.title = PORT_TIP[kindOf(p)];
    if (type) {   // พอร์ตค่า ◆: สีตามประเภท · รายการ = สี่เหลี่ยม
      e.dataset.t = type; e.style.setProperty('--pc', typeColor(type));
      if (isListT(type)) e.classList.add('lst');
      if (type === 'any' || type === 'list') e.classList.add('wild');
      e.title = `${dir === 'in' ? 'ช่องรับ' : 'ค่าออก'} ◆ ประเภท: ${typeName(type)}`;
    }
    return e;
  }

  /* ชื่อบนหัวโหนด: ปกติแสดงชื่อที่ผู้ใช้กำหนดเอง · ปิดได้ต่อไฟล์ (คลิกขวาที่แท็บ) เพื่อดูชื่อต้นฉบับของโหนด */
  const showOrig = () => !!(SH && SH.get && (SH.get(DOC_ID) || {}).orig);
  const shownTitle = (n) => (showOrig() ? DEFS[n.type].title : n.title);
  function paintTitle(n) {
    const h = n.el.querySelector('.nh'), def = DEFS[n.type], own = n.title !== def.title;
    h.querySelector('.nt').textContent = shownTitle(n);
    h.title = (own ? (showOrig() ? 'ชื่อที่กำหนดเอง: ' + n.title : 'ชื่อต้นฉบับ: ' + def.title) + '\n' : '') + def.desc + ' — ดับเบิลคลิกเพื่อเปลี่ยนชื่อ';
  }
  function paintTitles() { for (const n of state.nodes.values()) paintTitle(n); graphChanged(); drawWires(); }

  function renderNode(n) {
    const def = DEFS[n.type], cat = CATS[def.cat];
    const e = el('div', 'node' + (def.create ? '' : ' calc') + (def.exec ? ' ex' : '') + ' cat-' + def.cat);
    e.dataset.id = n.id; e.style.setProperty('--c', cat.color); e.style.setProperty('--ink', cat.ink);
    const h = el('div', 'nh', `<span class="ord"></span><span class="ic">${cat.icon}</span><span class="nt"></span><button class="nq" title="โหนดนี้คืออะไร ใช้งานอย่างไร">?</button><button class="nx" title="ลบโหนด (Delete)">×</button>`);
    n.ordEl = h.querySelector('.ord');
    e.appendChild(h);
    const b = el('div', 'nb'); e.appendChild(b);
    n.rows = {}; n.ctl = {}; n.readout = null; n.view = null;

    // แถวจุดเชื่อมดำเนินการ ▶ (เข้าซ้ายบน / ออกขวา)
    if (def.exec) {
      const ins = xinsOf(def), outs = xoutsOf(n), rows = Math.max(ins.length, outs.length);
      for (let i = 0; i < rows; i++) {
        const r = el('div', 'row xr'), L = el('span'), R = el('span');
        if (ins[i] != null) { L.textContent = ins[i]; r.appendChild(makePort('in', xinPort(i))); }
        if (outs[i] != null) { R.textContent = outs[i]; r.appendChild(makePort('out', 'x' + i)); }
        r.append(L, R); b.appendChild(r);
      }
    }
    const outs = [...def.outputs.map((l, i) => ['a' + i, l]), ...voutsOf(n).map((l, i) => ['v' + i, l, outType(n, i)])];
    const rows = Math.max(def.inputs.length, outs.length);
    for (let i = 0; i < rows; i++) {
      const r = el('div', 'row');
      const L = el('span'), R = el('span');
      if (def.inputs[i] != null) { L.textContent = def.inputs[i]; r.appendChild(makePort('in', 'a' + i)); }
      if (outs[i]) { R.textContent = outs[i][1]; R.className = kindOf(outs[i][0]) === 'v' ? 'vo' : ''; r.appendChild(makePort('out', outs[i][0], outs[i][2])); }
      r.append(L, R); b.appendChild(r);
    }
    def.params.forEach((d) => { if (shownParam(n, d)) b.appendChild(paramRow(n, d)); });

    if (def.view) {
      const W = 192, H = def.viewH || 80, s = Math.min(3, (window.devicePixelRatio || 1) * 1.5);
      const cv = el('canvas', 'view'); cv.width = W * s; cv.height = H * s; cv.style.height = H + 'px';
      const g = cv.getContext('2d'); g.setTransform(s, 0, 0, s, 0, 0);
      n.view = { cv, g, W, H };
      b.appendChild(cv);
      if (def.onView) {   // จอบนโหนดที่คลิกได้ (เช่น แป้นเปียโน): ส่งพิกัดในจอให้โหนดจัดการ
        const at = (ev) => { const r = cv.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * W, ((ev.clientY - r.top) / r.height) * H]; };
        cv.classList.add('hot');
        cv.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation(); ev.preventDefault();
          if (!running) { toast(STOPPED); return; }
          wakeAudio();
          cv.setPointerCapture(ev.pointerId);
          def.onView(n, ...at(ev), 'down', env);
          const up = (e2) => { cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); def.onView(n, ...at(e2), 'up', env); };
          cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        });
      }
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

    n.el = e; paintTitle(n); placeNode(n);
    if (n._refErr && n.errEl) { e.classList.add('bad'); e.appendChild(n.errEl); }
    world.appendChild(e);
  }

  // สร้างหน้าตาโหนดใหม่ (เช่น เพิ่ม/ลบสาขา) โดยคงเส้นที่ยังต่อได้
  function rebuildNode(n) {
    const old = n.el, sel = state.sel.has(n.id);
    renderNode(n); old.remove();
    // จุดเชื่อมที่หายไปหลังวาดใหม่ (เช่น ลดจำนวนสถานะ) → ลบเส้นที่ต่ออยู่
    state.conns.filter((c) => (c.from === n.id && !n.el.querySelector(`.port.out[data-p="${c.fp}"]`)) || (c.to === n.id && !n.el.querySelector(`.port.in[data-p="${c.tp}"]`)))
      .forEach((c) => removeConn(c.id, true));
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
    if (hasPort(d)) r.appendChild(makePort('in', 'p:' + d.key, inType(n, d.key)));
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
      n.ctl[d.key] = (x) => { if (document.activeElement !== tx) tx.value = x == null ? '' : Array.isArray(x) ? nice(x) : typeof x === 'number' ? +x.toFixed(4) : x; };
      r.appendChild(tx);
    } else if (d.kind === 'area') {
      const ta = el('textarea', 'ta'); ta.value = v; ta.spellcheck = false;
      ta.addEventListener('input', () => setParam(n, d.key, ta.value, false));
      ta.addEventListener('change', () => setParam(n, d.key, ta.value, true));
      stopKeys(ta);
      n.ctl[d.key] = (x) => { if (document.activeElement !== ta) ta.value = x == null ? '' : x; };
      r.appendChild(ta);
    } else if (d.kind === 'button') {
      const bt = el('button', 'evbtn wide'); bt.textContent = d.text || 'กด';
      bt.addEventListener('click', () => {
        if (!running && (!d.act || d.act === 'test')) { toast(STOPPED); return; }
        if (!d.act) return fireNow(n, 0);
        if (n.audio[d.act]) n.audio[d.act](n); else if (typeof DEFS[n.type][d.act] === 'function') DEFS[n.type][d.act](n, env);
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
        wakeAudio();
        setParam(n, 'file', val, true); paint(val);
        log('เลือกไฟล์เสียง ' + val, 'sys', n);
      });
      n.ctl[d.key] = paint;
      r.appendChild(sel);
    } else if (d.kind === 'devsel') {
      // อุปกรณ์ของโปรเจกต์ (เก็บเป็นรหัส เปลี่ยนชื่ออุปกรณ์แล้วโหนดยังใช้ได้) · ต่อสตริงชื่ออุปกรณ์เข้ามาได้
      const sel = el('select', 'dd wide'), DV = SH && SH.devices;
      const fill = () => {
        const L = DV ? DV.list().filter((x) => x.kind !== 'board') : [], on = n.driven.has(d.key), ref = on ? String(n.pe[d.key] ?? '') : n.params[d.key], hit = on && DV ? DV.find(ref) : null, cur = hit ? hit.id : ref;
        sel.innerHTML = '';
        const add = (v, t) => { const o = el('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
        if (d.any) add('', '— ทุกอุปกรณ์ USB / ออนไลน์ —');
        if (!L.some((x) => x.id === cur) && (cur || !d.any)) add(cur || '', cur ? (on ? cur : 'อุปกรณ์') + ' (ไม่พบ)' : '— เลือกอุปกรณ์ —');
        L.forEach((x) => add(x.id, x.name));
        if (SH && !SH.player) add('__mgr', '⚙ จัดการ / เพิ่มอุปกรณ์…');
        sel.value = cur || '';
      };
      fill(); n.refreshDev = fill; n.ctl[d.key] = fill;
      sel.addEventListener('change', () => {
        if (sel.value === '__mgr') { fill(); try { window.parent.SN_HUB.open('devices', n.params[d.key]); } catch (e) {} return; }
        setParam(n, d.key, sel.value, true);
      });
      r.appendChild(sel);
    } else if (d.kind === 'pin') {
      // ขาของบอร์ด: รายการตามชนิดบอร์ดและแบบที่เลือก · ขาอื่นพิมพ์เองได้
      const sel = el('select', 'dd wide');
      const fill = () => {
        const t = (PINS && PINS.type()) || 'other', cur = String(n.params[d.key] ?? ''), L = [...(d.none ? [''] : []), ...BD.pinsFor(t === 'other' ? bcfg.sim : t, d.pmode || n.params.mode)];
        sel.innerHTML = '';
        (L.includes(cur) ? L : [cur, ...L]).forEach((p) => { const o = el('option'); o.value = p; o.textContent = p || d.none || '— เลือกขา —'; sel.appendChild(o); });
        const o = el('option'); o.value = '__own'; o.textContent = 'พิมพ์ชื่อขาเอง…'; sel.appendChild(o); sel.value = cur;
      };
      fill(); n.refreshDev = fill; n.ctl[d.key] = fill;
      sel.addEventListener('change', () => {
        let v = sel.value;
        if (v === '__own') { const s = prompt('ชื่อขาตามที่เขียนบนบอร์ด เช่น D9 หรือ A0 (ESP32 ใช้เลข GPIO เช่น D25)', n.params[d.key]); v = s == null ? null : BD.pinName(s); if (s != null && !v) toast('ชื่อขาไม่ถูกต้อง — ใช้แบบ D9 หรือ A0'); }
        if (v || (d.none && v === '')) { setParam(n, d.key, v, true); syncPins(); } fill();
      });
      r.appendChild(sel);
    } else if (d.kind === 'devsig') {
      // ชื่อสัญญาณ: พิมพ์เอง หรือเลือกจากที่อุปกรณ์เคยส่งมา
      const tx = el('input', 'txt wide'), dl = el('datalist'); tx.type = 'text'; tx.value = v; tx.spellcheck = false; dl.id = 'dl-' + n.id; tx.setAttribute('list', dl.id); tx.setAttribute('autocomplete', 'off');
      tx.placeholder = d.def === '' ? 'ทุกสัญญาณ' : 'เช่น ปุ่ม';
      tx.addEventListener('focus', () => { const DV = SH && SH.devices, D = DV && DV.find(n.pe.dev); dl.innerHTML = ''; (n.type === 'dev_send' ? (D && /pointer|tilt/.test(D.kind) ? ['สั่น'] : []) : D ? DV.sigs(D.id) : []).forEach((s) => { const o = el('option'); o.value = s; dl.appendChild(o); }); });
      tx.addEventListener('input', () => setParam(n, d.key, tx.value, false));
      tx.addEventListener('change', () => setParam(n, d.key, tx.value.trim(), true));
      stopKeys(tx);
      n.ctl[d.key] = (x) => { if (document.activeElement !== tx) tx.value = x == null ? '' : x; };
      r.append(tx, dl);
    } else if (d.kind === 'sigdef') {
      // เลือกสัญญาณของโปรเจกต์ (สร้างใหม่ได้จากที่นี่)
      const sel = el('select', 'dd wide');
      const fill = () => {
        const defs = sigDefs(), cur = n.params[d.key];
        sel.innerHTML = '';
        const add = (v, t) => { const o = el('option'); o.value = v; o.textContent = t; sel.appendChild(o); };
        if (!cur || !defs.some((s) => s.name === cur)) add(cur || '', cur ? cur + ' (ไม่มีในโปรเจกต์)' : '— เลือกสัญญาณ —');
        defs.forEach((s) => add(s.name, '📡 ' + s.name + (s.params.length ? ` (${s.params.length})` : '')));
        add('__new', '＋ สร้างสัญญาณใหม่');
        if (defs.length && SH && !SH.player) add('__mgr', '⚙ จัดการสัญญาณ…');
        sel.value = cur || '';
      };
      fill(); n.refreshVars = fill;
      sel.addEventListener('change', () => {
        let v = sel.value;
        if (v === '__mgr') { fill(); openSignals(n.params[d.key]); return; }
        if (v === '__new') {
          v = nextSigName();                        // สร้างทันที แล้วเปิดตัวจัดการสัญญาณให้ตั้งชื่อ/พารามิเตอร์ต่อ
          setSigDefs([...sigDefs(), { name: v, params: [{ name: 'ค่า', type: 'num' }] }]);
          openSignals(v);
        }
        n.params[d.key] = n.pe[d.key] = v;
        syncSigNode(n); refreshVarNodes(); save('เลือกสัญญาณ “' + v + '”');
      });
      r.appendChild(sel);
    } else if (d.kind === 'select' || d.kind === 'varselect' || d.kind === 'localselect' || d.kind === 'listsel' || d.kind === 'sigselect' || d.kind === 'timersel' || d.kind === 'uisel') {
      const sel = el('select', 'dd wide');
      const dyn = d.kind !== 'select';
      const namesOf = (type) => [...new Set([...state.nodes.values()].filter((o) => o.type === type).map((o) => String(o.params.name)))].map((s) => [s, s]);
      const fill = () => {
        if (d.kind === 'uisel') {     // ดัชนีกลุ่มควบคุม UI จากไฟล์ “การจัดการ กลุ่มควบคุม UI”
          const cur = String(n.params[d.key] ?? '');
          const opts = (window.SN_UI && SH && SH.uiDoc ? window.SN_UI.choices(SH.uiDoc(), d.ui) : []).map(([k, t]) => [String(k), `${t} · ${k}`]);
          if (d.any) opts.unshift(['0', '— ทุกปุ่ม —']);
          if (!opts.some(([o]) => o === cur)) opts.unshift([cur, !+cur ? '— เลือกกลุ่มควบคุม UI —' : `ดัชนี ${cur} (ไม่พบ)`]);
          sel.innerHTML = '';
          opts.forEach(([val, txt]) => { const o = el('option'); o.value = val; o.textContent = txt; sel.appendChild(o); });
          sel.value = cur;
          return;
        }
        const isVar = d.kind === 'varselect', cur = isVar && n.driven.has(d.key) ? String(n.pe[d.key] ?? '') : n.params[d.key];   // ชื่อตัวแปรต่อเส้นสตริงได้ → แสดงชื่อที่ได้รับจริง
        let opts = d.kind === 'varselect' ? state.vars.map((x) => [x.name, x.name])
          : d.kind === 'listsel' ? state.vars.filter((x) => isListT(x.type)).map((x) => [x.name, `${x.name} (${typeName(x.type)})`])
          : d.kind === 'localselect' ? namesOf('setlocal')
          : d.kind === 'sigselect' ? namesOf('signal')
          : d.kind === 'timersel' ? namesOf('timer_start')
          : d.options;
        if (d.any) opts = [['', '— ทุกตัวแปร —'], ...opts];
        sel.innerHTML = '';
        if (dyn && !opts.some(([o]) => o === cur)) {
          const o = el('option'); o.value = cur;
          const none = d.kind === 'listsel' ? '— เลือกตัวแปรรายการ / ต่อเส้น ◆ —' : d.kind === 'sigselect' ? '— เลือกสัญญาณ —' : d.kind === 'timersel' ? '— เลือกตัวจับเวลา —' : '— เลือกตัวแปร —';
          o.textContent = cur ? cur + (isVar ? ' (ไม่พบ)' : ' (ยังไม่มี)') : none; sel.appendChild(o);
        }
        opts.forEach(([val, txt]) => { const o = el('option'); o.value = val; o.textContent = txt; sel.appendChild(o); });
        if (isVar) { const o = el('option'); o.value = '__new'; o.textContent = '＋ สร้างตัวแปรใหม่'; sel.appendChild(o); }
        sel.value = cur;
      };
      fill();
      if (dyn) n.refreshVars = fill;
      if (d.kind === 'varselect') n.ctl[d.key] = fill;
      if (d.kind === 'uisel') { n.ctl[d.key] = fill; n.refreshUi = fill; }
      sel.addEventListener('change', () => {
        if (d.kind === 'varselect' && sel.value === '__new') { const nm = newVar(); setParam(n, d.key, nm, true); focusVar(nm); return; }
        setParam(n, d.key, d.kind === 'uisel' ? +sel.value || 0 : sel.value, true);
      });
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
      const num = el('input', 'num wide'), lt = n.params.mode === 'lt'; num.type = lt ? 'number' : 'text'; num.step = 'any'; num.value = c; num.spellcheck = false; if (!lt) num.placeholder = 'ตัวเลข หรือข้อความ';
      num.addEventListener('change', () => { const s = num.value.trim(), x = s !== '' && isFinite(s) ? +s : lt ? NaN : s; if (Number.isNaN(x)) { num.value = cs[i]; return; } cs[i] = x; save('แก้ค่าของสาขา ' + (i + 1)); });
      stopKeys(num);
      r.append(lab, num, makePort('out', 'x' + (i + 1)));
      box.appendChild(r);
    });
    const ctl = el('div', 'casectl');
    const add = el('button', 'cbtn', '+ เพิ่มสาขา'), rm = el('button', 'cbtn', '− ลบสาขา');
    add.addEventListener('click', () => { const z = cs[cs.length - 1]; cs.push(!cs.length ? 1 : typeof z === 'number' ? z + 1 : ''); rebuildNode(n); save('เพิ่มสาขา'); });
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
      wakeAudio();
      const buf = await window.SN_AUDIO.put(ctx, f.name, await f.arrayBuffer());
      if (!alive(n)) return;
      setParam(n, 'file', f.name, !quiet);
      n.ctl.file && n.ctl.file(f.name);
      if (!n.params.play) { setParam(n, 'play', true, false); n.ctl.play && n.ctl.play(true); }
      const msg = `เปิดไฟล์เสียง ${f.name} (${buf.duration.toFixed(1)} วินาที · ${buf.numberOfChannels === 1 ? 'โมโน' : 'สเตอริโอ'} · ${(buf.sampleRate / 1000).toFixed(1)} kHz)`;
      toast('♪ ' + msg); log(msg, 'sys', n); touch();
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
      xinsOf(def).forEach((o) => P.push(['x', 'เข้า', o || 'รับงานจากเส้นขาว (ลำดับการทำงาน)']));
      xoutsOf(n).forEach((o) => P.push(['x', 'ออก', o || 'ทำงานต่อ']));
      if (def.cases) P.push(['x', 'ออก', 'สาขาตามค่าที่ตั้ง (เพิ่ม/ลบได้)']);
    }
    def.inputs.forEach((l) => P.push(['a', 'เข้า', 'เสียง: ' + l]));
    def.outputs.forEach((l) => P.push(['a', 'ออก', 'เสียง: ' + l]));
    def.params.filter((d) => hasPort(d) && shownParam(n, d)).forEach((d) => P.push(['v', 'เข้า', `${d.label} · ${typeName(inType(n, d.key))}`]));
    voutsOf(n).forEach((l, i) => P.push(['v', 'ออก', `${l} · ${typeName(outType(n, i))}`]));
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
    $('#info').hidden = t !== 'info'; $('#logPane').hidden = t !== 'log'; $('#monPane').hidden = t !== 'mon';
    $('[data-a="log"]').classList.toggle('on', t === 'log');
    if (t === 'log') { logUnread = 0; $('#logBadge').hidden = true; logList.scrollTop = logList.scrollHeight; }
  }
  document.querySelectorAll('.rtabs button').forEach((b) => b.addEventListener('click', () => setRightTab(b.dataset.t)));
  $('#logClear').addEventListener('click', clearLog);
  $('#logFilter').addEventListener('change', (e) => { logList.dataset.f = e.target.value; });

  /* ================= แท็บจอภาพสด: สะท้อนภาพจากโหนดสเปกตรัม/ออสซิลโลสโคป/มาตรวัด ================= */
  const monList = $('#monList'), monItems = new Map();   // id → { n, cv, g, ro }
  const MON_ORDER = { fft: 0, scope: 1, meter: 2, response: 3, watch: 4 };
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
    $('#monCount').textContent = want.length || '';
    if (!want.length) monList.innerHTML = '<div class="monempty">ยังไม่มีโหนดสเปกตรัม ออสซิลโลสโคป หรือมาตรวัดในกราฟ — เพิ่มจากหมวด “วิเคราะห์” แล้วภาพจะแสดงที่นี่</div>';
  }
  function drawMonitor(tick) {
    if (tick % 30 === 1) syncMonitor();
    if (rightTab !== 'mon' || !panels.right) return;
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
  // เส้นค่า ◆ ใช้สีของประเภทข้อมูล (ค่าใดก็ได้ → สีตามช่องปลายทาง) · เส้นเสียงใช้สีหมวดของต้นทาง
  function wireColor(c) {
    if (c.kind === 'x') return EXEC_COL;
    const A = state.nodes.get(c.from);
    if (c.kind === 'v') {
      if (c.bad) return '#f0584e';
      let t = outType(A, portNum(c.fp));
      if (t === 'any' || t === 'list') { const B = state.nodes.get(c.to); if (B) t = inType(B, c.tp.slice(2)); }
      return typeColor(t);
    }
    return CATS[DEFS[A.type].cat].color;
  }

  let wireEls = new Map();
  function drawWires() {
    touch();
    let s = '';
    if (orderDirty) computeOrder();
    for (const c of state.conns) {
      const A = state.nodes.get(c.from); if (!A || !state.nodes.get(c.to)) continue;
      const pa = portPos(c.from, 'out', c.fp), pb = portPos(c.to, 'in', c.tp), d = curve(pa, pb);
      c._mid = midpoint(pa, pb); c._lit = false;
      const tip = c.bad ? 'ประเภทข้อมูลไม่ตรงกันแล้ว — เส้นนี้ไม่ส่งค่า (ลบแล้วต่อใหม่ผ่านโหนดแปลงประเภท)' : 'คลิกเพื่อลบเส้น · คลิกขวาเพื่อดูเมนู';
      s += `<g class="wg ${c.kind}${c.bad ? ' bad' : ''}" data-id="${c.id}"><path class="wire ${c.kind}" d="${d}" stroke="${wireColor(c)}"/><path class="flowline ${c.kind}" d="${d}"/><path class="hit" d="${d}"><title>${tip}</title></path></g>`;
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
    const aEl = state.nodes.get(anchor.nid).el.querySelector(`.port.${anchor.dir}[data-p="${anchor.p}"]`);
    const at = (aEl && aEl.dataset.t) || null;
    tmp.setAttribute('stroke', kind === 'x' ? EXEC_COL : kind === 'v' && at ? typeColor(at) : CATS[DEFS[state.nodes.get(anchor.nid).type].cat].color);
    // ระหว่างลากเส้นค่า: ช่องที่ต่างประเภทจะจางลง (ปล่อยลงได้ แต่จะแทรกโหนดแปลงประเภทให้)
    if (kind === 'v' && at) world.querySelectorAll(`.port.v.${anchor.dir === 'out' ? 'in' : 'out'}`).forEach((p) => {
      const t = p.dataset.t || 'num';
      if (!(anchor.dir === 'out' ? canFlow(at, t) : canFlow(t, at))) p.classList.add('conv');
    });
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
      world.querySelectorAll('.port.conv').forEach((p) => p.classList.remove('conv'));
      const t = document.elementFromPoint(ev.clientX, ev.clientY);
      const pt = t && t.closest && t.closest('.port');
      if (pt) {
        const nid2 = pt.closest('.node').dataset.id, p2 = pt.dataset.p, dir2 = pt.classList.contains('in') ? 'in' : 'out';
        if (dir2 !== anchor.dir) {
          if (anchor.dir === 'out') connect(anchor.nid, anchor.p, nid2, p2);
          else connect(nid2, p2, anchor.nid, anchor.p);
        }
      } else if (t && canvas.contains(t) && !t.closest('.node') && !isUi(t)) {
        openMenu(ev.clientX, ev.clientY, { ...anchor, kind, t: at || 'any' });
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
  // เส้นค่า ◆: เลือกเฉพาะช่องที่ประเภทตรงกัน (ประเภทที่เปลี่ยนตามการตั้งค่า ถือว่า “ค่าใดก็ได้”)
  function firstPort(def, pending) {
    if (pending.kind === 'x') {
      if (!def.exec) return null;
      return pending.dir === 'out' ? (xinsOf(def).length ? 'xi' : null) : (def.exec.outs.length || def.xouts ? 'x0' : null);
    }
    if (pending.dir === 'out') {
      if (pending.kind === 'a') return def.inputs.length ? 'a0' : null;
      const d = def.params.find((p) => hasPort(p) && p.kind !== 'hidden' && p.item == null && canFlow(pending.t, def.ptype ? 'any' : paramType(p)))
        || def.params.find((p) => hasPort(p) && canFlow(pending.t, def.ptype ? 'any' : paramType(p)));
      return d ? 'p:' + d.key : null;
    }
    if (pending.kind === 'a') return def.outputs.length ? 'a0' : null;
    const vt = typeof def.vtypes === 'function' ? null : def.vtypes;
    const i = (def.vouts || []).findIndex((_, k) => canFlow(vt ? vt[k] || 'num' : def.vtypes ? 'any' : 'num', pending.t));
    return i >= 0 ? 'v' + i : null;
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
    if (t && t.trim()) { n.title = t.trim(); paintTitle(n); graphChanged(); save('เปลี่ยนชื่อโหนด'); if (showOrig()) toast('ตั้งชื่อแล้ว — ไฟล์นี้กำลังแสดงชื่อต้นฉบับอยู่ (คลิกขวาที่แท็บเพื่อเปลี่ยน)'); }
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
        ['◈ รวมเป็นจุดเชื่อมผสม…', collapseSel],
        ['ตัดเส้นทั้งหมดของโหนดที่เลือก', () => { state.conns.filter((c) => state.sel.has(c.from) || state.sel.has(c.to)).forEach((c) => removeConn(c.id, true)); drawWires(); save('ตัดเส้น'); }],
        [`ลบ ${k} โหนด`, () => removeNodes(state.sel), true, 'Delete'],
      ]);
      return;
    }
    const mcd = DEFS[n.type].mc && !DEFS[n.type].gone ? DEFS[n.type].mc : null;
    actionMenu(cx, cy, n.title, CATS[DEFS[n.type].cat].color, [
      ...(mcd ? [['◈ เปิดในตัวจัดการจุดเชื่อม', () => openMacro(mcd)]] : []),
      ['ทำสำเนาโหนด', duplicateSel, false, 'Ctrl+D'],
      ['คัดลอก', copySel, false, 'Ctrl+C'],
      ['เปลี่ยนชื่อ', () => renameNode(n)],
      ...(DEFS[n.type].cat !== 'event' && n.type !== 'mc_in' && n.type !== 'mc_out' ? [['◈ รวมเป็นจุดเชื่อมผสม…', collapseSel]] : []),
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
    menu.appendChild(el('div', 'mtitle', pending ? (pending.kind === 'v' ? `เพิ่มโหนดแล้วต่อค่า ◆ ${esc(typeName(pending.t))}` : KT[pending.kind]) : 'เพิ่มโหนด'));
    menu.classList.add('libmenu');
    if (!pending && clip) {
      const bt = el('button', 'paste'); bt.style.setProperty('--c', '#ececf2');
      bt.append(document.createTextNode(`วาง ${clip.nodes.length} โหนดที่คัดลอกไว้`), el('kbd', '', 'Ctrl+V'));
      bt.addEventListener('click', () => { closeMenu(); paste(pos); });
      menu.appendChild(bt);
    }
    if (!pending && !MACRO && !BOARD) {
      const bt = el('button', 'paste mcnew'); bt.style.setProperty('--c', CATS.macro.color);
      bt.append(document.createTextNode('◈ สร้างจุดเชื่อมผสมใหม่…'));
      bt.title = 'โหนดที่สร้างเองจากกลุ่มโหนด — แก้ไขในแท็บ “ตัวจัดการจุดเชื่อม” (หรือเลือกหลายโหนด → คลิกขวา → รวมเป็นจุดเชื่อมผสม)';
      bt.addEventListener('click', () => { closeMenu(); newMacro(); });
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
  // ซ่อนจากคลังโหนด: จุดเข้า/ออก (เฉพาะแท็บจุดเชื่อมผสม) · นิยามที่ถูกลบ · โหนดผสมที่จะซ้อนตัวเอง · โหนดที่มีได้ตัวเดียวแล้วมีอยู่
  const libHidden = (k, d) => (d.hidden && !(d.hidden === 'macro' && MACRO)) || (MACRO && d.mc && MC.uses(d.mc, MACRO))
    || !fits(k) || (d.unique && [...state.nodes.values()].some((n) => n.type === k));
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
      return Object.entries(DEFS).filter(([k, d]) => (!t || !t.types || t.types.includes(k)) && !libHidden(k, d) && (!opt.filter || opt.filter(k, d)));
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
        // ชั้นที่สอง: กลุ่มย่อยในหมวด (def.sub) เรียงตามลำดับที่พบครั้งแรก — พับเก็บได้เช่นกัน (จำว่าพับไว้ด้วยคีย์ “-หมวด/กลุ่มย่อย”)
        const subs = [];
        mine.forEach(([type, d]) => { const sn = d.sub || 'ทั่วไป'; let s = subs.find((x) => x.name === sn); if (!s) subs.push(s = { name: sn, list: [] }); s.list.push([type, d]); });
        const its = [], subGs = [];
        subs.forEach((s) => {
          const sk = '+' + ck + '/' + s.name;   // กลุ่มย่อยปิดไว้ก่อน — จำเฉพาะกลุ่มที่ผู้ใช้กางเอง
          const sg = el('div', 'lsg'), sh = el('button', 'lsh', '<span class="larr"></span><i class="ldot"></i><span class="lnm"></span><span class="lcnt"></span>');
          sh.querySelector('.lnm').textContent = s.name;
          const sb = el('div', 'lsb');
          const sits = s.list.map(([type, d]) => { const it = makeItem(type, d, cat); sb.appendChild(it); its.push(it); return it; });
          sg.append(sh, sb); body.appendChild(sg);
          sh.addEventListener('click', () => {
            const isOpen = sg.classList.toggle('open');
            if (!input.value.trim()) { if (isOpen) open.add(sk); else open.delete(sk); keep(); }
          });
          subGs.push({ key: sk, g: sg, its: sits, cnt: sh.querySelector('.lcnt') });
        });
        g.append(h, body); groupsEl.appendChild(g);
        const gr = { key: ck, g, h, its, subs: subGs, cnt: h.querySelector('.lcnt') };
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
        gr.subs.forEach((sg) => {
          const k = sg.its.filter((it) => !it.hidden).length;
          sg.cnt.textContent = k; sg.g.hidden = !k;
          sg.g.classList.toggle('open', s ? k > 0 : opt.openAll || open.has(sg.key));
        });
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
        const cnt = Object.entries(DEFS).filter(([k, d]) => !libHidden(k, d) && (!t.types || t.types.includes(k)) && (!opt.filter || opt.filter(k, d))).length;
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
      onPick: addCenter,
    });
    pal.appendChild(leftLib.el);
  }
  function addCenter(type) {                              // เพิ่มโหนดกลางพื้นที่กราฟ
    const r = canvas.getBoundingClientRect(), c = toWorld(r.left + r.width / 2, r.top + r.height / 2), jitter = (state.nodes.size % 5) * 16;
    const n = addNode(type, c.x - 105 + jitter, c.y - 70 + jitter);
    if (n) selectOnly(n.id);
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
    computeOrder(); order.filter((n) => dynTyped(n) && Object.values(map).includes(n.id)).forEach((n) => rebuildNode(n));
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
  // ปล่อยแป้น → อีเวนต์ “เมื่อปล่อยแป้นพิมพ์” · กดแป้น → แป้นเปียโนย่อส่วน (ส่งเป็นอีเวนต์ทั่วไป)
  window.addEventListener('keyup', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/INPUT|SELECT|TEXTAREA/.test(tag) || e.ctrlKey || e.metaKey) return;
    env.emit('keyup', e.key.toLowerCase());
  });
  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (/INPUT|SELECT|TEXTAREA/.test(tag) || e.ctrlKey || e.metaKey || e.repeat) return;
    env.emit('keydown', e.key.toLowerCase());
  });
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
      else if (k === 'o') { e.preventDefault(); openPicker(); }
      else if (k === 'f') { e.preventDefault(); openFind(); }
      return;
    }
    // ปุ่มลัดของปุ่มบนจอ UI (กลุ่มควบคุม UI) → อีเวนต์ “เมื่อกลุ่มควบคุม UI เกิดผล” ในทุกไฟล์
    const uiHit = !e.repeat && k.length === 1 && (running || (SH && SH.tabs().some((t) => t.live))) && SH && SH.uiKey ? SH.uiKey(k) : false;
    // อีเวนต์ “เมื่อกดแป้นพิมพ์” มาก่อนคีย์ลัด
    if (running && !e.repeat && [...state.nodes.values()].some((n) => n.type === 'ev_key' && String(n.params.key).toLowerCase() === k)) {
      keyEvents.push(k); e.preventDefault(); return;
    }
    if (uiHit) { e.preventDefault(); return;
    }
    // โหนดที่ใช้แป้นพิมพ์เอง (เช่น เปียโนย่อส่วน) → แป้นนั้นไม่ทำคีย์ลัดเดิม
    if (running && [...state.nodes.values()].some((n) => DEFS[n.type].grabKey && DEFS[n.type].grabKey(n, k))) { e.preventDefault(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.sel.size) { removeNodes(state.sel); e.preventDefault(); }
    else if (k === 'f') fitView();
    else if (k === 'l') setFlow(!state.flow);
    else if (e.key === '[') setPanels(!panels.left, panels.right);
    else if (e.key === ']') setPanels(panels.left, !panels.right);
    else if (e.key === '\\') toggleFull();
    else if (BOARD && (k === 'r' || k === 'p')) return;         // ไฟล์ควบคุมบอร์ดไม่มีเสียงให้อัดหรือทำรายงาน
    else if (k === 'r') (rec.on ? stopRec() : startRec());
    else if (k === 'p') withMeasure('รายงานการทดลอง', openReport);
    else if (k === 'v') showVars(varWin.hidden);
    else if (e.key === 'Escape') { closeMenu(); closePop(); closeHelp(); selectOnly(null); }
    else if (e.key === ' ') { e.preventDefault(); if (!e.repeat) userRun(!running); }
    else if (!MACRO && !BOARD && /^[0-9]$/.test(e.key)) { const P = PRESETS[e.key === '0' ? 9 : +e.key - 1]; if (P) applyPreset(P.id); }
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
  /* บันทึกเป็นไฟล์: Ctrl+S = ทับไฟล์เดิมของแท็บนี้ (ครั้งแรกเลือกที่เก็บ) · as = บันทึกเป็นไฟล์ใหม่ — ดู saveTo ใน js/snfile.js */
  let saving = false;
  async function exportFile(as) {
    if (saving) return; saving = true;
    try {
      flushPendingSave();
      const F = window.SN_FILE;
      const r = MACRO && SH && SH.buildPack           // แท็บตัวจัดการจุดเชื่อม → ชุดส่งออก (จุดเชื่อมผสมนี้ + สิ่งที่มันใช้)
        ? await F.saveTo(() => SH.buildPack({ files: [], macros: [MACRO], signals: [] }, docName()), 'pack', docName(), 'mac:' + MACRO, { as })
        : await F.saveTo(() => serialize(), 'graph', docName() || `soundnode-${state.preset || 'lab'}`, 'doc:' + (DOC_ID || 'single'), { as });
      if (!r) return;                                  // ผู้ใช้กดยกเลิก
      markClean();
      if (r.how === 'new' && SH && !MACRO) SH.rename(DOC_ID, F.baseOf(r.name), true);
      toast(F.howText(r)); log(F.howText(r), 'sys');
    } catch (e) { toast('บันทึกไม่สำเร็จ: ' + (e && e.message || e)); log('บันทึกไม่สำเร็จ: ' + (e && e.message || e), 'error'); }
    finally { saving = false; }
  }
  // เปิดไฟล์ด้วยหน้าต่างของระบบ (จำไฟล์ไว้ให้บันทึกทับได้) · เบราว์เซอร์ที่ไม่รองรับใช้ <input type=file>
  async function openPicker() {
    try { const r = await window.SN_FILE.pick(); if (r === undefined) $('#fileIn').click(); else if (r) openSnFile(r.file, r.handle); }
    catch (e) { $('#fileIn').click(); }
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

  /* ---------- การส่งออกที่ต้องใช้ผลวัดจากกราฟที่รันแล้ว (ภาพจอวิเคราะห์ · รายงาน) ---------- */
  const MEASURE_S = 2;
  const needRun = () => state.nodes.size > 0 && !running && measured !== graphSig();
  let asking = false;
  async function withMeasure(what, fn) {
    if (asking) return;
    if (!needRun()) return fn();
    asking = true;
    try {
      const pick = await new Promise((ok) => {
        const d = el('dialog', 'askrun', `<b>${measured == null ? 'ยังไม่มีผลวัด' : 'กราฟถูกแก้หลังจากรันครั้งล่าสุด'}</b>
          <p>${what}ใช้ค่าและภาพบนจอที่ได้จากการรัน ${measured == null ? 'ตอนนี้จอยังว่างอยู่' : 'ผลที่เห็นอยู่อาจไม่ตรงกับกราฟปัจจุบัน'}</p>
          <p class="sub">ถ้าต้องพูดใส่ไมค์ กดปุ่ม หรือรอให้ถึงจังหวะที่ต้องการ ให้ยกเลิก แล้วกด ▶ รัน เอง จากนั้นส่งออกได้ทั้งขณะรันและหลังกดหยุด</p>
          <div><button data-v="">ยกเลิก</button><button data-v="now">ส่งออกเลย</button><button data-v="run" class="pri">▶ รัน ${MEASURE_S} วินาทีแล้วส่งออก</button></div>`);
        let v = '';
        d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { v = b.dataset.v; d.close(); } });
        d.addEventListener('keydown', (e) => e.stopPropagation()); d.addEventListener('keyup', (e) => e.stopPropagation());
        d.addEventListener('close', () => { d.remove(); ok(v); });
        document.body.appendChild(d); d.showModal(); d.querySelector('.pri').focus();
      });
      if (!pick || closed) return;
      if (pick === 'now') return await fn();
      const run = (setRun(true), env.runId);
      toast('▶ กำลังรันเพื่อเก็บผลวัด…');
      await new Promise((r) => setTimeout(r, MEASURE_S * 1000));
      if (closed) return;
      const mine = () => running && env.runId === run;       // ผู้ใช้กดหยุด/รันใหม่เองระหว่างนี้ → ไม่ไปยุ่งกับสถานะ
      try { await fn(); } finally { if (mine() && !rec.on) setRun(false); }
    } finally { asking = false; }
  }

  /* ---------- อัดเสียงจากเอาต์พุตหลัก (หลังตัวจำกัดเสียง = เสียงที่ได้ยินจริง) ---------- */
  const rec = { on: false, chunks: [[], []], len: 0, sp: null, sink: null, timer: null };
  const REC_MAX_S = 600;
  const recPill = $('#recpill');
  const fmtDur = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function startRec() {
    if (rec.on) return;
    rec.auto = !running;                                   // อัดตอนหยุดอยู่ → รันให้ และหยุดให้เมื่ออัดเสร็จ
    if (!running) setRun(true); else wakeAudio();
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
    if (rec.auto && running) setRun(false);
    rec.auto = false;
    const secs = rec.len / ctx.sampleRate;
    if (discard) { log('ยกเลิกการอัดเสียง', 'sys'); return; }
    if (secs < 0.2) { toast('ยังไม่มีเสียงที่อัดไว้ — กด ▶ รัน (Space) แล้วลองใหม่'); return; }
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
    const vrows = state.vars.map((v) => `<tr><td>${esc(v.name)}</td><td><b>${esc(isListT(v.type) ? nice(v.value) : v.type === 'str' ? v.value : fmtV(+v.value))}</b> ${esc(v.unit || '')}</td><td>${esc(v.desc || '')}</td></tr>`).join('');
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
      const tag = needRun() ? 'ต้องรันก่อน' : '';
      if (rec.on) item('⏹', 'หยุดอัดและบันทึก WAV', 'R', () => stopRec(), '#f0584e');
      else item('⏺', running ? 'อัดเสียงเป็น WAV' : 'รันและอัดเสียงเป็น WAV', 'R', startRec, '#f0584e');
      item('🖼', 'ภาพกราฟโหนด PNG', '', () => exportPng(), '#7f9cff');
      if (state.sel.size) item('🖼', `เฉพาะ ${state.sel.size} โหนดที่เลือก PNG`, '', () => exportPng([...state.sel]), '#7f9cff');
      if ([...state.nodes.values()].some((n) => n.view)) item('📈', 'ภาพจอวิเคราะห์ PNG', tag, () => withMeasure('ภาพจอวิเคราะห์', exportScopes), '#8ea3bb');
      item('📄', 'รายงานการทดลอง (PDF)', tag || 'P', () => withMeasure('รายงานการทดลอง', openReport), '#a6d34a');
      item('💾', 'ไฟล์การทดลอง .snode', 'Ctrl+S', () => exportFile(), '#9a9aa6');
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
    else if (a === 'vars') showVars(varWin.hidden);
    else if (a === 'right') setPanels(panels.left, !panels.right);
    else if (a === 'export') openExport(b);
    else if (a === 'full') toggleFull();
    else if (a === 'flow') setFlow(!state.flow);
    else if (a === 'log') { if (!panels.right) { setPanels(panels.left, true); setRightTab('log'); } else setRightTab(rightTab === 'log' ? 'info' : 'log'); }
    else if (a === 'zoom') openZoom(b);
    else if (a === 'ui') showUiWin(uiWin.hidden);
    else if (a === 'hist') openHist(b);
    else if (a === 'undo') undo();
    else if (a === 'redo') redo();
    else if (a === 'save') exportFile();
    else if (a === 'open') openPicker();
    else if (a === 'proj') openProject(b);
  });

  /* ---------- โปรเจกต์: ทุกแท็บ + ไฟล์เสียงที่ใช้ ในไฟล์ .snproj ไฟล์เดียว ---------- */
  async function saveProject(as) {
    if (!SH) { toast('บันทึกโปรเจกต์ได้เมื่อเปิดผ่าน index.html (มีแถบแท็บ)'); return; }
    let r; try { r = await SH.saveProject(as); } catch (e) { toast('บันทึกโปรเจกต์ไม่สำเร็จ: ' + (e && e.message || e)); return; }
    if (!r) return;
    const msg = `โปรเจกต์: ${window.SN_FILE.howText(r)} (${r.files} ไฟล์${r.audio ? ` · ไฟล์เสียง ${r.audio} ไฟล์` : ''})`;
    toast(msg); log(msg, 'sys');
  }
  async function saveUi(as) {
    try { const r = await SH.exportUi(as); if (r) { toast(window.SN_FILE.howText(r)); log(window.SN_FILE.howText(r), 'sys'); } } catch (e) { toast('บันทึกไฟล์ UI ไม่สำเร็จ: ' + (e && e.message || e)); }
  }  function openProject(btn) {
    openPop(btn, (p) => {
      p.appendChild(el('div', 'ptitle', SH ? 'โปรเจกต์ “' + esc(SH.project) + '” · ' + SH.tabs().length + ' แท็บ' : 'โปรเจกต์'));
      const list = el('div', 'plist');
      const item = (icon, text, hint, fn, color) => {
        const bt = el('button'); if (color) bt.style.setProperty('--c', color);
        bt.append(el('span', 'xi', icon), document.createTextNode(text)); if (hint) bt.appendChild(el('kbd', '', hint));
        bt.addEventListener('click', () => { closePop(); fn(); }); list.appendChild(bt);
      };
      item('🗂', 'บันทึกโปรเจกต์ (ทุกแท็บ + ไฟล์เสียง)', 'Ctrl+Shift+S', () => saveProject(), '#3ddc84');
      item('🗂', 'บันทึกโปรเจกต์เป็นไฟล์ใหม่…', '', () => saveProject(true), '#3ddc84');
      item('📂', 'เปิดไฟล์ .snproj / .snode / .snui', 'Ctrl+O', openPicker, '#7f9cff');
      item('💾', 'บันทึกเฉพาะไฟล์นี้ .snode', 'Ctrl+S', () => exportFile(), '#9a9aa6');
      item('💾', 'บันทึกไฟล์นี้เป็นไฟล์ใหม่…', '', () => exportFile(true), '#9a9aa6');
      if (SH && SH.uiDoc && SH.uiDoc()) item('▣', 'บันทึกเฉพาะไฟล์ UI .snui', '', () => saveUi(), '#3d73e8');
      if (SH && SH.testApp) item('🧪', 'ทดสอบแบบแอป (เปิดแท็บใหม่ เห็นเฉพาะจอ UI)', '', () => { flushSave(); SH.testApp(); }, '#f0c27a');
      if (SH && SH.exportApp) item('📦', 'ส่งออกเป็นแอป (.html — เห็นเฉพาะจอ UI)', '', () => SH.exportApp(), '#e0a24e');
      p.appendChild(list);
    });
  }

  /* ================= แผงซ้าย: การทดลอง + โหนด ================= */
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

    $('#addVar').addEventListener('click', () => focusVar(newVar()));
  }
  // สร้างตัวแปรใหม่ทันทีด้วยชื่อที่ยังไม่ซ้ำ → คืนชื่อ (ใช้ทั้งปุ่ม + ในหน้าต่าง และ “＋ สร้างตัวแปรใหม่” ในโหนด)
  function newVar() {
    let i = state.vars.length + 1; while (state.vars.some((v) => v.name === 'ตัวแปร' + i)) i++;
    const name = 'ตัวแปร' + i;
    state.vars.push({ ...normVar({ name, value: 1, min: 0, max: 10 }), _open: true });
    renderVars(); graphChanged(); save('เพิ่มตัวแปร');
    return name;
  }
  // เปิดหน้าต่างตัวแปร เลื่อนไปที่ตัวแปรนี้ พร้อมพิมพ์เปลี่ยนชื่อ
  function focusVar(name) {
    showVars(true);
    const k = state.vars.findIndex((v) => v.name === name), r = document.querySelectorAll('#vars .var')[k]; if (!r) return;
    r.scrollIntoView({ block: 'nearest' }); const i = r.querySelector('.vn'); i.focus(); i.select();
  }

  /* ---------- ตัวแปรระดับกราฟ ----------
   * ใช้ร่วมกันทั้งกราฟ ปรับมือได้ที่หน้าต่างตัวแปร บันทึกลงไฟล์
   * โหมดตั้งค่า ⚙: ชนิด (ตัวเลข / จำนวนเต็ม / จริง-เท็จ), ช่วง, ขั้น, หน่วย, คำอธิบาย
   */
  const VAR_TYPES = ['num', 'int', 'bool', 'str', 'list_num', 'list_int', 'list_str', 'list_file'].map((t) => [t, TYPES[t].name]);
  // ตัวแปรรายการรุ่นก่อน (type: 'list') → เดาประเภทจากค่า: ตัวเลขล้วน / ชื่อไฟล์เสียง / ข้อความ
  const AUDIO_RE = /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i;
  function guessList(a) {
    a = Array.isArray(a) ? a.map(listItem) : [];
    if (a.length && a.every((x) => typeof x === 'string' && AUDIO_RE.test(x))) return 'list_file';
    if (a.some((x) => typeof x === 'string')) return 'list_str';
    return a.length && a.every((x) => Number.isInteger(x)) ? 'list_int' : 'list_num';
  }
  function normVar(v) {
    let type = v.type || 'num';
    if (type === 'list') type = guessList(v.value);
    if (!TYPES[type] || type === 'any' || type === 'list' || type === 'file') type = type === 'file' ? 'str' : 'num';
    const value = isListT(type) ? toType(Array.isArray(v.value) ? v.value.map(listItem) : [], type) : type === 'str' ? String(v.value == null ? '' : v.value) : +v.value || 0;
    return { name: v.name, value, min: v.min ?? 0, max: v.max ?? 10, type, step: v.step ?? 0, unit: v.unit || '', desc: v.desc || '' };
  }
  const VAR_NODES = ['getvar', 'setvar', 'addvar', 'ev_var'];
  // ประเภทตัวแปรเปลี่ยน → วาดโหนดที่ใช้ตัวแปรนี้ใหม่ (สีพอร์ต) และตรวจเส้นที่ประเภทไม่ตรงแล้ว
  function retypeVarNodes(name) {
    for (const n of state.nodes.values()) {
      const uses = (VAR_NODES.includes(n.type) && (n.params.name === name || (n.type === 'ev_var' && !n.params.name)))
        || (DEFS[n.type].params.some((d) => d.kind === 'listsel') && n.params.list === name);
      if (uses) rebuildNode(n);
    }
    for (const n of state.nodes.values()) if (DEFS[n.type].vtypes && typeof DEFS[n.type].vtypes === 'function') rebuildNode(n);   // ประเภทที่ส่งต่อกันเป็นทอด ๆ
    graphChanged(); drawWires();
  }
  // แยกด้วยจุลภาค (ชื่อไฟล์มีช่องว่างได้) · ตัวเลข → ตัวเลข, อื่น ๆ → ข้อความ
  const parseList = (s) => String(s).split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map(listItem);
  const showItem = (a) => (typeof a === 'number' ? String(+a.toFixed(4)) : a);
  const varUI = new Map();
  function renderVars() {
    const box = $('#vars'); box.innerHTML = ''; varUI.clear();
    $('#varCount').textContent = state.vars.length ? state.vars.length + ' ตัว' : '';
    if (!state.vars.length) box.appendChild(el('div', 'vempty', 'ยังไม่มีตัวแปร — กด + เพื่อสร้าง แล้วใช้โหนด “รับตัวแปรโหนดกราฟ” อ่านค่า หรือ “ตั้งค่าตัวแปรโหนดกราฟ” เขียนค่า'));
    state.vars.forEach((v, idx) => {
      const r = el('div', 'var' + (v._open ? ' open' : ''));
      r.innerHTML = `
        <div class="vr1"><span class="vix" title="ลำดับตัวแปร">${idx + 1}</span><input class="vn" spellcheck="false" title="ชื่อตัวแปร">
          <button class="vgear" title="โหมดตั้งค่าตัวแปร">⚙</button><button class="vx" title="ลบตัวแปร">×</button></div>
        <div class="vrow"><select class="dd vt" title="ประเภทข้อมูลของตัวแปร">${VAR_TYPES.filter(([k]) => !BOARD || BN.VARS.includes(k) || k === v.type).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><span class="vval"></span><span class="vu"></span></div>
        <div class="vr2"></div>
        <div class="vitems"></div>
        <div class="vset">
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
      } else if (v.type === 'str') {
        const tx = el('input', 'txt vv vlist'); tx.type = 'text'; tx.spellcheck = false; tx.placeholder = 'ข้อความ';
        upd = () => { if (document.activeElement !== tx) tx.value = v.value; };
        tx.addEventListener('change', () => { userSetVar(v, tx.value); tx.blur(); save('แก้ค่าตัวแปร'); });
        vval.appendChild(tx);
      } else if (isListT(v.type)) {
        // รายการ: จำนวนค่า [+] แล้วแต่ละค่ามีแถวของตัวเอง (ลบได้) — พิมพ์คั่นจุลภาคในช่องใดก็ได้เพื่อแยกเป็นหลายค่า
        const items = q('.vitems'), et = elemOf(v.type), num = et !== 'str' && et !== 'file';
        const blank = () => (num ? 0 : '');
        const cntIn = el('input', 'num vcount'); cntIn.type = 'number'; cntIn.min = 0; cntIn.max = 200; cntIn.step = 1; cntIn.title = 'จำนวนค่าในรายการ';
        const plus = el('button', 'vplus', '+'); plus.title = 'เพิ่มค่าต่อท้ายรายการ';
        const fold = el('button', 'vfold'); fold.title = 'ย่อ/ขยายค่าในรายการ';
        const commit = (arr, label) => { userSetVar(v, toType(arr, v.type)); upd(); save(label); };
        const MANY = 8, isFold = () => (v._fold == null ? v.value.length > MANY : v._fold);
        upd = () => {
          if (document.activeElement !== cntIn) cntIn.value = v.value.length;
          const folded = isFold();
          fold.hidden = v.value.length <= 3; fold.textContent = folded ? '▸ แสดงค่า' : '▾ ย่อ';
          const act = document.activeElement, typing = act && act.parentElement && act.parentElement.parentElement === items;
          if (typing && items.children.length === (folded ? 0 : v.value.length)) {   // กำลังพิมพ์อยู่ → อัปเดตเฉพาะช่องอื่น
            [...items.querySelectorAll('input')].forEach((inp, i) => { if (inp !== act) inp.value = showItem(v.value[i]); });
            return;
          }
          items.innerHTML = '';
          if (folded) return;
          v.value.forEach((a, i) => {
            const row = el('div', 'vitem', `<button class="vdel" title="ลบค่า ID ${i}"><svg viewBox="0 0 16 16"><path d="M3 4.5 H13 M6.5 4.5 V3 H9.5 V4.5 M4.5 4.5 L5.2 13 H10.8 L11.5 4.5 M7 7 V11 M9 7 V11"/></svg></button><span class="vid" title="ID">${i}</span>`);
            const inp = el('input', (num ? 'num' : 'txt') + ' vv'); inp.type = 'text'; inp.spellcheck = false;
            inp.value = showItem(a); inp.title = 'ID ' + i + ' — พิมพ์คั่นด้วยจุลภาคเพื่อแทรกหลายค่า';
            inp.addEventListener('change', () => {
              const parts = parseList(inp.value), arr = v.value.slice();
              arr.splice(i, 1, ...(parts.length ? parts : [blank()]));
              inp.blur(); commit(arr, 'แก้ค่าในรายการ');
            });
            row.querySelector('.vdel').addEventListener('click', () => { const arr = v.value.slice(); arr.splice(i, 1); commit(arr, 'ลบค่าออกจากรายการ'); });
            stopKeys(inp); row.appendChild(inp); items.appendChild(row);
          });
        };
        cntIn.addEventListener('change', () => {
          const k = clamp(Math.round(+cntIn.value || 0), 0, 200), arr = v.value.slice(0, k);
          while (arr.length < k) arr.push(blank());
          cntIn.blur(); commit(arr, 'เปลี่ยนจำนวนค่าในรายการ');
        });
        plus.addEventListener('click', () => { v._fold = false; commit([...v.value, blank()], 'เพิ่มค่าในรายการ'); const ins = items.querySelectorAll('input'); if (ins.length) ins[ins.length - 1].focus(); });
        fold.addEventListener('click', () => { v._fold = !isFold(); upd(); });
        const cb = el('span', 'vcountbox'); cb.append(cntIn, el('span', 'vunit', 'อัน'), plus);
        vval.append(cb, fold);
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
      q('.vt').addEventListener('change', (e) => {
        const wasList = isListT(v.type);
        v.type = e.target.value; if (v.type === 'bool') { v.min = 0; v.max = 1; }
        v.value = isListT(v.type) && !wasList ? [] : coerceVar(v, v.value);
        renderVars(); retypeVarNodes(v.name); save('เปลี่ยนประเภทตัวแปร');
      });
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
  /* ---------- หน้าต่างจัดการตัวแปร (ลอยเหนือกราฟ ปรับค่าได้ขณะฟังเสียง) · สัญญาณของโปรเจกต์อยู่ในเมนู ☰ (js/hub.js) ---------- */
  const varWin = $('#varwin');
  function showVars(on) {
    varWin.hidden = !on;
    $('[data-a="vars"]').classList.toggle('on', !!on);
    try { localStorage.setItem('soundnode.varwin', on ? '1' : '0'); } catch (e) {}
  }
  $('#varX').addEventListener('click', () => showVars(false));
  ['pointerdown', 'wheel', 'contextmenu', 'dblclick'].forEach((ev) => varWin.addEventListener(ev, (e) => e.stopPropagation()));
  varWin.querySelector('.vwh').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = varWin.getBoundingClientRect(), pr = canvas.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = (ev) => { varWin.style.left = clamp(ev.clientX - pr.left - dx, 0, pr.width - 80) + 'px'; varWin.style.top = clamp(ev.clientY - pr.top - dy, 0, pr.height - 30) + 'px'; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  // ค่าตัวแปรที่ถูกโหนด “ตั้งค่าตัวแปรโหนดกราฟ” เขียน → อัปเดตหน้าต่างตัวแปรตามจริง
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
    // ลากไฟล์ SoundNode (.snode / .snproj / .snui / .json) มาวาง = เปิดไฟล์
    const snf = [...(e.dataTransfer.files || [])].find((f) => /\.(snode|snproj|snui|snpack|json)$/i.test(f.name));
    if (snf) {                                          // ขอตัวชี้ไฟล์ก่อน (ต้องเรียกทันทีในอีเวนต์ drop) → บันทึกทับไฟล์ที่ลากมาได้
      const it = [...(e.dataTransfer.items || [])].find((i) => i.kind === 'file' && i.getAsFileSystemHandle);
      const h = it && e.dataTransfer.files.length === 1 ? it.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null);
      h.then((x) => openSnFile(snf, x)); return;
    }
    // ลากไฟล์เสียงจากเครื่องมาวาง → สร้างโหนด “ไฟล์เสียง” (วางบนโหนดไฟล์เสียงเดิม = เปลี่ยนไฟล์)
    const files = [...(e.dataTransfer.files || [])].filter((f) => /^audio\//.test(f.type) || /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name));
    if (files.length && BOARD) { toast(misfit()); return; }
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
    if (BOARD) { renderBoardPanel(); return; }
    if (MACRO) { renderPortPanel(); return; }             // แท็บตัวจัดการจุดเชื่อม: แผงขวา = ตั้งค่าข้อต่อ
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
    const P = PRESETS.find((p) => p.id === id); if (!P || BOARD || MACRO) return;
    flushPendingSave();
    if (SH && !SH.player) window.SN_FILE.handles.del('doc:' + DOC_ID);   // เนื้อหาใหม่ทั้งหมด → ไม่บันทึกทับไฟล์เดิมของผู้ใช้
    state.preset = id;
    // การทดลองที่มีจอ UI ของตัวเอง → ใส่ไฟล์ “การจัดการ กลุ่มควบคุม UI” ก่อน แล้วเปิดจอ UI ลอยให้เห็นทันที
    const withUi = !!(P.ui && SH && SH.presetUi && SH.presetUi(P.ui, P.title));
    loadGraph(P, { label: 'โหลดการทดลอง “' + P.title + '”' });
    if (P.board && SH && SH.presetBoard) SH.presetBoard(P.board, P.id);      // ไฟล์ควบคุมบอร์ดที่คู่กัน → อีกแท็บ
    if (withUi) setTimeout(() => showUiWin(true), 0);
    renderInfo(); markPreset();
    requestAnimationFrame(() => { fitView(); });
    flushSave(); markClean(); nameDocFromPreset();
    log('โหลดการทดลอง “' + P.title + '”', 'sys');
    wakeAudio();
  }

  /* ================= แถบบน ================= */
  const btnPower = $('#power');
  function updatePower() {
    btnPower.classList.toggle('on', running);
    btnPower.querySelector('.lbl').textContent = running ? '■ หยุด' : '▶ รัน';
    btnPower.title = running ? 'หยุดกราฟทั้งหมด: เสียง อีเวนต์ ตัวจับเวลา (Space)' : 'รันกราฟ: เริ่มจากอีเวนต์ “เริ่มทำงาน” (Space) · ขณะหยุดแก้กราฟได้โดยไม่มีอะไรทำงาน';
    btnPower.setAttribute('aria-pressed', String(running));
    canvas.classList.toggle('stopped', !running);
    $('#sr').textContent = `${(ctx.sampleRate / 1000).toFixed(1)} kHz · ${running ? 'ทำงาน' : 'หยุด'}`;
    if (closed) return;
    if (SH) SH.report(DOC_ID, running);
    renderTabs();
  }
  ctx.onstatechange = () => { if (!running && ctx.state === 'running') ctx.suspend(); };   // เบราว์เซอร์เปิดเสียงให้เอง → คงสถานะหยุด
  btnPower.addEventListener('click', () => { userRun(!running); btnPower.blur(); });
  // รันอยู่แต่เบราว์เซอร์ยังไม่ให้ออกเสียง (เช่น ถูกสั่งรันจากแท็บอื่น) → แตะครั้งถัดไปเปิดเสียง
  window.addEventListener('pointerdown', (e) => {
    if (!btnPower.contains(e.target)) wakeAudio();
  }, { capture: true });

  $('#master').addEventListener('input', (e) => master.gain.setTargetAtTime(+e.target.value, ctx.currentTime, 0.02));
  $('#btnSync').addEventListener('click', () => { resync(); toast('⟲ จัดให้ตัวกำเนิดคลื่นทุกตัวเริ่มพร้อมกันแล้ว'); });
  $('#btnClear').addEventListener('click', () => { clearAll(); state.vars = []; renderVars(); state.preset = null; renderInfo(); markPreset(); save('ล้างกราฟ'); });
  $('#fileIn').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    openSnFile(f);
    e.target.value = '';
  });
  function openSnFile(f, handle) {
    if (SH && SH.openFile) { SH.openFile(f, handle).catch((err) => toast(window.SN_FILE.errText(err))); return; }
    window.SN_FILE.decode(f).then(({ data: d, kind }) => {
      const name = window.SN_FILE.baseOf(f.name);
      if (kind === 'project') {                              // ไฟล์โปรเจกต์ = เปิดทุกแท็บในโปรเจกต์
        if (!SH) { toast('เปิดโปรเจกต์ได้เมื่อเปิดผ่าน index.html (มีแถบแท็บ)'); return; }
        SH.importProject(d);
        return;
      }
      if (kind === 'ui') {                                   // ไฟล์ UI → แท็บ “การจัดการ กลุ่มควบคุม UI”
        if (!SH || !SH.importUi) { toast('เปิดไฟล์ UI ได้เมื่อเปิดผ่าน index.html (มีแถบแท็บ)'); return; }
        SH.importUi(d);
        return;
      }
      if (!d || !Array.isArray(d.nodes)) throw new Error('bad');
      if (SH) { SH.newDoc(name, d); return; }                // เปิดไฟล์ = แท็บใหม่ (ทำงานในกรอบของตัวเอง)
      newDoc(name, d);
      flushSave(); markClean();
      toast('เปิดไฟล์ ' + f.name + ' ในแท็บใหม่แล้ว'); log('เปิดไฟล์ ' + f.name, 'sys');
    }).catch((err) => toast(window.SN_FILE.errText(err)));
  }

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
    if (!running) { idleFrame(); perfFrame(lastFrame); requestAnimationFrame(frame); return; }
    evaluate(ctx.currentTime, tick);
    for (const n of state.nodes.values()) {
      if (!n.view) continue;
      const t0 = PERF ? nowMs() : 0;
      try { DEFS[n.type].draw(n, n.view.g, n.view.W, n.view.H, ctx, tick); } catch (e) { console.error(e); }
      if (PERF) perfAdd(n, nowMs() - t0);
    }
    updateFlow(tick);
    drawMonitor(tick);
    perfFrame(lastFrame);
    requestAnimationFrame(frame);
  }
  // หยุดอยู่: ไม่คำนวณและไม่มีอีเวนต์ · วาดใหม่เฉพาะช่วงสั้น ๆ หลังแก้กราฟ (กราฟตอบสนองของฟิลเตอร์ ช่องที่ต่อสาย ป้ายค่าบนเส้น)
  function idleFrame() {
    if (settle <= 0) return;
    settle--; updateFlow(tick);
    if (tick % 6 === 0) {
      if (orderDirty) computeOrder();
      for (const n of order) {
        const def = DEFS[n.type];
        try {
          applyInputs(n);
          if (n.uiDirty) { for (const k of n.driven) n.ctl[k] && n.ctl[k](n.pe[k]); n.uiDirty = false; }
          if (n.readout && def.readout) n.readout.innerHTML = def.readout(n);
          if (n.view) def.draw(n, n.view.g, n.view.W, n.view.H, ctx, tick);
        } catch (e) { console.error(e); }
      }
      syncVarsUI(); renderLocals();
    }
    drawMonitor(tick);
  }
  // แท็บที่ซ่อนอยู่ (เบราว์เซอร์ไม่วาดภาพให้) ยังต้องคำนวณ อีเวนต์ และตัวจับเวลาต่อ → ทำงานโดยไม่วาด
  setInterval(() => {
    if (closed || !running || nowMs() - lastFrame < 150) return;
    tick++; const t0 = nowMs();
    try { evaluate(ctx.currentTime, tick); } catch (e) { console.error(e); }
    perfFrame(t0);
  }, 50);

  window.addEventListener('resize', () => drawWires());

  /* =====================================================================
   *  จุดเชื่อมผสม (Composite) — สร้างจากโหนดที่เลือก · แก้ในแท็บ “ตัวจัดการจุดเชื่อม” · อัปเดตทุกโหนดที่ใช้นิยามเดียวกัน
   * ===================================================================== */
  let macroMeta = null;                                   // นิยามที่แท็บนี้กำลังแก้ (เฉพาะแท็บตัวจัดการจุดเชื่อม)
  // สร้างโหนดใหม่ตามนิยามล่าสุด (เสียง ช่อง จุดเชื่อม) โดยคงเส้นเดิม — จับคู่พอร์ตด้วย id (เปลี่ยนชื่อ/ลำดับได้ เส้นไม่สลับกัน)
  function remakeNode(n, maps, oldTitle) {
    const def = DEFS[n.type]; if (!def) return;
    const mine = state.conns.filter((c) => c.from === n.id || c.to === n.id);
    const audioOf = (c, on) => { const A = state.nodes.get(c.from), B = state.nodes.get(c.to); try { const o = A.audio.outputs[portNum(c.fp)], i = B.audio.inputs[portNum(c.tp)]; if (on) o.connect(i); else o.disconnect(i); return true; } catch (e) { return false; } };
    mine.filter((c) => c.kind === 'a').forEach((c) => audioOf(c, false));
    try { n.audio.dispose && n.audio.dispose(); } catch (e) {}
    n.taps.forEach((t) => t.disconnect());
    const keys = new Set(def.params.map((d) => d.key));
    def.params.forEach((d) => { if (!(d.key in n.params)) { n.params[d.key] = cloneVal(d.def); n.pe[d.key] = cloneVal(d.def); } });
    Object.keys(n.params).forEach((k) => { if (!keys.has(k)) { delete n.params[k]; delete n.pe[k]; n.driven.delete(k); } });
    n.vout = (def.vouts || []).map(() => 0);
    n.audio = def.create ? def.create(ctx, n.pe, env) : { inputs: [], outputs: [] };
    n.taps = n.audio.outputs.map((o) => { const an = ctx.createAnalyser(); an.fftSize = 256; o.connect(an); return an; });
    const remap = (p, side) => {
      const mp = maps && maps[side] && maps[side][p[0]]; if (!mp) return p;
      const id = mp[0][portNum(p)], j = id == null ? -1 : mp[1].indexOf(id);
      return j < 0 ? null : p[0] + j;
    };
    const drop = [];
    mine.forEach((c) => {
      if (c.from === n.id && /^[vxa]\d/.test(c.fp)) { const np = remap(c.fp, 'out'); if (np == null) drop.push(c); else c.fp = np; }
      if (c.to === n.id && /^a\d/.test(c.tp)) { const np = remap(c.tp, 'in'); if (np == null) drop.push(c); else c.tp = np; }
    });
    drop.forEach((c) => { const i = state.conns.indexOf(c); if (i >= 0) state.conns.splice(i, 1); });
    state.conns.filter((c) => c.kind === 'a' && (c.from === n.id || c.to === n.id)).forEach((c) => { if (!audioOf(c, true)) { const i = state.conns.indexOf(c); if (i >= 0) state.conns.splice(i, 1); } });
    if (oldTitle != null && n.title === oldTitle) n.title = def.title;
    rebuildNode(n);
  }
  const mcMaps = (a, b) => (a && b ? { out: { v: [a.outs, b.outs], x: [a.xouts, b.xouts], a: [a.aouts, b.aouts] }, in: { a: [a.ains, b.ains] } } : null);
  // นิยามในโปรเจกต์เปลี่ยน (จากแท็บอื่น / เปิดไฟล์) → ลงทะเบียนใหม่ แล้วสร้างโหนดผสมที่ได้รับผลกระทบใหม่
  function onMacros() {
    if (closed) return;
    const before = new Map();
    for (const n of state.nodes.values()) if (isMcType(n.type) && !before.has(n.type)) { const m = MC.meta(n.type.slice(3)); before.set(n.type, { sig: MC.sig(m), title: m ? m.name : null }); }
    const changed = MC.register(macroList());
    let k = 0;
    for (const n of [...state.nodes.values()]) {
      if (!isMcType(n.type) || !changed.includes(n.type.slice(3))) continue;
      const b = before.get(n.type) || {};
      remakeNode(n, mcMaps(b.sig, MC.sig(MC.meta(n.type.slice(3)))), b.title); k++;
    }
    if (changed.length && leftLib) leftLib.refresh();
    if (k) { graphChanged(); drawWires(); save('อัปเดตจุดเชื่อมผสม'); }
    if (MACRO) {                                          // ชื่อ/คำอธิบายถูกเปลี่ยนจากที่อื่น (เช่น เปลี่ยนชื่อแท็บ)
      const m = macroGet(MACRO);
      if (!m) { log('จุดเชื่อมผสมนี้ถูกลบออกจากโปรเจกต์แล้ว', 'warn'); return; }
      if (macroMeta && (m.name !== macroMeta.name || m.cat !== macroMeta.cat || m.desc !== macroMeta.desc)) { Object.assign(macroMeta, { name: m.name, cat: m.cat, desc: m.desc }); MC.editorDefs(macroMeta); renderInfo(); }
    }
  }
  window.SN_onMacros = onMacros;
  function saveMacroGraph(data) {
    if (!macroMeta) return;
    macroMeta.graph = { vars: data.vars || [], nodes: data.nodes || [], conns: data.conns || [] };
    macroPut(JSON.parse(JSON.stringify(macroMeta)), true);
  }
  const nextMacroName = () => { const L = macroList(); let i = L.length + 1; while (L.some((m) => m.name === 'จุดเชื่อมผสม ' + i)) i++; return 'จุดเชื่อมผสม ' + i; };
  function openMacro(uid) {
    if (SH && SH.openMacro) { flushPendingSave(); SH.openMacro(uid); return; }
    toast('เปิดตัวจัดการจุดเชื่อมได้เมื่อเปิดผ่านแอปหลัก (มีแถบแท็บ)');
  }
  function newMacro() {
    const name = (prompt('ชื่อจุดเชื่อมผสมใหม่', nextMacroName()) || '').trim(); if (!name) return;
    const m = MC.blank(name);
    macroPut(m, true); MC.register(macroList()); if (leftLib) leftLib.refresh();
    log(`สร้างจุดเชื่อมผสม “${name}” แล้ว`, 'sys');
    openMacro(m.uid);
  }
  /* รวมโหนดที่เลือกเป็นจุดเชื่อมผสม: เส้นที่ข้ามขอบกลุ่มกลายเป็นข้อต่อ (จุดเข้า ▶ · จุดออก ▶ · ข้อต่อ ◆ · เสียง ●) */
  function collapseSel() {
    const ids = new Set([...state.sel].filter((id) => state.nodes.has(id))); if (!ids.size) return;
    const nodes = [...ids].map((id) => state.nodes.get(id));
    const bad = nodes.find((n) => DEFS[n.type].cat === 'event' || n.type === 'mc_in' || n.type === 'mc_out' || DEFS[n.type].cat === 'note' && false);
    const pin = nodes.find((n) => DEFS[n.type].board); if (pin) { toast(`รวม “${pin.title}” ไม่ได้ — โหนดขาบอร์ดต้องอยู่ในกราฟหลักของไฟล์ควบคุมบอร์ด`); return; }
    if (bad) { toast(`รวม “${bad.title}” ไม่ได้ — โหนดอีเวนต์ต้องอยู่ในกราฟหลัก (ต่อเส้นขาวเข้าโหนดผสมแทน)`); return; }
    const inside = (id) => ids.has(id), SELF = '\u0000';
    const cin = state.conns.filter((c) => !inside(c.from) && inside(c.to));
    const cout = state.conns.filter((c) => inside(c.from) && !inside(c.to));
    const group = (list, key) => { const g = new Map(); list.forEach((c) => { const k = key(c); if (!g.has(k)) g.set(k, []); g.get(k).push(c); }); return [...g.values()]; };
    const xinT = group(cin.filter((c) => c.kind === 'x'), (c) => c.to + '|' + c.tp);
    if (xinT.length > 1) { toast('มีเส้นดำเนินการ ▶ เข้ากลุ่มนี้หลายจุด — เลือกให้มีจุดเริ่มเดียว แล้วลองใหม่'); return; }
    const name = (prompt('ชื่อจุดเชื่อมผสมใหม่ (รวม ' + ids.size + ' โหนด)', nextMacroName()) || '').trim(); if (!name) return;
    const rid = MC.rid, m = MC.norm({ name, xin: false });
    const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
    const inner = { vars: [], nodes: [], conns: [] }, outer = [];
    nodes.forEach((n) => inner.nodes.push({ id: n.id, type: n.type, x: n.x - x0 + 300, y: n.y - y0 + 60, ...(n.title !== DEFS[n.type].title ? { title: n.title } : {}), params: cloneVal(n.params) }));
    state.conns.filter((c) => inside(c.from) && inside(c.to)).forEach((c) => inner.conns.push([c.from, c.fp, c.to, c.tp]));
    if (xinT.length) { m.xin = true; inner.conns.push(['min', 'x0', xinT[0][0].to, xinT[0][0].tp]); xinT[0].forEach((c) => outer.push([c.from, c.fp, SELF, 'xi'])); }
    const xo = group(cout.filter((c) => c.kind === 'x'), (c) => c.from + '|' + c.fp);
    xo.forEach((g, k) => { const id = rid(), S = state.nodes.get(g[0].from); m.xouts.push({ id, name: xoutsOf(S)[portNum(g[0].fp)] || '' }); inner.conns.push([g[0].from, g[0].fp, 'mout' + k, 'xi']); g.forEach((c) => outer.push([SELF, 'x' + k, c.to, c.tp])); });
    group(cin.filter((c) => c.kind === 'v'), (c) => c.from + '|' + c.fp).forEach((g, i) => {
      const id = rid(), S = state.nodes.get(g[0].from), B = state.nodes.get(g[0].to), pd = paramDef(B, g[0].tp.slice(2));
      m.ins.push({ id, name: (pd && pd.label) || voutsOf(S)[portNum(g[0].fp)] || 'ค่า', type: window.SN_sigType(outType(S, portNum(g[0].fp))) });
      g.forEach((c) => { inner.conns.push(['min', 'v' + i, c.to, c.tp]); outer.push([c.from, c.fp, SELF, 'p:i_' + id]); });
    });
    const vo = group(cout.filter((c) => c.kind === 'v'), (c) => c.from + '|' + c.fp);
    vo.forEach((g) => { const id = rid(), S = state.nodes.get(g[0].from); m.outs.push({ id, name: voutsOf(S)[portNum(g[0].fp)] || 'ค่า', type: window.SN_sigType(outType(S, portNum(g[0].fp))) }); });
    group(cin.filter((c) => c.kind === 'a'), (c) => c.from + '|' + c.fp).forEach((g, i) => {
      m.ains.push({ id: rid(), name: 'เสียงเข้า' + (i ? ' ' + (i + 1) : '') });
      g.forEach((c) => { inner.conns.push(['min', 'a' + i, c.to, c.tp]); outer.push([c.from, c.fp, SELF, 'a' + i]); });
    });
    const ao = group(cout.filter((c) => c.kind === 'a'), (c) => c.from + '|' + c.fp);
    ao.forEach((g, j) => { m.aouts.push({ id: rid(), name: 'เสียงออก' + (j ? ' ' + (j + 1) : '') }); });
    const nOut = Math.max(xo.length, vo.length || ao.length ? 1 : 0), ox = x1 - x0 + 300 + 300;
    inner.nodes.push({ id: 'min', type: 'mc_in', x: 40, y: 60 + (y1 - y0) / 2, params: {} });
    for (let k = 0; k < nOut; k++) inner.nodes.push({ id: 'mout' + k, type: 'mc_out', x: ox, y: 60 + k * 170, params: m.xouts.length > 1 ? { which: m.xouts[k].id } : {} });
    vo.forEach((g, j) => { for (let k = 0; k < nOut; k++) inner.conns.push([g[0].from, g[0].fp, 'mout' + k, 'p:o_' + m.outs[j].id]); g.forEach((c) => outer.push([SELF, 'v' + j, c.to, c.tp])); });
    ao.forEach((g, j) => { inner.conns.push([g[0].from, g[0].fp, 'mout0', 'a' + j]); g.forEach((c) => outer.push([SELF, 'a' + j, c.to, c.tp])); });
    m.graph = inner;
    macroPut(m, true); MC.register(macroList()); if (leftLib) leftLib.refresh();
    // แทนกลุ่มเดิมด้วยโหนดผสมหนึ่งโหนด ตรงกลางกลุ่ม แล้วต่อเส้นภายนอกกลับ
    ids.forEach((id) => removeNode(id, true));
    const host = addNode(MC.typeOf(m.uid), (x0 + x1) / 2, (y0 + y1) / 2, {}, { batch: true });
    if (!host) { toast('สร้างโหนดผสมไม่สำเร็จ'); return; }
    outer.forEach(([a, ap, b, bp]) => connect(a === SELF ? host.id : a, ap, b === SELF ? host.id : b, bp, true, true));
    graphChanged(); selectOnly(host.id); drawWires(); updateSelInfo();
    save(`รวม ${ids.size} โหนดเป็นจุดเชื่อมผสม “${name}”`);
    toast(`สร้างจุดเชื่อมผสม “${name}” แล้ว — คลิกขวาที่โหนด → เปิดในตัวจัดการจุดเชื่อม เพื่อแก้ไขข้อต่อ`);
    log(`รวม ${ids.size} โหนดเป็นจุดเชื่อมผสม “${name}” (${m.ins.length} อินพุต · ${m.outs.length} เอาต์พุต · ▶ ${m.xin ? 'เข้า 1' : 'ไม่มีจุดเข้า'} / ออก ${m.xouts.length})`, 'sys');
  }

  /* ---------- แผง “ตัวจัดการจุดเชื่อม” (แผงขวาของแท็บจุดเชื่อมผสม) ---------- */
  function setMeta(fn, label, keepPanel) {
    const a = MC.sig(macroMeta), m = JSON.parse(JSON.stringify(macroMeta)); fn(m);
    macroMeta = MC.norm({ ...m, uid: macroMeta.uid, graph: macroMeta.graph });
    MC.editorDefs(macroMeta);
    const b = MC.sig(macroMeta);
    for (const n of [...state.nodes.values()]) {
      if (n.type === 'mc_in') remakeNode(n, { out: { v: [a.ins, b.ins], a: [a.ains, b.ains] } });
      else if (n.type === 'mc_out') remakeNode(n, { in: { a: [a.aouts, b.aouts] } });
    }
    ensureMacroIO();
    graphChanged(); drawWires(); save(label);
    if (keepPanel) paintPreview(); else renderInfo();
  }
  function ensureMacroIO() {
    if (!MACRO || !macroMeta) return;
    const has = (t) => [...state.nodes.values()].some((n) => n.type === t);
    if (!has('mc_in')) addNode('mc_in', 40, 80, {}, { batch: true, id: 'min' });
    if (!has('mc_out') && (macroMeta.xouts.length || macroMeta.outs.length || macroMeta.aouts.length)) {
      const xs = [...state.nodes.values()].map((n) => n.x);
      addNode('mc_out', Math.max(520, ...xs) + 60, 80, {}, { batch: true });
    }
  }
  let paintPreview = () => {};
  function renderPortPanel() {
    const m = macroMeta, box = $('#info'); if (!m || !box) return;
    const TOPTS = MC.TYPES.map(([t, nm]) => `<option value="${t}">${esc(nm)}</option>`).join('');
    const cats = [...new Set(macroList().map((x) => x.cat).filter(Boolean))];
    box.innerHTML = `<div class="mcp">
      <div class="mchead"><span class="mcic">${CATS.macro.icon}</span><div class="mchf">
        <input class="mcname" spellcheck="false" maxlength="60" title="ชื่อจุดเชื่อมผสม (ชื่อโหนดในคลัง)">
        <input class="mccat" spellcheck="false" maxlength="40" list="mccats" placeholder="${MC.UNCAT}" title="หมวดหมู่ย่อยในคลังโหนด › จุดเชื่อมผสม"><datalist id="mccats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
        <textarea class="mcdesc" rows="2" spellcheck="false" maxlength="400" placeholder="✎ คำอธิบาย (แสดงในคลังโหนดและการ์ด ?)"></textarea></div></div>
      <div class="mcprev"></div>
      <section class="mcs"><h4>เส้นดำเนินการ ▶</h4>
        <label class="mcchk"><input type="checkbox" class="mcxin"> มีจุดเข้า ▶ (เริ่มทำงานเมื่อเส้นขาวมาถึง)</label>
        <div class="mclist" data-k="xouts"></div><button class="mcadd" data-k="xouts">＋ เพิ่มจุดออก ▶</button></section>
      <section class="mcs"><h4>ข้อต่ออินพุต ◆ <span class="mccnt">${m.ins.length}</span></h4><div class="mclist" data-k="ins"></div><button class="mcadd" data-k="ins">＋ เพิ่มข้อต่ออินพุต</button></section>
      <section class="mcs"><h4>ข้อต่อเอาต์พุต ◆ <span class="mccnt">${m.outs.length}</span></h4><div class="mclist" data-k="outs"></div><button class="mcadd" data-k="outs">＋ เพิ่มข้อต่อเอาต์พุต</button></section>
      <section class="mcs"><h4>สัญญาณเสียง ●</h4><div class="mcsub">เสียงเข้า</div><div class="mclist" data-k="ains"></div><button class="mcadd" data-k="ains">＋ เพิ่มเสียงเข้า</button>
        <div class="mcsub">เสียงออก</div><div class="mclist" data-k="aouts"></div><button class="mcadd" data-k="aouts">＋ เพิ่มเสียงออก</button></section>
      <div class="mchelp">แก้กราฟข้างในบนพื้นที่ซ้าย: ค่าอินพุตออกมาจากโหนด <b>จุดเข้า</b> · ต่อค่าที่ต้องการส่งออกเข้าโหนด <b>จุดออก</b> · กด <b>▶ ทดลองยิงจุดเข้า</b> เพื่อทดสอบ (ใช้ค่าเริ่มต้น) — ทุกโหนดผสมชื่อนี้ในทุกไฟล์อัปเดตตามทันที</div>
      <button class="mcdel">ลบจุดเชื่อมผสมนี้ออกจากโปรเจกต์</button>
    </div>`;
    const q = (s) => box.querySelector(s);
    const nm = q('.mcname'), ct = q('.mccat'), ds = q('.mcdesc');
    nm.value = m.name; ct.value = m.cat; ds.value = m.desc;
    [nm, ct, ds].forEach((x) => { x.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && x !== ds) x.blur(); }); });
    nm.addEventListener('change', () => { const v = nm.value.trim(); if (!v) { nm.value = macroMeta.name; return; } setMeta((o) => { o.name = v; }, 'เปลี่ยนชื่อจุดเชื่อมผสม', true); $('#wm span').textContent = 'ตัวจัดการจุดเชื่อม · ' + v; });
    ct.addEventListener('change', () => setMeta((o) => { o.cat = ct.value.trim(); }, 'เปลี่ยนหมวดหมู่', true));
    ds.addEventListener('change', () => setMeta((o) => { o.desc = ds.value.trim(); }, 'แก้คำอธิบาย', true));
    const xin = q('.mcxin'); xin.checked = m.xin;
    xin.addEventListener('change', () => setMeta((o) => { o.xin = xin.checked; }, xin.checked ? 'เพิ่มจุดเข้า ▶' : 'ลบจุดเข้า ▶'));
    // “มาจาก / ไปที่”: ข้อต่อนี้ต่อกับโหนดไหนในกราฟข้างใน
    const wiredTo = (k, i, id) => {
      const MIN = [...state.nodes.values()].find((n) => n.type === 'mc_in');
      const list = k === 'ins' ? state.conns.filter((c) => MIN && c.from === MIN.id && c.fp === 'v' + i).map((c) => { const B = state.nodes.get(c.to), pd = B && paramDef(B, c.tp.slice(2)); return B ? `${B.title} · ${pd ? pd.label : c.tp}` : ''; })
        : k === 'outs' ? state.conns.filter((c) => c.tp === 'p:o_' + id && (state.nodes.get(c.to) || {}).type === 'mc_out').map((c) => { const A = state.nodes.get(c.from); return A ? `${A.title} · ${voutsOf(A)[portNum(c.fp)] || ''}` : ''; }) : [];
      return list.filter(Boolean);
    };
    ['xouts', 'ins', 'outs', 'ains', 'aouts'].forEach((k) => {
      const L = q(`.mclist[data-k="${k}"]`);
      m[k].forEach((p, i) => {
        const r = el('div', 'mcrow' + (k === 'ins' || k === 'outs' ? ' typed' : ''));
        r.innerHTML = `<span class="mcpi ${k}">${k === 'xouts' ? '▶' : k === 'ains' || k === 'aouts' ? '●' : '◆'}</span><input class="mcpn" spellcheck="false" maxlength="40">`
          + (k === 'ins' || k === 'outs' ? `<select class="dd mcpt">${TOPTS}</select>` : '')
          + (k === 'ins' ? `<button class="mcb up" title="เลื่อนขึ้น">▲</button><button class="mcb dn" title="เลื่อนลง">▼</button>` : '')
          + `<button class="mcb x" title="ลบข้อต่อนี้">×</button>`;
        const pn = r.querySelector('.mcpn'); pn.value = p.name; pn.placeholder = k === 'xouts' ? (m.xouts.length > 1 ? 'จุดออก ' + (i + 1) : '(ไม่มีชื่อ)') : 'ชื่อข้อต่อ';
        pn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') pn.blur(); });
        pn.addEventListener('change', () => setMeta((o) => { o[k][i].name = pn.value.trim(); }, 'เปลี่ยนชื่อข้อต่อ', true));
        const pt = r.querySelector('.mcpt');
        if (pt) { pt.value = p.type; pt.addEventListener('change', () => setMeta((o) => { o[k][i].type = pt.value; if (k === 'ins') delete o[k][i].def; }, 'เปลี่ยนประเภทข้อต่อ')); }
        const mv = (d) => setMeta((o) => { const a = o[k], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; }, 'เรียงข้อต่อใหม่');
        const up = r.querySelector('.up'), dn = r.querySelector('.dn');
        if (up) { up.disabled = i === 0; up.addEventListener('click', () => mv(-1)); }
        if (dn) { dn.disabled = i === m[k].length - 1; dn.addEventListener('click', () => mv(1)); }
        r.querySelector('.x').addEventListener('click', () => setMeta((o) => { o[k].splice(i, 1); }, 'ลบข้อต่อ'));
        L.appendChild(r);
        if (k === 'ins' || k === 'outs') {               // รายละเอียด: มาจาก · ค่าเริ่มต้น · คำแนะนำกรอบพารามิเตอร์
          const dt = el('div', 'mcdet'), w = wiredTo(k, i, p.id);
          dt.innerHTML = `<div><span>${k === 'ins' ? 'ไปที่' : 'มาจาก'}</span><em>${w.length ? w.map(esc).join('<br>') : '— ยังไม่ได้ต่อในกราฟข้างใน —'}</em></div>`
            + (k === 'ins' && !MC.kindOfT(p.type).match(/wire/) ? `<div><span>ค่าเริ่มต้น</span><input class="mcdef" spellcheck="false"></div><div><span>คำแนะนำกรอบพารามิเตอร์</span><input class="mchint" spellcheck="false" maxlength="80" placeholder="แสดงเมื่อชี้ที่ช่อง"></div>` : '');
          const df = dt.querySelector('.mcdef'), hn = dt.querySelector('.mchint');
          if (df) {
            df.value = p.def == null ? '' : typeof p.def === 'boolean' ? (p.def ? 'จริง' : 'เท็จ') : p.def;
            df.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') df.blur(); });
            df.addEventListener('change', () => setMeta((o) => { const v = df.value.trim(); o.ins[i].def = v === '' ? undefined : p.type === 'bool' ? /^(1|true|จริง|yes|ใช่)$/i.test(v) : p.type === 'num' || p.type === 'int' ? toType(v, p.type) : v; }, 'ตั้งค่าเริ่มต้นของข้อต่อ', true));
          }
          if (hn) { hn.value = p.hint || ''; hn.addEventListener('keydown', (e) => e.stopPropagation()); hn.addEventListener('change', () => setMeta((o) => { o.ins[i].hint = hn.value.trim(); }, 'แก้คำแนะนำของข้อต่อ', true)); }
          L.appendChild(dt);
        }
      });
      if (!m[k].length) L.appendChild(el('div', 'mcempty', k === 'xouts' ? 'ไม่มีจุดออก ▶ (โหนดผสมจะไม่ส่งงานต่อ)' : '— ไม่มี —'));
    });
    box.querySelectorAll('.mcadd').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k;
      setMeta((o) => {
        const id = MC.rid();
        if (k === 'ins') o.ins.push({ id, name: 'ค่า ' + (o.ins.length + 1), type: 'num' });
        else if (k === 'outs') o.outs.push({ id, name: 'ผลลัพธ์ ' + (o.outs.length + 1), type: 'num' });
        else if (k === 'xouts') o.xouts.push({ id, name: o.xouts.length ? 'จุดออก ' + (o.xouts.length + 1) : '' });
        else o[k].push({ id, name: (k === 'ains' ? 'เสียงเข้า ' : 'เสียงออก ') + (o[k].length + 1) });
      }, 'เพิ่มข้อต่อ');
    }));
    q('.mcdel').addEventListener('click', () => {
      if (!confirm(`ลบจุดเชื่อมผสม “${m.name}” ออกจากโปรเจกต์?\nโหนดผสมชื่อนี้ในทุกไฟล์จะหยุดทำงาน (แสดงเป็น “ถูกลบแล้ว”)`)) return;
      if (SH && SH.removeMacro) SH.removeMacro(m.uid);
    });
    // ตัวอย่างหน้าตาโหนดผสม (อัปเดตทันทีที่แก้ข้อต่อ)
    paintPreview = () => {
      const M2 = macroMeta, pv = q('.mcprev'); if (!pv) return;
      const tc = (t) => typeColor(t);
      const L = [], R = [];
      if (M2.xin) L.push('<span class="xp"></span>');
      M2.xouts.forEach((x, i) => R.push(`${esc(x.name || (M2.xouts.length > 1 ? 'จุดออก ' + (i + 1) : ''))}<span class="xp"></span>`));
      M2.ains.forEach((p) => L.push(`<span class="ap"></span>${esc(p.name)}`));
      M2.aouts.forEach((p) => R.push(`${esc(p.name)}<span class="ap"></span>`));
      M2.ins.forEach((p) => L.push(`<span class="vp" style="--pc:${tc(p.type)}"></span>${esc(p.name)}`));
      M2.outs.forEach((p) => R.push(`${esc(p.name)}<span class="vp" style="--pc:${tc(p.type)}"></span>`));
      const rows = Array.from({ length: Math.max(L.length, R.length, 1) }, (_, i) => `<div class="pr"><span>${L[i] || ''}</span><span>${R[i] || ''}</span></div>`).join('');
      pv.innerHTML = `<div class="pnode"><div class="ph">${CATS.macro.icon}<b>${esc(M2.name)}</b></div>${rows}</div><div class="pcap">${esc(M2.cat || MC.UNCAT)} · ${M2.ins.length} อินพุต · ${M2.outs.length} เอาต์พุต</div>`;
    };
    paintPreview();
  }

  /* ================= แผงขวาของไฟล์ควบคุมบอร์ด: บอร์ด · ขาที่ใช้ · สัญญาณถึงไฟล์คู่ ================= */
  const bp = { box: null, sig: {}, live: [], pairs: null, at: -1e9 };
  function boardSet(o, label) { Object.assign(bcfg, o); openBoard(); paintBoard(); save(label); }
  function renderBoardPanel() {
    const box = $('#info'); box.innerHTML = '<div class="bdp"><div data-s="top"></div><div data-s="mem"></div><div data-s="pins"></div><div data-s="ee"></div><div data-s="sig"></div><div data-s="foot"></div></div>';
    bp.box = box; bp.sig = {}; bp.at = -1e9; paintBoard();
  }
  // วาดใหม่เฉพาะส่วนที่เปลี่ยน → ลากแถบเลื่อนของบอร์ดจำลองอยู่ก็ไม่สะดุด
  function bpPart(k, sig, build) { sig = JSON.stringify(sig); if (bp.sig[k] === sig) return; bp.sig[k] = sig; const e = bp.box.querySelector(`[data-s="${k}"]`); e.innerHTML = ''; build(e); }
  function paintBoard() {
    if (!bp.box || !PINS || closed) return; if (!running) checkRefs();
    syncPins();
    const D = SH.devices, sim = bcfg.dev === 'sim', st = PINS.state(), type = PINS.type(), mk = (t, c, fn) => { const b = el('button', 'bdb' + (c ? ' ' + c : ''), t); b.addEventListener('click', fn); return b; };
    const real = D.list().filter((d) => d.kind === 'board');
    if (nowMs() - bp.at > 900) { bp.at = nowMs(); bp.pairs = SH.pairs ? SH.pairs(DOC_ID) : { out: [], in: [] }; bp.used = {}; real.forEach((d) => { bp.used[d.id] = SH.boardUser ? SH.boardUser(d.id, DOC_ID) : null; }); }

    bpPart('top', [bcfg.dev, bcfg.sim, real.map((d) => [d.id, d.name, bp.used[d.id]]), st], (e) => {
      e.append(el('div', 'eyebrow', 'ไฟล์ควบคุมบอร์ด'));
      const sel = el('select', 'dd'); sel.setAttribute('aria-label', 'บอร์ดของไฟล์นี้');
      const add = (v, t, off) => { const o = el('option'); o.value = v; o.textContent = t; o.disabled = !!off; sel.appendChild(o); };
      add('sim:uno', 'บอร์ดจำลอง Arduino Uno / Nano'); add('sim:esp32', 'บอร์ดจำลอง ESP32');
      real.forEach((d) => add(d.id, d.name + (bp.used[d.id] ? ` (ใช้ในไฟล์ “${bp.used[d.id]}”)` : ''), bp.used[d.id] && d.id !== bcfg.dev));
      if (!sim && !real.some((d) => d.id === bcfg.dev)) add(bcfg.dev, 'บอร์ดที่เลือกไว้ (ไม่พบ)');
      add('__add', '＋ เพิ่มบอร์ดจริง…');
      sel.value = sim ? 'sim:' + bcfg.sim : bcfg.dev;
      sel.addEventListener('change', () => {
        const v = sel.value;
        if (v === '__add') { const id = D.add('board'); boardSet({ dev: id }, 'เพิ่มบอร์ดจริง'); firmwareHelp(); }
        else if (v.startsWith('sim:')) boardSet({ dev: 'sim', sim: v.slice(4) }, 'เลือกบอร์ด'); else boardSet({ dev: v }, 'เลือกบอร์ด');
      });
      const lab = el('label', 'bdl', '<span>บอร์ด</span>'); lab.appendChild(sel); e.appendChild(lab);
      if (sim) { e.append(el('p', 'bdh', 'กดหรือเลื่อนที่ขาเข้าด้านล่างแทนของจริงได้เลย ได้บอร์ดจริงเมื่อไร เปลี่ยนที่ช่องนี้ที่เดียว')); return; }
      const on = st.st === 'on' || st.st === 'wait', s = el('div', 'bdst', `<i class="dot ${st.st}"></i><span>${esc(st.msg || (st.st === 'on' ? 'เชื่อมต่อแล้ว' : st.st === 'wait' ? 'กำลังเชื่อมต่อ…' : 'ยังไม่ได้เชื่อมต่อ'))}</span>`);
      if (real.some((d) => d.id === bcfg.dev)) s.appendChild(mk(st.st === 'on' ? 'ตัดการเชื่อมต่อ' : on ? 'ยกเลิก' : 'เชื่อมต่อ', on ? '' : 'pri', () => (on ? D.disconnect(bcfg.dev) : D.connect(bcfg.dev))));
      e.append(s, mk('ลงโปรแกรมในบอร์ด (ครั้งแรกครั้งเดียว)…', 'wide' + (st.nofw ? ' pri' : ''), firmwareHelp));
    });

    const pins = Object.keys(pinMap).sort((a, b) => (BD.MODES[pinMap[b]].in ? 1 : 0) - (BD.MODES[pinMap[a]].in ? 1 : 0) || a[0].localeCompare(b[0]) || a.slice(1) - b.slice(1));
    bpPart('pins', [bcfg.dev, bcfg.sim, pins.map((p) => [p, pinMap[p], pinClash(p) || BD.pinError(type, p, pinMap[p], pinMap) || PINS.err(p)])], (e) => {
      bp.live = []; e.append(el('h4', '', 'ขาที่ใช้'));
      const ad = el('div', 'bdadd'); ['ev_pin', 'pin_get', 'pin_out'].forEach((t) => ad.appendChild(mk('+ ' + DEFS[t].title, '', () => addCenter(t))));
      if (!pins.length) { e.append(el('p', 'bdh', 'ยังไม่มีโหนดขาบอร์ด กดเพิ่มได้เลย'), ad); return; }
      pins.forEach((p) => {
        const m = pinMap[p], bad = pinClash(p) || BD.pinError(type, p, m, pinMap) || PINS.err(p), r = el('div', 'bdpin' + (bad ? ' bad' : ''), `<b>${p}</b><span class="m">${BD.MODES[m].name}</span>`);
        const c = el('span', 'c'), v = el('output'); r.appendChild(c); e.appendChild(r);
        if (bad) { c.remove(); r.append(el('em', '', esc(bad))); return; }
        if (BD.MODES[m].in && PINS.sim) {
          const set = (x) => { PINS.sim.set(p, x); if (!running && !(PINS.graph() || {}).run) { clearTimeout(bp.tip); bp.tip = setTimeout(() => toast(STOPPED), 150); } };
          if (m === 'r') { const s = el('input', 'rng'); s.type = 'range'; s.min = 0; s.max = 400; s.step = 1; s.value = PINS.sim.pos(p); s.setAttribute('aria-label', 'ระยะจำลองที่ขา ' + p); s.title = 'ระยะของวัตถุหน้าเซนเซอร์จำลอง (0 = ไม่มีพัลส์กลับมา)'; s.addEventListener('input', () => set(+s.value)); stopKeys(s); c.append(s, v); bp.live.push(() => { v.textContent = PINS.sim.pos(p) ? PINS.sim.pos(p).toFixed(0) + ' cm' : 'ไม่มี'; }); }
          else if (m === 'a') { const s = el('input', 'rng'); s.type = 'range'; s.min = 0; s.max = 100; s.step = 0.1; s.value = PINS.sim.pos(p); s.setAttribute('aria-label', 'ค่าขา ' + p); s.addEventListener('input', () => set(+s.value)); stopKeys(s); c.append(s, v); bp.live.push(() => { v.textContent = PINS.sim.pos(p).toFixed(0); }); }
          else if (m === 'i') { const b = mk('', 'sw', () => set(PINS.sim.pos(p) ? 0 : 1)); b.setAttribute('aria-label', 'ค่าขา ' + p); c.append(b, v); bp.live.push(() => { const x = PINS.sim.pos(p); b.classList.toggle('on', !!x); b.setAttribute('aria-pressed', !!x); v.textContent = x ? '1' : '0'; }); }
          else {
            const b = mk('กดค้าง', 'push', () => {}), dn = () => set(1), up = () => { if (PINS && PINS.sim && PINS.sim.pos(p)) set(0); };
            b.setAttribute('aria-label', 'กดปุ่มที่ขา ' + p);
            b.addEventListener('pointerdown', (ev) => { try { b.setPointerCapture(ev.pointerId); } catch (x) {} dn(); }); ['pointerup', 'pointercancel', 'blur'].forEach((k) => b.addEventListener(k, up));
            b.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); if (!ev.repeat) dn(); } }); b.addEventListener('keyup', (ev) => { ev.stopPropagation(); up(); });
            c.append(b, v); bp.live.push(() => { const x = PINS.sim.pos(p); b.classList.toggle('on', !!x); v.textContent = x ? '1' : '0'; });
          }
          return;
        }
        const i = BD.MODES[m].in ? null : el('i', 'bd-' + m); if (i) c.appendChild(i); c.appendChild(v);
        bp.live.push(() => {
          const x = BD.MODES[m].in ? PINS.val(p) : PINS.sim ? PINS.sim.out(p) : PINS.outv(p), n = +x || 0;
          if (i) i.style.setProperty('--v', m === 'o' ? n : m === 'p' ? n / 100 : m === 's' ? n - 90 + 'deg' : n ? 1 : 0);
          v.textContent = x == null ? '–' : m === 'o' ? (n ? 'เปิด' : 'ปิด') : m === 'p' ? n.toFixed(0) + '%' : m === 's' ? n.toFixed(0) + '°' : m === 't' ? (n ? n + ' Hz' : 'เงียบ') : m === 'r' ? n + ' µs' : m === 'g' ? 'ยิงก่อนวัด' : String(n);
        });
      });
      e.appendChild(ad);
    });
    bp.live.forEach((f) => f());

    // ค่าที่บอร์ดจำไว้แม้ปิดไฟ (เฉพาะช่องที่กราฟใช้)
    const em = PINS.mem(), slots = [...new Set([...state.nodes.values()].filter((n) => /^ee_(put|get)$/.test(n.type)).map((n) => Math.round(+n.params.slot || 0)))].filter((i) => i >= 0 && i < BD.SLOTS).sort((a, b) => a - b);
    bpPart('ee', slots.map((i) => [i, em.has(i) ? em.get(i) : null]), (e) => {
      if (!slots.length) return; e.append(el('h4', '', 'ค่าที่จำไว้แม้ปิดไฟ'));
      slots.forEach((i) => { const r = el('div', 'bdpin', `<b>${i}</b><span class="m">${em.has(i) ? '' : 'ยังไม่เคยจำ'}</span>`), c = el('span', 'c'); if (em.has(i)) { const o = el('output'); o.textContent = +em.get(i).toFixed(4); const b = mk('ลืม', '', () => { PINS.forget(i); paintBoard(); }); b.setAttribute('aria-label', 'ลืมค่าช่อง ' + i); c.append(o, b); } r.appendChild(c); e.appendChild(r); });
    });
    // หน่วยความจำของบอร์ดที่กราฟนี้ใช้
    const img = boardImage(type), g = PINS.graph(), can = PINS.canStore(), used = img.bytes.length, room = BD.ROOM[type] || BD.ROOM.other, cut = [...state.nodes.values()].filter((n) => n._limit).length;
    const errs = img.errors.filter((x) => x.id == null || !(state.nodes.get(x.id) || {})._limit), txt = g && g.run ? PINS.text().slice(-6) : [];
    bpPart('mem', [used, room, cut, errs, img.crc, img.empty, img.sigs.length, g, can, st.st, bp.send, bp.fail, sim, txt], (e) => {
      const pc = (used / room) * 100, lv = pc > 100 ? ' over' : pc > 80 ? ' near' : '';
      e.append(el('h4', '', 'ให้บอร์ดรันเอง ไม่ต้องต่อคอม'), el('div', 'bdmem' + lv, `<i style="--v:${Math.min(100, pc)}%"></i><span>หน่วยความจำที่กราฟนี้ใช้ ${used.toLocaleString()} จาก ${room.toLocaleString()} ไบต์</span><b>${pc < 1 ? '<1' : Math.round(pc)}%</b>`));
      if (pc > 100) e.append(el('p', 'bdw tight', 'กราฟใหญ่เกินบอร์ดนี้ — ลดโหนด ย่อข้อความ หรือใช้ ESP32'));
      if (cut) e.append(el('p', 'bdw tight', `มี ${cut} โหนดที่บอร์ดทำไม่ได้ (สีแดงในกราฟ) ลบหรือเปลี่ยนก่อนส่งลงบอร์ด`));
      errs.filter((x) => !/^กราฟใหญ่เกิน/.test(x.msg)).slice(0, 4).forEach((x) => { const n = state.nodes.get(x.id); e.append(n ? mk(shownTitle(n) + ': ' + x.msg, 'err', () => reveal(x.id)) : el('p', 'bdw tight', esc(x.msg))); });
      if (bp.send != null) { e.append(el('div', 'bdmem', `<i style="--v:${Math.round(bp.send * 100)}%"></i><span>กำลังส่งลงบอร์ด… อย่าเพิ่งถอดสาย</span><b>${Math.round(bp.send * 100)}%</b>`)); return; }
      const on = sim || st.st === 'on', same = g && g.len && g.crc === img.crc, b = mk(same ? 'ส่งลงบอร์ดอีกครั้ง' : 'ส่งลงบอร์ด', 'wide' + (same ? '' : ' pri'), sendBoard);
      b.disabled = !on || !can || img.empty || img.errors.length > 0 || cut > 0; e.append(b);
      const why = !on ? 'เชื่อมต่อบอร์ดก่อน จึงจะส่งได้' : !can ? 'โปรแกรมในบอร์ดเป็นรุ่นเก่า กด “ลงโปรแกรมในบอร์ด” ใหม่หนึ่งครั้งก่อน' : img.empty ? 'กราฟยังไม่มีอีเวนต์ที่ต่อเส้นขาว จึงยังไม่มีอะไรให้บอร์ดทำ' : '';
      if (bp.fail) e.append(el('p', 'bdw tight', esc(bp.fail))); if (why) e.append(el('p', 'bdh', why));
      if (g && g.len && !why) {
        const s = el('div', 'bdst', `<i class="dot ${g.run ? 'on' : ''}"></i><span>${g.run ? 'บอร์ดกำลังรันกราฟเอง' : running ? 'คุมสดอยู่ กราฟในบอร์ดพักไว้' : 'มีกราฟในบอร์ด ยังไม่ได้รัน'}${same ? '' : '<br><small>ในบอร์ดไม่ใช่กราฟรุ่นนี้ ส่งใหม่เพื่ออัปเดต</small>'}</span>`);
        if (!running) s.append(mk(g.run ? 'หยุด' : 'รัน', '', () => PINS.graphDo(g.run ? 's' : 'r')), mk('ลบ', '', () => { if (confirm('ลบกราฟออกจากบอร์ด?\nบอร์ดจะไม่ทำงานเองจนกว่าจะส่งใหม่ · กราฟในไฟล์นี้ยังอยู่')) PINS.graphDo('x'); })); e.append(s);
        if (g.err) e.append(el('p', 'bdw tight', esc(BD.ERRS[g.err] || 'กราฟในบอร์ดมีปัญหา')));
        if (txt.length) { const t = el('pre', 'bdtxt'); t.textContent = txt.join('\n'); e.append(t); }
      } else if (!why) e.append(el('p', 'bdh', sim ? 'ลองกับบอร์ดจำลองได้: กราฟจะทำงานเองโดยไม่ต้องกด ▶ รัน' : 'ส่งแล้วถอดสาย USB ไปเสียบพาวเวอร์แบงก์ได้ กราฟเริ่มเองทุกครั้งที่เปิดไฟ'));
      if (img.sigs.length && !why) e.append(el('p', 'bdh', 'สัญญาณที่คุยกับไฟล์อื่นใช้ได้เฉพาะตอนคุมสดจากเว็บ (กด ▶ รัน)'));
    });

    bpPart('sig', [bp.pairs, bcfg.pair], (e) => {
      const P2 = bp.pairs, rows = (title, L, arrow, none) => {
        if (!L.length) return; e.append(el('div', 'bdsh', title));
        L.forEach((s) => { const r = el('div', 'bdsig', `<b>${esc(s.name)}</b><i>${arrow}</i>`); if (!s.files.length) r.append(el('em', '', none)); s.files.forEach((f) => { const b = mk('', 'lnk', () => SH.switchTo(f.id)); b.textContent = f.name; b.title = 'ไปที่ไฟล์นี้'; r.appendChild(b); }); e.appendChild(r); });
      };
      e.append(el('h4', '', 'คุยกับไฟล์อื่นด้วยสัญญาณ'));
      if (!P2.out.length && !P2.in.length) e.append(el('p', 'bdh', 'ใช้โหนด “ส่งสัญญาณ” ในไฟล์หนึ่ง และ “เมื่อได้รับสัญญาณ” ชื่อเดียวกันในอีกไฟล์'));
      rows('ส่งออกจากไฟล์นี้', P2.out, '→', 'ยังไม่มีไฟล์ไหนรับ'); rows('รับเข้ามา', P2.in, '←', 'ยังไม่มีไฟล์ไหนส่ง');
      const l = el('label', 'bdck', '<input type="checkbox"><span>รันและหยุดพร้อมไฟล์ที่คู่กัน</span>'), c = l.firstChild; c.checked = bcfg.pair; c.addEventListener('change', () => { bcfg.pair = c.checked; save('ตั้งค่ารันพร้อมไฟล์คู่'); }); e.appendChild(l);
    });
    bpPart('foot', sim, (e) => { if (!sim) e.append(el('p', 'bdw', 'ขาของบอร์ดจ่ายไฟได้น้อย: หลอด LED ต้องมีตัวต้านทาน · มอเตอร์ รีเลย์ และเซอร์โวตัวใหญ่ต้องใช้แหล่งจ่ายแยก · ห้ามต่อไฟบ้านเข้าขาบอร์ด · ตอนคุมสด: กดหยุด ปิดแท็บ หรือสายหลุด บอร์ดจะปิดขาออกทั้งหมด · ตอนบอร์ดรันเอง: ทำงานต่อจนกว่าจะกดหยุดหรือถอดไฟ')); });
  }
  // แปลงกราฟเป็นชุดคำสั่งของบอร์ด (ทำใหม่เฉพาะเมื่อกราฟเปลี่ยน)
  function boardImage(type) {
    const nodes = [...state.nodes.values()].map((n) => ({ id: n.id, type: n.type, params: n.params })), conns = state.conns.filter((c) => !c.bad), vars = state.vars.filter((v) => BN.VARS.includes(v.type));
    const key = JSON.stringify([type, nodes, conns.map((c) => [c.from, c.fp, c.to, c.tp]), running ? vars.map((v) => [v.name, v.type]) : vars, sigDefs(), macrosUsed(nodes.map((n) => n.type))]);
    if (bp.ikey === key) return bp.img; bp.ikey = key; bp.fail = '';
    try { bp.img = window.SN_BOARDVM.compile({ nodes, conns, vars, sigDef, macroGet, type }); } catch (e) { console.error(e); bp.img = { bytes: new Uint8Array(0), crc: 0, sigs: [], errors: [{ msg: 'แปลงกราฟสำหรับบอร์ดไม่สำเร็จ' }], empty: false }; }
    return bp.img;
  }
  async function sendBoard() {
    if (bp.send != null || !PINS) return; if (running) setRun(false);
    const P = PINS, img = boardImage(P.type()); if (img.errors.length || img.empty) { paintBoard(); return; }
    bp.send = 0; bp.fail = ''; paintBoard();
    let why; try { why = await P.upload(img.bytes, img.crc, (x) => { bp.send = x; }); } catch (e) { console.error(e); why = 'ส่งไม่สำเร็จ ลองอีกครั้ง'; }
    bp.send = null; bp.fail = why || ''; toast(why ? 'ส่งลงบอร์ดไม่สำเร็จ' : 'ส่งแล้ว บอร์ดกำลังรันกราฟเอง'); paintBoard();
  }
  function firmwareHelp() { try { window.parent.SN_HUB.open('firmware', bcfg.dev); } catch (e) {} }
  if (BOARD) {
    const wm = $('#wm b'), tb = $('.rtabs [data-t="info"]'), hd = $('#hint'); if (wm) wm.textContent = 'ควบคุมบอร์ด'; if (tb) tb.textContent = 'บอร์ด'; if (hd) hd.innerHTML = hd.innerHTML.replace(/\s*<b>●<\/b> เสียง/, '');
    if (!SH.player) setInterval(() => { if (!closed && panels.right && !$('#info').hidden && SH.current().id === DOC_ID) paintBoard(); }, 100);
  }

  /* ================= เริ่มต้น ================= */
  MC.register(macroList());
  if (MACRO) {
    macroMeta = MC.norm(macroGet(MACRO) || MC.blank());
    MC.editorDefs(macroMeta);
    const wm = $('#wm b'), ws = $('#wm span'); if (wm) wm.textContent = 'จุดเชื่อมผสม'; if (ws) ws.textContent = 'ตัวจัดการจุดเชื่อม · ' + macroMeta.name;
  }
  buildLeft();
  applyView();
  try { setFlow(localStorage.getItem('soundnode.flow') !== '0'); } catch (e) { setFlow(true); }
  let restored = false;
  if (SH) {                                    // ไฟล์ของกรอบนี้ (ตัวจัดการแท็บเก็บรายการแท็บไว้)
    let d = null;
    try { d = SH.load ? SH.load(DOC_ID) : JSON.parse(localStorage.getItem(DOC_KEY(DOC_ID)) || 'null'); } catch (e) {}
    if (MACRO) {                               // แท็บตัวจัดการจุดเชื่อม: กราฟข้างในของจุดเชื่อมผสม
      state.preset = null;
      loadGraph(d && Array.isArray(d.nodes) ? d : { nodes: [], conns: [] }, { label: 'เปิดจุดเชื่อมผสม “' + docName() + '”' });
      ensureMacroIO(); drawWires();
    } else if (d && Array.isArray(d.nodes)) {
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
  renderVars(); renderInfo(); markPreset(); updatePower();
  flushSave(); markClean(); renderTabs();
  setPanels(panels.left, panels.right);
  requestAnimationFrame(() => { fitView(); drawWires(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => drawWires());
  requestAnimationFrame(frame);
  if (SH && SH.player && SH.started()) setRun(true);          // แอปที่ส่งออก: กรอบที่โหลดเสร็จหลังผู้ใช้กดเริ่ม
  // ลิงก์ตรงไปยังการทดลอง เช่น index.html?preset=studio
  try { const q = new URLSearchParams(location.search).get('preset'); if (q && PRESETS.some((p) => p.id === q)) applyPreset(q); } catch (e) {}

  /* ---------- จอ UI ลอย: แสดงหน้าจอจากไฟล์ “การจัดการ กลุ่มควบคุม UI” ขณะทำงาน (คลิกปุ่มบนจอได้) ---------- */
  const uiWin = el('div', 'uiwin');
  uiWin.hidden = true;
  uiWin.innerHTML = `<div class="uiwh"><b>จอ UI</b><span class="uiwl"></span><button class="uiwr" title="รีเซ็ตสถานะทุกกลุ่มควบคุมกลับเป็นค่าเริ่มต้น">⟲</button><button class="uiwo" title="เปิดไฟล์ “การจัดการ กลุ่มควบคุม UI”">✎</button><button class="uiwx" title="ปิดจอ UI">×</button></div><div class="uiwb"></div>`;
  $('#canvas').appendChild(uiWin);
  ['pointerdown', 'wheel', 'contextmenu', 'dblclick'].forEach((ev) => uiWin.addEventListener(ev, (e) => e.stopPropagation()));
  let uiScr = null;
  function uiRefresh() {
    if (uiWin.hidden || !window.SN_UI) return;
    if (!uiScr) uiScr = window.SN_UI.screen(uiWin.querySelector('.uiwb'), { onPress: (i, s) => { if (SH && SH.uiPress) SH.uiPress(i, s); }, onInput: (i, s, v, f) => { if (SH && SH.uiInput) SH.uiInput(i, s, v, f); } });
    const d = SH && SH.uiDoc ? SH.uiDoc() : null, rt = d && SH.uiRt();
    uiScr.update(d, rt);
    const L = d && rt && d.layouts.find((x) => x.idx === rt.layout);
    uiWin.querySelector('.uiwl').textContent = L ? L.name : '';
  }
  function showUiWin(on) {
    uiWin.hidden = !on;
    const b = $('[data-a="ui"]'); if (b) b.classList.toggle('on', !!on);
    try { localStorage.setItem('soundnode.uiwin', on ? '1' : '0'); } catch (e) {}
    uiRefresh();
  }
  uiWin.querySelector('.uiwx').addEventListener('click', () => showUiWin(false));
  uiWin.querySelector('.uiwr').addEventListener('click', () => { if (SH && SH.uiReset) { SH.uiReset(); log('รีเซ็ตสถานะกลุ่มควบคุม UI', 'sys'); } });
  uiWin.querySelector('.uiwo').addEventListener('click', () => { if (SH && SH.newUiDoc) SH.newUiDoc(); });
  // ลากหัวหน้าต่างเพื่อย้าย (ย่อ/ขยายที่มุมขวาล่าง)
  uiWin.querySelector('.uiwh').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const r = uiWin.getBoundingClientRect(), pr = $('#canvas').getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    const mv = (ev) => { uiWin.style.left = clamp(ev.clientX - pr.left - dx, 0, pr.width - 80) + 'px'; uiWin.style.top = clamp(ev.clientY - pr.top - dy, 0, pr.height - 30) + 'px'; uiWin.style.right = 'auto'; };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  window.SN_onUi = (what, data) => {
    if (closed) return;
    if (what === 'doc') for (const n of state.nodes.values()) if (n.refreshUi) n.refreshUi();
    if (what === 'press' && !uiWin.hidden && SH && SH.get(DOC_ID) && SH.current && SH.current().id === DOC_ID && !SH.tabs().some((t) => t.live)) toast(STOPPED);
    if (what === 'press') { if (uiScr && !uiWin.hidden) uiScr.flash(data.ctrl); return; }
    uiRefresh();
  };
  function receiveUi(d) { if (!closed) env.emit('uigroup', d); }
  let hasDevEv = false, devEvAt = -1;                    // ไฟล์ที่ไม่มีโหนดรอฟังอุปกรณ์ ไม่ต้องเข้าคิว
  function receiveDevice(d) {
    if (closed || !running) return;
    if (devEvAt !== tick) { devEvAt = tick; hasDevEv = [...state.nodes.values()].some((n) => n.type === 'ev_device'); }
    if (hasDevEv && busEvents.length < 190) env.emit('device', d);
  }
  function onDevices() { if (closed) return; if (BOARD) openBoard(); for (const n of state.nodes.values()) if (n.refreshDev) n.refreshDev(); }
  function reveal(id) { const n = state.nodes.get(id); if (n) { selectOnly(id); centerOn(n); } }
  try { if (localStorage.getItem('soundnode.uiwin') === '1') showUiWin(true); } catch (e) {}

  try { if (localStorage.getItem('soundnode.varwin') === '1' && !(SH && SH.player)) showVars(true); } catch (e) {}

  window.SoundNode = {
    state, ctx, setRun, isRunning: () => running, applyPreset, fitView, addNode, connect, env, receiveUi, receiveDevice, receivePin, onDevices, reveal, perfRead, perfOff: () => { PERF = null; }, showUiWin, showVars, paintTitles, setRightTab, exportFile, saveProject, saveUi, openPicker, toast, setFlow, collapseSel, newMacro, openMacro, logs: () => logs.slice(-30).map((e) => `[${e.level}] ${e.msg}`), undo, redo, hist, setSelection, copySel, paste, setPanels, panels, docs, newDoc, switchDoc, closeDoc,
    docId: DOC_ID, serialize: () => serialize(),
    keyEvent: (type, k) => { if (!closed) env.emit(type, k); },   // แอปที่ส่งออก: ส่งแป้นพิมพ์จากหน้าหลักเข้ากราฟ
    onSignals: (r) => onSignalsChanged(r), receiveSignal, sigDefs, markClean: () => { markClean(); updateDock(); },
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
