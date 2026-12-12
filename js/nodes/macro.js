/* SoundNode — จุดเชื่อมผสม (Composite node / Subgraph / Macro)
 * รวมกลุ่มโหนดเป็นโหนดเดียวที่สร้างเอง ใช้ซ้ำได้ทุกไฟล์ในโปรเจกต์ (นิยามเก็บที่ตัวจัดการแท็บ เหมือนสัญญาณของโปรเจกต์)
 *
 * นิยาม (meta): { uid, name, cat, desc, xin, xouts:[{id,name}], ins:[{id,name,type,hint,def}], outs:[{id,name,type}],
 *                ains:[{id,name}], aouts:[{id,name}], graph:{ vars, nodes, conns } }
 *  - graph คือกราฟข้างใน แก้ไขได้ในแท็บ “ตัวจัดการจุดเชื่อม” (index.html?embed=… ของแท็บชนิด macro)
 *  - ในกราฟข้างในมีโหนดพิเศษ “จุดเข้า” (mc_in: ส่งค่าอินพุตและ ▶ เริ่ม) และ “จุดออก” (mc_out: รับค่าเอาต์พุต ▶ จบ)
 *  - โหนดผสมในไฟล์กราฟ = DEFS['mc_' + uid] สร้างจากนิยาม · ทำงานด้วยตัวรันกราฟย่อย (Inst) ในไฟล์นี้
 *    ใช้นิยามโหนดเดิมทั้งหมด (run / compute / create) เพียงแต่เส้นข้างในเดินในกราฟย่อยของแต่ละโหนดผสม
 */
(() => { 'use strict';
  const K = window.SN_KIT, { DEFS, CATS, I, esc, toType, isList, sigType, SIG_TYPES, nice } = K;

  /* ---------- หมวด “จุดเชื่อมผสม” (สีม่วงอ่อน · ต่อจากหมวดคำนวณ) ---------- */
  const tail = Object.keys(CATS).slice(Object.keys(CATS).indexOf('calc') + 1).map((k) => [k, CATS[k]]);
  tail.forEach(([k]) => delete CATS[k]);
  CATS.macro = {
    fam: 'logic', name: 'จุดเชื่อมผสม', th: 'โหนดที่สร้างเองจากกลุ่มโหนด ใช้ซ้ำได้ทั้งโปรเจกต์', color: '#c3b4f4', ink: '#1b1530',
    icon: I('M6 2 a1.3 1.3 0 1 0 0.01 0 M6 3.4 V6 M6 6 L2.6 9 M6 6 L9.4 9 M2.6 8.3 a1.3 1.3 0 1 0 0.01 0 M9.4 8.3 a1.3 1.3 0 1 0 0.01 0'),
    use: 'โหนดที่คุณสร้างเองจากกลุ่มโหนด — มีจุดเชื่อมตามที่กำหนดใน “ตัวจัดการจุดเชื่อม” · ดับเบิลคลิกที่หัวโหนดเพื่อเปลี่ยนชื่อ หรือคลิกขวา → เปิดในตัวจัดการจุดเชื่อม เพื่อแก้กราฟข้างใน (ทุกโหนดที่ใช้นิยามนี้เปลี่ยนตาม)',
  };
  tail.forEach(([k, v]) => { CATS[k] = v; });

  const UNCAT = 'แท็บที่ไม่มีหมวดหมู่';
  const TYPES_ = SIG_TYPES.map(([t, nm]) => [t, nm]);
  const rid = () => Math.random().toString(36).slice(2, 7);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));

  /* ---------- ชนิดช่องตามประเภทพอร์ต ---------- */
  const kindOfT = (t) => (t === 'bool' ? 'toggle' : t === 'str' || t === 'file' ? 'text' : t === 'any' ? 'anyval' : isList(t) ? 'wire' : 'num');
  const defOfT = (t) => (t === 'bool' ? false : t === 'str' || t === 'file' ? '' : isList(t) ? [] : 0);
  function pdef(p, pre) {
    const t = sigType(p.type), d = { key: pre + p.id, label: p.name || 'ค่า', kind: kindOfT(t), def: p.def !== undefined && p.def !== '' ? p.def : defOfT(t), port: true, type: t, nullable: true, hint: p.hint || '' };
    if (t === 'bool') { d.def = !!(d.def && d.def !== '0' && d.def !== 'false'); d.labels = ['จริง', 'เท็จ']; }
    else if (t === 'num' || t === 'int') d.def = toType(d.def, t);
    else if (isList(t)) { d.def = []; d.anyval = true; d.hint = p.hint || 'ต่อเส้นรายการ'; }
    else d.anyval = true;
    return d;
  }
  const conv = (v, t) => (v == null ? null : t === 'any' ? v : toType(v, t));

  /* ---------- นิยามมาตรฐาน ---------- */
  function norm(m) {
    m = m && typeof m === 'object' ? m : {};
    const ports = (a, f) => (Array.isArray(a) ? a : []).filter((p) => p && typeof p === 'object').slice(0, 24)
      .map((p) => ({ id: String(p.id || rid()).replace(/[^\w]/g, '').slice(0, 12) || rid(), name: String(p.name == null ? '' : p.name).slice(0, 40), ...f(p) }));
    const out = {
      uid: String(m.uid || 'm' + Date.now().toString(36) + rid()).replace(/[^\w]/g, ''),
      name: String(m.name || 'จุดเชื่อมผสม').slice(0, 60), cat: String(m.cat || '').slice(0, 40), desc: String(m.desc || '').slice(0, 400),
      xin: m.xin !== false,
      xouts: ports(m.xouts, () => ({})),
      ins: ports(m.ins, (p) => ({ type: sigType(p.type), hint: String(p.hint || '').slice(0, 80), def: p.def === undefined ? undefined : clone(p.def) })),
      outs: ports(m.outs, (p) => ({ type: sigType(p.type) })),
      ains: ports(m.ains, () => ({})), aouts: ports(m.aouts, () => ({})),
      graph: m.graph && Array.isArray(m.graph.nodes) ? m.graph : { vars: [], nodes: [], conns: [] },
    };
    // ชื่อพอร์ตซ้ำในกลุ่มเดียวกันได้ แต่ id ต้องไม่ซ้ำ
    ['xouts', 'ins', 'outs', 'ains', 'aouts'].forEach((k) => { const seen = new Set(); out[k].forEach((p) => { while (seen.has(p.id)) p.id = rid(); seen.add(p.id); }); });
    if (!out.graph.conns) out.graph.conns = [];
    return out;
  }
  function blank(name) {
    const m = norm({ name: name || 'จุดเชื่อมผสม', xin: true, xouts: [{ name: '' }], ins: [{ name: 'ค่า', type: 'num' }], outs: [{ name: 'ผลลัพธ์', type: 'num' }] });
    m.graph = { vars: [], nodes: [
      { id: 'min', type: 'mc_in', x: 40, y: 80, params: {} },
      { id: 'mout', type: 'mc_out', x: 520, y: 80, params: {} },
    ], conns: [['min', 'x0', 'mout', 'xi'], ['min', 'v0', 'mout', 'p:o_' + m.outs[0].id]] };
    return m;
  }

  /* ---------- จุดเข้า / จุดออก (ในแท็บตัวจัดการจุดเชื่อม) ---------- */
  const outParams = (m) => {
    const ps = m.outs.map((p) => pdef(p, 'o_'));
    if (m.xouts.length > 1) ps.unshift({ key: 'which', label: 'ออกทาง ▶', kind: 'select', def: m.xouts[0].id, options: m.xouts.map((x, i) => [x.id, x.name || 'จุดออก ' + (i + 1)]) });
    return ps;
  };
  const xoutName = (m, id) => { const i = Math.max(0, m.xouts.findIndex((x) => x.id === id)); return m.xouts[i] ? m.xouts[i].name || 'จุดออก ' + (i + 1) : ''; };
  let EDIT = null;   // นิยามที่กำลังแก้ในแท็บนี้ (เฉพาะแท็บชนิด macro)
  function editorDefs(meta) {
    const m = norm(meta); EDIT = m;
    DEFS.mc_in = {
      title: 'จุดเข้า', cat: 'macro', sub: 'จุดเข้า / จุดออก', hidden: 'macro', unique: true,
      desc: 'จุดเริ่มของกราฟข้างในจุดเชื่อมผสม: ▶ เริ่ม เมื่อเส้นดำเนินการมาถึงโหนดผสม · ◆ ค่าอินพุตที่ต่อเข้าโหนดผสม (ในแท็บนี้ใช้ค่าเริ่มต้นเพื่อทดลอง)',
      inputs: [], outputs: m.ains.map((p) => p.name || 'เสียงเข้า'),
      exec: m.xin ? { in: false, outs: ['เริ่ม'] } : undefined,
      vouts: m.ins.map((p) => p.name || 'ค่า'), vtypes: m.ins.map((p) => p.type),
      params: m.xin ? [{ key: 'test', label: 'ทดลองในแท็บนี้', kind: 'button', text: '▶ ทดลองยิงจุดเข้า' }] : [],
      create(ctx) { const g = m.ains.map(() => ctx.createGain()); return { inputs: [], outputs: g, dispose() { g.forEach((x) => x.disconnect()); } }; },
      compute() { return m.ins.map((p) => conv(pdef(p, 'i_').def, p.type)); },
      readout() { return m.ins.length ? m.ins.map((p) => `${esc(p.name)} = ${nice(pdef(p, 'i_').def)}`).join(' · ') + ' <span class="na">(ค่าเริ่มต้น)</span>' : '<span class="na">ยังไม่มีข้อต่ออินพุต</span>'; },
    };
    DEFS.mc_out = {
      title: 'จุดออก', cat: 'macro', sub: 'จุดเข้า / จุดออก', hidden: 'macro',
      desc: 'จุดจบของกราฟข้างใน: ส่งงานออกทาง ▶ ของโหนดผสม และส่งค่า ◆ ที่ต่อเข้ามาเป็นเอาต์พุตของโหนดผสม (มีได้หลายตัว เช่น แยกทางสำเร็จ/ไม่สำเร็จ)',
      inputs: m.aouts.map((p) => p.name || 'เสียงออก'), outputs: [],
      exec: m.xouts.length ? { in: true, outs: [] } : undefined,
      params: outParams(m),
      create(ctx) { const g = m.aouts.map(() => ctx.createGain()); return { inputs: g, outputs: [], dispose() { g.forEach((x) => x.disconnect()); } }; },
      run(n, env) {
        n._last = m.outs.map((p) => `${p.name} = ${nice(conv(n.pe['o_' + p.id], p.type))}`).join(' · ');
        env.log(`ถึงจุดออก${m.xouts.length > 1 ? ' “' + xoutName(m, n.pe.which) + '”' : ''}${n._last ? ' — ' + n._last : ''}`, 'info', n);
        return null;
      },
      readout(n) { return n._last == null ? '<span class="na">รอเส้นดำเนินการ (ลองกด ▶ ทดลองยิงที่จุดเข้า)</span>' : esc(n._last); },
    };
    if (!m.xouts.length && !m.outs.length && !m.aouts.length) DEFS.mc_out.params = [];
    return m;
  }
  editorDefs(blank());   // ค่าเริ่มต้น (แท็บกราฟทั่วไปซ่อนสองโหนดนี้จากคลังโหนด)
  EDIT = null;

  /* =====================================================================
   *  ตัวรันกราฟย่อย — หนึ่งตัวต่อหนึ่งโหนดผสมในกราฟ
   * ===================================================================== */
  const MAXDEPTH = 6;
  class Inst {
    constructor(m, ctx, env, depth) {
      this.m = m; this.ctx = ctx; this.env = env; this.depth = depth;
      this.dead = false; this.timers = new Set(); this.locals = new Map(); this.host = null; this.lastOut = null;
      this.stamp = 0; this.steps = 0; this.err = null; this.inRun = false;
      this.ain = m.ains.map(() => ctx.createGain()); this.aout = m.aouts.map(() => ctx.createGain());
      this.nodes = new Map(); this.conns = []; this.order = []; this.vin = new Map();
      const M = this, E = this.E = Object.create(env);
      Object.assign(E, {
        locals: this.locals, pulling: false, _mcDepth: depth,
        fire: (n, out) => M.fire(n, out),
        fireNow: (n, out) => { M.steps = 0; M.fire(n, out); },
        later: (sec, n, out, ok) => {
          if (!env.running()) return;
          const run = env.runId, h = setTimeout(() => {
            M.timers.delete(h);
            if (run !== env.runId || M.dead || !M.alive() || (ok && !ok())) return;
            n._ran = performance.now(); M.steps = 0; M.fire(n, out);
          }, Math.max(0, +sec || 0) * 1000);
          M.timers.add(h);
        },
        log: (msg, level) => env.log(`${M.host ? M.host.title : m.name} › ${msg}`, level, M.host || undefined),
        setParam: (n, k, v) => { n.params[k] = v; n.pe[k] = v; if (n.audio.set) n.audio.set(k, v); },
        srcType: (n, key) => { const c = M.conns.find((o) => o.kind === 'v' && o.to === n.id && o.tp === 'p:' + key); const A = c && M.nodes.get(c.from); return A ? M.outType(A, +c.fp.slice(1)) : null; },
        nodes: () => M.nodes,
      });
      if (depth > MAXDEPTH) { this.err = 'จุดเชื่อมผสมซ้อนกันลึกเกินไป (อาจอ้างถึงตัวเอง)'; return; }
      try { this.build(); } catch (e) { console.error(e); this.err = 'สร้างกราฟข้างในไม่สำเร็จ'; }
    }
    alive() { return !!this.host && this.env.nodes().get(this.host.id) === this.host; }
    defOf(n) { return n.type === 'mc_in' ? MCIN : n.type === 'mc_out' ? MCOUT : DEFS[n.type]; }
    pd(n, key) { return n.type === 'mc_out' ? this.oparams.find((d) => d.key === key) : (this.defOf(n).params || []).find((d) => d.key === key); }
    outType(n, i) {
      if (n.type === 'mc_in') return (this.m.ins[i] || {}).type || 'any';
      const d = DEFS[n.type]; if (!d || !d.vtypes) return 'num';
      const a = typeof d.vtypes === 'function' ? d.vtypes(n, this.E) : d.vtypes; return (a && a[i]) || 'num';
    }
    build() {
      const m = this.m, g = m.graph, ctx = this.ctx;
      this.oparams = outParams(m);
      const skipped = new Set();
      (g.nodes || []).forEach((nd) => {
        const type = nd.type, special = type === 'mc_in' || type === 'mc_out', def = special ? null : DEFS[type];
        if (!special && !def) { skipped.add(type); return; }
        const pd = special ? (type === 'mc_out' ? this.oparams : []) : def.params, src = nd.params || nd.p || {};
        const p = {}; pd.forEach((d) => { p[d.key] = clone(src[d.key] !== undefined ? src[d.key] : d.def); });
        if (def && def.init) def.init(p, src);
        const n = { id: String(nd.id), type, title: nd.title || (def ? def.title : type), params: p, pe: { ...p }, vout: special ? m.ins.map(() => 0) : (def.vouts || []).map(() => 0),
          driven: new Set(), inKeys: new Set(), nulls: new Set(), ctl: {}, rows: {}, readout: null, view: null, inactive: false, taps: [] };
        if (type === 'mc_in') n.audio = { inputs: [], outputs: this.ain };
        else if (type === 'mc_out') n.audio = { inputs: this.aout, outputs: [] };
        else n.audio = def.create ? def.create(ctx, n.pe, this.E) : { inputs: [], outputs: [] };
        this.nodes.set(n.id, n);
      });
      if (skipped.size) this.err = 'ไม่รู้จักโหนด: ' + [...skipped].join(', ');
      (g.conns || []).forEach((c) => {
        let [a, ap, b, bp] = Array.isArray(c) ? c : [c.from, c.fp, c.to, c.tp];
        a = String(a); b = String(b);
        const A = this.nodes.get(a), B = this.nodes.get(b); if (!A || !B) return;
        const kind = ap[0] === 'a' ? 'a' : ap[0] === 'x' ? 'x' : 'v';
        if (kind === 'a') { try { A.audio.outputs[+ap.slice(1)].connect(B.audio.inputs[+bp.slice(1)]); } catch (e) { return; } }
        this.conns.push({ from: a, fp: ap, to: b, tp: bp, kind });
      });
      // ลำดับคำนวณตามเส้นข้อมูล (ต้นทางก่อนปลายทาง)
      const indeg = new Map([...this.nodes.keys()].map((k) => [k, 0])), adj = new Map([...this.nodes.keys()].map((k) => [k, []]));
      this.conns.forEach((c) => { if (c.kind === 'x') return; adj.get(c.from).push(c.to); indeg.set(c.to, indeg.get(c.to) + 1); });
      const q = [...this.nodes.keys()].filter((k) => !indeg.get(k)), out = [];
      while (q.length) { const k = q.shift(); out.push(this.nodes.get(k)); for (const t of adj.get(k)) { indeg.set(t, indeg.get(t) - 1); if (!indeg.get(t)) q.push(t); } }
      for (const n of this.nodes.values()) if (!out.includes(n)) out.push(n);
      this.order = out;
      this.conns.forEach((c) => { if (c.kind !== 'v') return; if (!this.vin.has(c.to)) this.vin.set(c.to, []); this.vin.get(c.to).push({ key: c.tp.slice(2), from: c.from, idx: +c.fp.slice(1) }); });
      this.outsN = [...this.nodes.values()].filter((n) => n.type === 'mc_out');
      this.insN = [...this.nodes.values()].filter((n) => n.type === 'mc_in');
    }
    /* รับค่าจากเส้น ◆ เข้าช่องของโหนดข้างใน (กติกาเดียวกับกราฟหลัก) */
    applyIn(n) {
      const ins = this.vin.get(n.id), def = this.defOf(n);
      let inactive = false; n.inKeys.clear(); n.nulls.clear();
      if (ins || n.driven.size) {
        const now = new Set();
        if (ins) for (const d of ins) {
          const S = this.nodes.get(d.from); let v = S && S.vout ? S.vout[d.idx] : 0;
          n.inKeys.add(d.key);
          const pd = this.pd(n, d.key);
          if (v === null || v === undefined) { n.nulls.add(d.key); if (pd && !pd.nullable && def.compute) inactive = true; continue; }
          if (Array.isArray(v)) { if (!pd || !pd.anyval) v = v.length; }
          else if (typeof v === 'string') { if (!pd || !pd.anyval) v = parseFloat(v) || 0; }
          else if (!isFinite(v)) v = 0;
          if (pd && pd.kind === 'toggle') v = v > 0.5;
          else if (pd && pd.kind === 'range') v = clamp(v, pd.minKey ? +n.params[pd.minKey] : pd.min, pd.maxKey ? +n.params[pd.maxKey] : pd.max);
          now.add(d.key); n.driven.add(d.key);
          if (n.pe[d.key] !== v) { n.pe[d.key] = v; if (n.audio.set) n.audio.set(d.key, v); }
        }
        for (const k of [...n.driven]) if (!now.has(k)) { n.driven.delete(k); n.pe[k] = n.params[k]; if (n.audio.set) n.audio.set(k, n.pe[k]); }
      }
      n.inactive = inactive;
      return inactive;
    }
    refreshIn(n) { const H = this.host; n.vout = this.m.ins.map((p) => conv(H ? H.pe['i_' + p.id] : pdef(p, 'i_').def, p.type)); }
    evalNode(n) {
      if (n.type === 'mc_in') { this.refreshIn(n); return; }
      const def = this.defOf(n), inactive = this.applyIn(n);
      if (def && def.compute) {
        if (inactive) n.vout = n.vout.map(() => null);
        else { try { n.vout = def.compute(n, this.ctx.currentTime, this.E); } catch (e) { n.vout = n.vout.map(() => 0); } }
      }
    }
    pull(n, depth) {
      const ins = this.vin.get(n.id);
      if (ins && depth < 64) for (const d of ins) {
        const S = this.nodes.get(d.from); if (!S || S._st === this.stamp) continue;
        if (S.type === 'mc_in') { S._st = this.stamp; this.refreshIn(S); continue; }
        const sd = this.defOf(S);
        if (sd && sd.compute && (!sd.create || sd.pullable) && !sd.exec && !sd.noPull) { S._st = this.stamp; this.pull(S, depth + 1); this.evalNode(S); }
      }
      this.applyIn(n);
    }
    outsOf(o) { return this.m.outs.map((p) => (o ? conv(o.pe['o_' + p.id], p.type) : null)); }
    /* ทุกเฟรม: คำนวณกราฟข้างในทั้งหมด → ค่าเอาต์พุต ◆ ของโหนดผสม */
    frame(host) {
      this.host = host;
      if (this.err && !this.nodes.size) return this.m.outs.map(() => null);
      for (const n of this.order) this.evalNode(n);
      return this.outsOf(this.lastOut || this.outsN[0]);
    }
    /* เส้นดำเนินการมาถึงโหนดผสม → ▶ เริ่ม ที่จุดเข้า */
    start(host) {
      this.host = host; host._mcRuns = (host._mcRuns || 0) + 1;
      if (!this.insN.length) { this.env.log(`${host.title}: กราฟข้างในยังไม่มี “จุดเข้า”`, 'warn', host); return; }
      this.steps = 0; this.stamp++; this.inRun = true;
      try { this.insN.forEach((n) => { this.refreshIn(n); n._ran = performance.now(); this.fire(n, 0); }); } finally { this.inRun = false; }
    }
    fire(n, out) {
      if (this.dead) return;
      const p = 'x' + out;
      for (const c of this.conns) if (c.kind === 'x' && c.from === n.id && c.fp === p) { const B = this.nodes.get(c.to); if (B) this.run(B, c.tp === 'xi' ? 0 : +c.tp.slice(2) || 0); }
    }
    run(n, inIdx) {
      if (this.dead) return;
      if (++this.steps > 4000) { if (!this._over) { this._over = true; this.env.log(`${this.host ? this.host.title : this.m.name}: เส้นดำเนินการข้างในทำงานเกิน 4000 ขั้น จึงหยุดไว้ก่อน`, 'error', this.host || undefined); } return; }
      this.stamp++; this.E.pulling = true;
      try { this.pull(n, 0); } finally { this.E.pulling = false; }
      n._ran = performance.now();
      if (n.type === 'mc_out') {                     // ถึงจุดออก → ค่าเอาต์พุต + ส่งงานออกทาง ▶ ของโหนดผสม
        this.lastOut = n;
        const H = this.host; if (!H || !this.m.xouts.length) return;
        H.vout = this.outsOf(n);
        const k = Math.max(0, this.m.xouts.findIndex((x) => x.id === n.pe.which));
        if (this.inRun) this.env.fire(H, k); else this.env.fireNow(H, k);
        return;
      }
      const def = DEFS[n.type]; let r = null;
      const was = this.inRun; this.inRun = true;
      try { r = def.run ? def.run(n, this.E, inIdx) : 0; } catch (e) { console.error(e); r = null; } finally { this.inRun = was; }
      if (r == null) return;
      if (Array.isArray(r)) r.forEach((i) => this.fire(n, i)); else this.fire(n, r);
    }
    runReset() {                                      // หยุดกราฟหลัก → ตัวจับเวลา/เสียงข้างในหยุดด้วย
      this.timers.forEach((h) => clearTimeout(h)); this.timers.clear();
      for (const n of this.nodes.values()) if (n.audio && n.audio.runReset) n.audio.runReset();
    }
    dispose() {
      this.dead = true;
      this.timers.forEach((h) => clearTimeout(h)); this.timers.clear();
      for (const n of this.nodes.values()) { if (n.type !== 'mc_in' && n.type !== 'mc_out') { try { n.audio.dispose && n.audio.dispose(); } catch (e) {} } }
      [...this.ain, ...this.aout].forEach((g) => { try { g.disconnect(); } catch (e) {} });
    }
  }
  const MCIN = { params: [], vouts: [], exec: { in: false, outs: [''] } };
  const MCOUT = { params: [], exec: { in: true, outs: [] } };

  /* ---------- นิยามโหนดผสมในกราฟ: DEFS['mc_' + uid] ---------- */
  const typeOf = (uid) => 'mc_' + uid;
  function hostDef(m) {
    const xo = m.xouts.map((x, i) => x.name || (m.xouts.length > 1 ? 'จุดออก ' + (i + 1) : ''));
    const n0 = (m.graph.nodes || []).filter((x) => x.type !== 'mc_in' && x.type !== 'mc_out').length;
    return {
      title: m.name, cat: 'macro', sub: m.cat || UNCAT, mc: m.uid, pullable: true,
      desc: m.desc || `จุดเชื่อมผสมที่สร้างเอง (${n0} โหนดข้างใน) — คลิกขวา → เปิดในตัวจัดการจุดเชื่อม เพื่อแก้ไข`,
      inputs: m.ains.map((p) => p.name || 'เสียงเข้า'), outputs: m.aouts.map((p) => p.name || 'เสียงออก'),
      exec: m.xin || xo.length ? { in: m.xin, outs: xo } : undefined,
      vouts: m.outs.map((p) => p.name || 'ค่า'), vtypes: m.outs.map((p) => p.type),
      params: m.ins.map((p) => pdef(p, 'i_')),
      create(ctx, pe, env) {
        const M = new Inst(m, ctx, env, ((env && env._mcDepth) || 0) + 1);
        Object.defineProperty(pe, '_mc', { value: M, configurable: true, enumerable: false });
        return { inputs: M.ain, outputs: M.aout, runReset() { M.runReset(); }, dispose() { M.dispose(); } };
      },
      compute(n) { const M = n.pe._mc; return M ? M.frame(n) : m.outs.map(() => null); },
      run(n) { const M = n.pe._mc; if (M) M.start(n); return null; },
      readout(n) {
        const M = n.pe._mc;
        if (M && M.err) return `<span class="no">${esc(M.err)}</span>`;
        const outs = m.outs.length ? m.outs.map((p, i) => `${esc(p.name)} = <b>${nice(n.vout[i])}</b>`).join(' · ') : '';
        const runs = m.xin ? `ทำงาน ${n._mcRuns || 0} ครั้ง` : '';
        return [outs, runs].filter(Boolean).join(' · ') || `<span class="na">${n0} โหนดข้างใน</span>`;
      },
    };
  }

  /* ลงทะเบียนนิยามทั้งหมดของโปรเจกต์ → คืนรายการชนิดที่เปลี่ยน (ใช้สร้างโหนดในกราฟใหม่) */
  const REG = new Map();   // uid → meta (JSON) ล่าสุดที่ลงทะเบียน
  function register(list) {
    const changed = [], seen = new Set();
    (list || []).forEach((raw) => {
      const m = norm(raw), js = JSON.stringify(m);
      seen.add(m.uid);
      if (REG.get(m.uid) === js) return;
      REG.set(m.uid, js); DEFS[typeOf(m.uid)] = hostDef(m); changed.push(m.uid);
    });
    for (const uid of [...REG.keys()]) if (!seen.has(uid)) { REG.delete(uid); changed.push(uid); DEFS[typeOf(uid)] = removedDef(uid); }
    return changed;
  }
  // นิยามถูกลบออกจากโปรเจกต์ → โหนดที่ยังค้างในกราฟแสดงเตือน (ไม่ทำงาน)
  const removedDef = (uid) => ({ title: 'จุดเชื่อมผสม (ถูกลบแล้ว)', cat: 'macro', sub: UNCAT, hidden: true, mc: uid, gone: true, desc: 'นิยามของจุดเชื่อมผสมนี้ถูกลบออกจากโปรเจกต์แล้ว', inputs: [], outputs: [], params: [], readout: () => '<span class="no">นิยามถูกลบออกจากโปรเจกต์แล้ว — ลบโหนดนี้ได้</span>' });
  const meta = (uid) => { const s = REG.get(uid); return s ? JSON.parse(s) : null; };
  // นิยามนี้ (ทางตรงหรือทางอ้อม) ใช้จุดเชื่อมผสม target อยู่ไหม — กันวางโหนดผสมซ้อนตัวเอง
  function uses(uid, target, depth = 0) {
    if (uid === target) return true;
    const m = meta(uid); if (!m || depth > 12) return false;
    return (m.graph.nodes || []).some((n) => /^mc_/.test(n.type) && n.type !== 'mc_in' && n.type !== 'mc_out' && uses(n.type.slice(3), target, depth + 1));
  }
  // ลายเซ็นพอร์ต (ใช้จับคู่เส้นเดิมเมื่อแก้ข้อต่อ: id ของพอร์ตคงที่แม้เปลี่ยนชื่อ/ลำดับ)
  const sig = (m) => m ? { outs: m.outs.map((p) => p.id), xouts: m.xouts.map((p) => p.id), ains: m.ains.map((p) => p.id), aouts: m.aouts.map((p) => p.id), ins: m.ins.map((p) => p.id) } : null;

  window.SN_MACRO = { norm, blank, register, meta, uses, sig, typeOf, editorDefs, edit: () => EDIT, pdef, outParams, TYPES: TYPES_, UNCAT, rid, kindOfT };
})();
