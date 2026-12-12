/* SoundNode — แปลงกราฟควบคุมบอร์ดเป็นชุดคำสั่ง (compile) และตัวรันชุดคำสั่งนั้น (VM)
 * บอร์ดจริงรันชุดคำสั่งเดียวกันด้วยโค้ดใน js/boardfw.js → เปลี่ยนคำสั่งที่นี่ต้องแก้ที่นั่นด้วย (ทดสอบเทียบกันเสมอ)
 *
 * ภาพโปรแกรม: [ช่องค่า, ตัวนับเวลา, ตัวจับเวลามีชื่อ, ขา, อีเวนต์, init u16, live u16, poll u16] · ขา 2 ไบต์ · อีเวนต์ 4 ไบต์ · คำสั่ง
 *   init = ตั้งค่าเริ่ม · live = ค่าที่เดินตามเวลา (LFO, ปรับค่าลื่นไหล) ทุกรอบ 10 ms · poll = โหนดที่เฝ้าดูค่า (ทุก ๆ ช่วงเวลา, ข้ามเกณฑ์)
 *   ค่า “ไม่มีค่า” ในเว็บ = NaN ในบอร์ด
 */
(() => {
  'use strict';
  const BD = window.SN_BOARD, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), f32 = Math.fround;
  const LIM = { slots: 100, tm: 24, named: 4, pins: 20, late: 10, queue: 24, stack: 14, calls: 12, steps: 20000 };
  const FRAME = 10;                                      // ms ต่อรอบ

  // ชื่อคำสั่ง → รหัส, จำนวนไบต์ที่ตามมา, ผลต่อกองค่า (สแตก)
  const OPS = {
    END: [0, 0, 0], C8: [1, 1, 1], C16: [2, 2, 1], CF: [3, 4, 1], LD: [4, 1, 1], ST: [5, 1, -1], POP: [6, 0, -1],
    ADD: [10, 0, -1], SUB: [11, 0, -1], MUL: [12, 0, -1], DIV: [13, 0, -1], POW: [14, 0, -1], MIN: [15, 0, -1], MAX: [16, 0, -1], MOD: [17, 0, -1],
    EQ: [18, 0, -1], NE: [19, 0, -1], GT: [20, 0, -1], LT: [21, 0, -1], GE: [22, 0, -1], LE: [23, 0, -1], AND: [24, 0, -1], OR: [25, 0, -1], XOR: [26, 0, -1], ORN: [27, 0, -1],
    NEG: [30, 0, 0], ABS: [31, 0, 0], SQRT: [32, 0, 0], SIN: [33, 0, 0], COS: [34, 0, 0], TAN: [35, 0, 0], ASIN: [36, 0, 0], ACOS: [37, 0, 0], ATAN: [38, 0, 0], EXP: [39, 0, 0], LN: [40, 0, 0],
    ROUND: [41, 0, 0], FLOOR: [42, 0, 0], CEIL: [43, 0, 0], SIGN: [44, 0, 0], NOT: [45, 0, 0], NZ: [46, 0, 0], HALF: [47, 0, 0], SAT: [48, 0, 0], ISN: [49, 0, 0],
    SEL: [50, 0, -2], MS: [51, 0, 1], SEC: [52, 0, 1], PIN: [53, 1, 1], RNDI: [54, 0, -1], RNDF: [55, 0, -1], EEG: [56, 1, 1], TST: [57, 2, 1], TDONE: [58, 0, 1],
    JMP: [60, 2, 0], JZ: [61, 2, -1], CALL: [62, 2, 0], SETV: [64, 2, -1], ADDV: [65, 2, -1], PINW: [66, 1, -1], EEP: [67, 1, -1], PRINT: [68, -1, 0], SIG: [69, 2, 0],
    LATER: [70, 2, -1], DEB: [71, 2, -1], COOL: [72, 3, -1], TICK: [73, 4, -1], CROSS: [74, 5, -3], LOOP: [75, 4, -2], NEXT: [76, 4, 0], CASE: [77, 2, -1], CASLT: [78, 2, -1],
    TSTART: [79, 1, -2], TCTL: [80, 2, 0], PULSE: [81, 4, 1], LFO: [82, 1, -1], SMOOTH: [83, 2, -2],
  };
  const NAME = []; for (const k in OPS) NAME[OPS[k][0]] = k;
  const same = (a, b) => Math.abs(a - b) <= 2.4e-7 * Math.max(1, Math.abs(a), Math.abs(b));
  const rnd = (x) => Math.floor(x + 0.5);
  const BIN = {
    ADD: (a, b) => a + b, SUB: (a, b) => a - b, MUL: (a, b) => a * b, DIV: (a, b) => (b ? a / b : 0), POW: Math.pow, MIN: Math.min, MAX: Math.max, MOD: (a, b) => (b ? a % b : 0),
    EQ: (a, b) => +same(a, b), NE: (a, b) => +!same(a, b), GT: (a, b) => +(a > b), LT: (a, b) => +(a < b), GE: (a, b) => +(a >= b), LE: (a, b) => +(a <= b),
    AND: (a, b) => +(!!a && !!b), OR: (a, b) => +(!!a || !!b), XOR: (a, b) => +(!!a !== !!b),
  };
  const UNA = {
    NEG: (x) => -x, ABS: Math.abs, SQRT: (x) => Math.sqrt(Math.max(0, x)), SIN: Math.sin, COS: Math.cos, TAN: Math.tan, ASIN: Math.asin, ACOS: Math.acos, ATAN: Math.atan, EXP: Math.exp, LN: Math.log,
    ROUND: rnd, FLOOR: Math.floor, CEIL: Math.ceil, SIGN: Math.sign, NOT: (x) => +!x, NZ: (x) => +!!x, HALF: (x) => +(x > 0.5), SAT: (x) => clamp(x, 0, 1),
  };
  const fin = (v) => (isFinite(v) ? f32(v) : 0);
  const bin = (op, a, b) => (isNaN(a) || isNaN(b) ? NaN : fin(BIN[op](a, b)));
  const una = (op, a) => (isNaN(a) ? NaN : fin(UNA[op](a)));
  // ข้อความของตัวเลข แบบเดียวกับที่เว็บแสดง
  const numText = (v) => (isNaN(v) ? '-' : Number.isInteger(v) && Math.abs(v) < 1e9 ? String(v) : v.toFixed(Math.abs(v) >= 1000 ? 1 : Math.abs(v) >= 10 ? 2 : 3));

  function crc16(a) { let c = 0xffff; for (const b of a) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; } return c || 1; }

  /* =====================================================================
   *  ตัวแปลง: compile({ nodes, conns, vars, sigDef, macroGet, type }) → { bytes, crc, sigs, errors:[{ id, msg }] }
   * ===================================================================== */
  function compile(g) {
    const DEFS = window.SN_DEFS, K = window.SN_KIT, MC = window.SN_MACRO, errors = [], seenErr = new Set();
    const fail = (n, msg) => { const id = n && (n.top || n.id), k = id + msg; if (!seenErr.has(k)) { seenErr.add(k); errors.push({ id, msg }); } return C(0); };

    /* ---------- ขอบเขต: กราฟหลัก และกราฟข้างในจุดเชื่อมผสมแต่ละตัว ---------- */
    let scopes = 0;
    function scopeOf(nodes, conns, parent, host, m) {
      const s = { id: scopes++, parent, host, m, nodes: new Map(), vin: new Map(), xout: new Map(), inner: new Map(), conns: [] };
      nodes.forEach((nd) => {
        const d = DEFS[nd.type], sp = nd.type === 'mc_in' || nd.type === 'mc_out', raw = nd.params || nd.p || {}, p = { ...raw };
        const pd = nd.type === 'mc_out' && m ? MC.outParams(m) : sp ? [] : d ? d.params : [];
        pd.forEach((q) => { if (p[q.key] === undefined) p[q.key] = q.def; }); if (d && d.init && !sp) d.init(p, raw);
        const n = { id: nd.id, top: host ? host.top || host.id : nd.id, uid: s.id + '/' + nd.id, type: nd.type, params: p, pd, d, s }; s.nodes.set(nd.id, n);
      });
      conns.forEach((c) => {
        const [a, ap, b, bp] = Array.isArray(c) ? c : [c.from, c.fp, c.to, c.tp]; if (!s.nodes.has(a) || !s.nodes.has(b)) return;
        if (String(ap)[0] === 'x') { const k = a + '|' + ap.slice(1); if (!s.xout.has(k)) s.xout.set(k, []); s.xout.get(k).push({ n: s.nodes.get(b), i: bp === 'xi' ? 0 : +bp.slice(2) || 0 }); }
        else if (/^p:/.test(bp)) s.vin.set(b + '|' + bp.slice(2), { n: s.nodes.get(a), i: +String(ap).slice(1) || 0 });
      });
      return s;
    }
    const isMac = (n) => !!(n.d && n.d.mc), depthOf = (s) => (s.parent ? 1 + depthOf(s.parent) : 0);
    function inner(n) {
      if (n.s.inner.has(n.id)) return n.s.inner.get(n.id);
      const m = depthOf(n.s) < 6 ? MC.meta(n.d.mc) || (g.macroGet && g.macroGet(n.d.mc)) : null; let s = null;
      if (!m) fail(n, 'จุดเชื่อมผสมนี้ซ้อนลึกเกินไป หรือนิยามถูกลบ'); else { const mm = MC.norm(m); s = scopeOf(mm.graph.nodes, mm.graph.conns, n.s, n, mm); s.ins = [...s.nodes.values()].filter((x) => x.type === 'mc_in'); s.outs = [...s.nodes.values()].filter((x) => x.type === 'mc_out'); }
      n.s.inner.set(n.id, s); return s;
    }
    const root = scopeOf(g.nodes, g.conns, null, null, null);

    /* ---------- การจองช่อง ---------- */
    const slots = new Map(), initV = [], tms = new Map(), named = new Map(), pins = [], sigs = [], vars = new Map(); let nSlot = 0;
    const slot = (key, init = 0) => { if (!slots.has(key)) { slots.set(key, nSlot); if (init !== 0) initV.push([nSlot, init]); nSlot++; } return slots.get(key); };
    const tm = (n) => { if (!tms.has(n.uid)) tms.set(n.uid, tms.size); return tms.get(n.uid); };
    const timer = (n) => { const k = String(n.params.name || ''); if (!named.has(k)) named.set(k, named.size); return named.get(k); };
    const varOf = (n, name) => { const v = g.vars.find((x) => x.name === name); if (!v) { fail(n, name ? `ไม่พบตัวแปร “${name}”` : 'ยังไม่ได้เลือกตัวแปร'); return null; } if (!vars.has(name)) vars.set(name, { v, s: slot('var:' + name, v.type === 'bool' ? +!!v.value : v.type === 'int' ? rnd(+v.value || 0) : +v.value || 0) }); return vars.get(name); };
    const vFlag = (v) => (v.type === 'int' ? 1 : v.type === 'bool' ? 2 : 0);
    function pin(n, raw, mode) {
      const p = BD.pinName(raw); if (!p) { fail(n, 'ชื่อขาไม่ถูกต้อง'); return 0; }
      let i = pins.findIndex((x) => x.p === p);
      if (i < 0) { i = pins.length; pins.push({ p, mode, n }); } else if (pins[i].mode !== mode) fail(n, `ขา ${p} ถูกใช้สองแบบในไฟล์นี้`);
      return i;
    }
    const sig = (name) => { let i = sigs.findIndex((s) => s.name === name); if (i < 0) { i = sigs.length; sigs.push({ name, n: (g.sigDef(name) || { params: [] }).params.length }); } return i; };

    /* ---------- นิพจน์ ---------- */
    function C(v) { return { c: v === null ? NaN : f32(v) }; }
    function mk(op, ...a) {
      if (a.every((x) => x.c !== undefined)) { if (BIN[op]) return { c: bin(op, a[0].c, a[1].c) }; if (UNA[op]) return { c: una(op, a[0].c) }; if (op === 'ORN') return isNaN(a[0].c) ? a[1] : a[0]; }
      if (op === 'ORN' && !a[0].nul) return a[0];
      return { op, a, nul: op === 'ORN' ? a[1].nul : op === 'ISN' ? false : a.some((x) => x.nul || (x.c !== undefined && isNaN(x.c))) };
    }
    const LD = (s, nul) => ({ op: 'LD', im: [s], a: [], nul: !!nul });
    const isText = (v) => typeof v === 'string' && !(v.trim() !== '' && isFinite(v));
    const constOf = (n, q, v) => (q && q.kind === 'toggle' ? C(v ? 1 : 0) : isText(v) ? (v === '' ? C(0) : fail(n, `“${v}” เป็นข้อความ — บอร์ดคำนวณได้เฉพาะตัวเลข`)) : C(+v || 0));
    // ค่าของช่องหนึ่งในโหนด: จากเส้นที่ต่อเข้า หรือค่าที่พิมพ์ไว้
    function val(n, key, cx) {
      const q = n.pd.find((d) => d.key === key), src = n.s.vin.get(n.id + '|' + key), own = () => constOf(n, q, n.params[key]); if (!src) return own();
      let e = out(src.n, src.i, cx); const compute = n.d && n.d.compute && !(q && q.nullable);
      if (!compute) e = mk('ORN', e, own());
      if (q && q.kind === 'toggle') e = mk('HALF', e);
      else if (q && q.kind === 'range') e = mk('MIN', mk('MAX', e, C(q.minKey ? +n.params[q.minKey] : q.min)), C(q.maxKey ? +n.params[q.maxKey] : q.max));
      return e;
    }
    const conv = (e, t) => (t === 'int' ? mk('ROUND', e) : t === 'bool' ? mk('NZ', e) : e);
    const live = new Map();                              // โหนดที่ค่าเดินตามเวลา → คำสั่งในช่วง live (เรียงต้นทางก่อน)
    function out(n, i, cx) { const k = n.uid + ':' + i; if (cx.memo.has(k)) return cx.memo.get(k); if (cx.busy.has(k)) return fail(n, 'เส้นค่าต่อวนกลับมาหาตัวเอง'); cx.busy.add(k); const e = out0(n, i, cx); cx.busy.delete(k); cx.memo.set(k, e); return e; }
    const PI2 = Math.PI * 2;
    function out0(n, i, cx) {
      const v = (k) => val(n, k, cx), p = n.params;
      if (n.type === 'mc_in') { const m = n.s.m.ins[i]; return m ? conv(val(n.s.host, 'i_' + m.id, cx), m.type) : C(0); }
      if (isMac(n)) {
        const s = inner(n); if (!s) return C(0); const o = s.m.outs[i], src = s.outs[0]; if (!o || !src) return C(0);
        if (s.outs.length > 1) return LD(slot(n.uid + ':o' + i, 0));
        return conv(val(src, 'o_' + o.id, cx), o.type);
      }
      if (n.d && !window.SN_BOARDNODES.OK.has(n.type)) return fail(n, 'บอร์ดทำโหนดนี้ไม่ได้');
      switch (n.type) {
        case 'number': return C(+p.value || 0);
        case 'math': { const a = v('a'), b = v('b'), op = { add: 'ADD', sub: 'SUB', mul: 'MUL', div: 'DIV', pow: 'POW', min: 'MIN', max: 'MAX', mod: 'MOD' }[p.op], e = p.op === 'absdiff' ? mk('ABS', mk('SUB', a, b)) : mk(op || 'ADD', a, b); return p.otype === 'int' ? mk('ROUND', e) : e; }
        case 'compare': return mk({ eq: 'EQ', ne: 'NE', gt: 'GT', lt: 'LT', ge: 'GE', le: 'LE' }[p.op] || 'EQ', v('a'), v('b'));
        case 'logic': { const a = v('a'); return p.op === 'not' ? mk('NOT', a) : mk({ or: 'OR', xor: 'XOR' }[p.op] || 'AND', a, v('b')); }
        case 'select': { const c = v('cond'), a = v('a'), b = v('b'); return c.c !== undefined && !a.nul && !b.nul ? (c.c ? a : b) : { op: 'SEL', a: [c, a, b], nul: c.nul || a.nul || b.nul }; }
        case 'convert': { const x = v('x'); return { num: x, int: mk('ROUND', x), floor: mk('FLOOR', x), bool: mk('NZ', x), pct: mk('MUL', x, C(100)) }[p.to] || fail(n, 'บอร์ดแปลงเป็นประเภทนี้ไม่ได้'); }
        case 'func': {
          const x = v('x'), deg = () => mk('MUL', x, C(Math.PI / 180));
          return { sin: () => mk('SIN', deg()), cos: () => mk('COS', deg()), sqrt: () => mk('SQRT', x), abs: () => mk('ABS', x), inv: () => mk('DIV', C(1), x), neg: () => mk('NEG', x), log10: () => mk('MUL', mk('LN', mk('MAX', x, C(1e-12))), C(Math.LOG10E)), db2lin: () => mk('POW', C(10), mk('DIV', x, C(20))), lin2db: () => mk('MUL', mk('LN', mk('MAX', mk('ABS', x), C(1e-9))), C(20 * Math.LOG10E)), round: () => mk('ROUND', x) }[p.fn]?.() || mk('ABS', x);
        }
        case 'expr': { const e = formula(String(p.expr || '0'), { a: () => v('a'), b: () => v('b'), c: () => v('c') }); return !e ? fail(n, 'สูตรไม่ถูกต้อง') : p.otype === 'int' ? mk('ROUND', e) : e; }
        case 'map': {
          const span = (+p.i1 || 0) - (+p.i0 || 0) || 1, o0 = +p.o0 || 0, o1 = +p.o1 || 0, u = mk('SAT', mk('DIV', mk('SUB', v('x'), C(+p.i0 || 0)), C(span)));
          return p.log && o0 > 0 && o1 > 0 ? mk('MUL', mk('EXP', mk('MUL', u, C(Math.log(o1 / o0)))), C(o0)) : mk('ADD', mk('MUL', u, C(o1 - o0)), C(o0));
        }
        case 'hzmidi': {
          if (i === 2) return fail(n, 'ชื่อโน้ตเป็นข้อความ — ต่อลงบอร์ดไม่ได้');
          if (p.mode === 'name' && n.s.vin.get(n.id + '|name')) return fail(n, 'บอร์ดรับชื่อโน้ตจากเส้นไม่ได้ — พิมพ์ในช่องแทน');
          const hz = p.mode === 'hz', m = hz ? mk('ADD', C(69), mk('MUL', mk('LN', mk('DIV', mk('MAX', v('hz'), C(1e-6)), C(440))), C(12 * Math.LOG2E))) : p.mode === 'name' ? C(K.parseNote(p.name) ?? 69) : v('midi'), r = mk('ROUND', m);
          return i === 1 ? r : i === 3 ? mk('ROUND', mk('MUL', mk('SUB', m, r), C(100))) : hz ? v('hz') : mk('MUL', C(440), mk('POW', C(2), mk('DIV', mk('SUB', r, C(69)), C(12))));
        }
        case 'lfo': {
          const s = slot(n.uid + ':ph'); if (!live.has(n.uid)) { live.set(n.uid, null); const r = val(n, 'rate', ctx(false)); live.delete(n.uid); live.set(n.uid, () => { put([r]); E('LFO', s); }); }
          const x = LD(s), w = { sine: () => mk('SIN', mk('MUL', x, C(PI2))), tri: () => mk('SUB', C(1), mk('MUL', C(4), mk('ABS', mk('SUB', x, C(0.5))))), square: () => mk('SUB', mk('MUL', mk('LT', x, C(0.5)), C(2)), C(1)), saw: () => mk('SUB', mk('MUL', x, C(2)), C(1)) }[p.wave] || (() => C(0));
          return mk('ADD', v('center'), mk('MUL', v('depth'), w()));
        }
        case 'smooth': {
          const s = slot(n.uid + ':y', NaN);
          if (!live.has(n.uid)) { live.set(n.uid, null); const c2 = ctx(false), x = val(n, 'x', c2), sp = val(n, 'speed', c2); live.delete(n.uid); live.set(n.uid, () => { put([x, sp]); E('SMOOTH', s, p.mode === 'lin' ? 1 : 0); }); }
          return LD(s);
        }
        case 'getvar': { const o = varOf(n, p.name); return o ? LD(o.s) : C(0); }
        case 'getlocal': return LD(slot(`loc:${n.s.id}:${p.name}`, NaN), true);
        case 'random': case 'random2': {
          if (i === 1) return C(-1);
          const s = slot(n.uid + ':v'), roll = (c) => ({ op: n.type === 'random' ? 'RNDI' : 'RNDF', a: [val(n, 'lo', c), val(n, 'hi', c)], tee: s });
          if (!cx.roll) { if (!rolls.has(n.uid)) { rolls.set(n.uid, null); rolls.set(n.uid, roll(ctx(true))); } return LD(s); }
          return roll(cx);
        }
        case 'timer_state': return { op: 'TST', im: [timer(n), i], a: [] };
        case 'pin_get': return { op: 'PIN', im: [pin(n, p.pin, p.mode)], a: [] };
        case 'brd_time': return i ? { op: 'SEC', a: [] } : { op: 'MS', a: [] };
        case 'ee_get': { const e = { op: 'EEG', im: [clamp(Math.round(+p.slot || 0), 0, BD.SLOTS - 1)], a: [], nul: true }; return i ? { op: 'ISN', a: [e] } : mk('ORN', e, C(+p.def || 0)); }
        case 'gate': return LD(slot(n.uid + ':s', p.start ? 1 : 0));
        case 'flipflop': return LD(slot(n.uid + ':s'));
        case 'statemachine': return i ? LD(slot(n.uid + ':s', -1)) : fail(n, 'ชื่อสถานะเป็นข้อความ — ใช้ ◆ “ลำดับสถานะ” แทน');
        default: if (n.d && (n.d.vouts || []).length) return LD(slot(n.uid + ':v' + i)); return fail(n, 'บอร์ดอ่านค่าจากโหนดนี้ไม่ได้');
      }
    }
    const rolls = new Map();
    const ctx = (roll) => ({ roll, memo: new Map(), busy: new Set() });

    // สูตรที่พิมพ์เอง → นิพจน์ (ลำดับความสำคัญแบบเดียวกับในเว็บ: ^ ก่อน × ÷ % ก่อน + −)
    function formula(src, vars3) {
      const T = src.match(/\d*\.?\d+(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|\*\*|[-+*/%^(),]|\S/g) || []; let k = 0; const eat = (x) => (T[k] === x ? (k++, true) : false);
      const L10 = (x) => mk('MUL', mk('LN', x), C(Math.LOG10E)), F1 = { sin: 'SIN', cos: 'COS', tan: 'TAN', asin: 'ASIN', acos: 'ACOS', atan: 'ATAN', sqrt: 'SQRT', abs: 'ABS', log: 'LN', exp: 'EXP', floor: 'FLOOR', round: 'ROUND', ceil: 'CEIL', sign: 'SIGN' };
      const sum = () => { let e = prod(); for (;;) { if (eat('+')) e = mk('ADD', e, prod()); else if (eat('-')) e = mk('SUB', e, prod()); else return e; } };
      const prod = () => { let e = neg(); for (;;) { if (eat('*')) e = mk('MUL', e, neg()); else if (eat('/')) e = mk('DIV', e, neg()); else if (eat('%')) e = mk('MOD', e, neg()); else return e; } };
      const neg = () => (eat('-') ? mk('NEG', neg()) : eat('+') ? neg() : pow());
      const pow = () => { const a = atom(); return eat('^') || eat('**') ? mk('POW', a, neg()) : a; };
      const atom = () => {
        if (eat('(')) { const e = sum(); if (!eat(')')) throw 0; return e; }
        const t = T[k++]; if (t === undefined) throw 0; if (/^[\d.]/.test(t)) return C(+t);
        if (vars3[t]) return vars3[t](); if (t === 't') return { op: 'SEC', a: [] }; if (t === 'pi') return C(Math.PI); if (t === 'e') return C(Math.E);
        if (!/^[a-z]/.test(t) || !eat('(')) throw 0; const a = []; if (!eat(')')) { do a.push(sum()); while (eat(',')); if (!eat(')')) throw 0; }
        if (F1[t] && a.length) return mk(F1[t], a[0]); if (t === 'log10' && a.length) return L10(a[0]); if (t === 'pow' && a.length > 1) return mk('POW', a[0], a[1]); if ((t === 'min' || t === 'max') && a.length) return a.reduce((x, y) => mk(t.toUpperCase(), x, y)); throw 0;
      };
      try { const e = sum(); return k === T.length ? e : null; } catch (x) { return null; }
    }

    /* ---------- เขียนคำสั่ง ---------- */
    let code = [], depth = 0, maxDepth = 0, temps = 0;
    const label = () => ({ at: -1 }), here = (l) => { l.at = code.length; };
    const u16 = (l) => [{ l, hi: 0 }, { l, hi: 1 }];
    function E(op, ...im) { const o = OPS[op]; code.push(o[0]); im.forEach((x) => { if (x && typeof x === 'object') code.push(...u16(x)); else code.push(x & 255); }); depth += o[2]; maxDepth = Math.max(maxDepth, depth); }
    const fb = new DataView(new ArrayBuffer(4));
    function num(v) { if (Number.isInteger(v) && !Object.is(v, -0)) { if (v >= -128 && v < 128) return E('C8', v); if (v >= -32768 && v < 32768) return E('C16', v & 255, v >> 8); } fb.setFloat32(0, v, true); E('CF', fb.getUint8(0), fb.getUint8(1), fb.getUint8(2), fb.getUint8(3)); }
    // เขียนนิพจน์ชุดหนึ่งลงสแตก · ค่าที่ใช้ซ้ำในชุดเดียวกันคิดครั้งเดียวแล้วพักไว้
    function put(list) {
      const uses = new Map(), done = new Map(); let t = 0;
      const count = (e) => { if (e.c !== undefined || e.op === 'LD') return; const k = (uses.get(e) || 0) + 1; uses.set(e, k); if (k === 1) e.a.forEach(count); };
      const go = (e) => {
        if (e.c !== undefined) return num(e.c); if (e.op === 'LD') return E('LD', e.im[0]);
        if (done.has(e)) return E('LD', done.get(e));
        e.a.forEach(go); E(e.op, ...(e.im || [])); let s = e.tee;
        if (uses.get(e) > 1) { if (s === undefined) { s = slot('tmp' + t++); temps = Math.max(temps, t); } done.set(e, s); }
        if (s !== undefined) { E('ST', s); E('LD', s); }
      };
      list.forEach(count); list.forEach(go);
    }

    /* ---------- เส้นดำเนินการ ---------- */
    const used = new Set();                              // จุดออก ◆ ที่มีเส้นต่อ (โหนด:ลำดับ)
    const markUsed = (s) => { s.vin.forEach((c) => used.add(c.n.uid + ':' + c.i)); s.nodes.forEach((n) => { if (isMac(n)) { const x = inner(n); if (x) markUsed(x); } }); };
    markUsed(root);
    // ปลายทางจริงของจุดออก ▶ (ทะลุจุดเข้า/จุดออกของจุดเชื่อมผสม)
    function targets(n, k, deep = 0) {
      const r = []; if (deep > 12) return r;
      (n.s.xout.get(n.id + '|' + k) || []).forEach(({ n: B, i }) => {
        if (isMac(B)) { const s = inner(B); if (s) s.ins.forEach((x) => r.push(...targets(x, 0, deep + 1))); }
        else if (B.type === 'mc_out') {
          const H = B.s.host; if (!H) return; const m = B.s.m; if (B.s.outs.length > 1 && m.outs.length) r.push({ n: B, i: 0, latch: true });
          if (m.xouts.length) r.push(...targets(H, Math.max(0, m.xouts.findIndex((x) => x.id === B.params.which)), deep + 1));
        } else r.push({ n: B, i });
      });
      return r;
    }
    const refs = new Map(), blocks = new Map(), todo = [];
    const keyOf = (t) => t.n.uid + '|' + t.i;
    // นับว่าแต่ละโหนดถูกเรียกจากกี่ที่ → ที่เดียว = เขียนแทรกตรงนั้นเลย
    const reach = new Set();
    function scan(n, outs) { for (let k = 0; k < outs; k++) targets(n, k).forEach((t) => { const id = keyOf(t); refs.set(id, (refs.get(id) || 0) + 1); if (!reach.has(id)) { reach.add(id); scan(t.n, outsOf(t.n)); } }); }
    const outsOf = (n) => (n.type === 'multi' ? 1 + (n.params.cases || []).length : n.type === 'statemachine' ? 2 * states(n).length : n.d && n.d.exec ? n.d.exec.outs.length : 0);
    const states = (n) => String(n.params.states || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);
    const blockOf = (t) => { const id = keyOf(t); if (!blocks.has(id)) { const l = label(); blocks.set(id, l); todo.push(() => { here(l); node(t, true); }); } return blocks.get(id); };
    // ส่งงานออกทาง k · tail = จบบล็อกหลังจากนี้
    function fire(n, k, tail) {
      const T = targets(n, k);
      T.forEach((t, i) => { const last = tail && i === T.length - 1; if (refs.get(keyOf(t)) === 1) node(t, last); else E(last ? 'JMP' : 'CALL', blockOf(t)); });
      if (tail && !T.length) E('END');
    }
    const any = (n, k) => targets(n, k).length > 0;
    // แยกสองทาง: กระโดดไป other ถ้าไม่เข้าทางแรก
    function fork(jump, first, other, tail) { const l = label(), end = label(); jump(l); first(tail); if (!tail) E('JMP', end); here(l); other(tail); if (!tail) here(end); }
    function node(t, tail) {
      const n = t.n, p = n.params, cx = ctx(true), v = (k) => val(n, k, cx), next = (k = 0) => fire(n, k, tail), stop = () => { if (tail) E('END'); };
      if (t.latch) { const m = n.s.m; put(m.outs.map((o) => conv(val(n, 'o_' + o.id, cx), o.type))); for (let i = m.outs.length - 1; i >= 0; i--) E('ST', slot(n.s.host.uid + ':o' + i, 0)); return stop(); }
      if (!window.SN_BOARDNODES.OK.has(n.type)) { fail(n, 'บอร์ดทำโหนดนี้ไม่ได้'); return stop(); }
      switch (n.type) {
        case 'branch': put([v('cond')]); return fork((l) => E('JZ', l), (q) => fire(n, 0, q), (q) => fire(n, 1, q), tail);
        case 'multi': {
          const cs = (p.cases || []).map((c) => (isText(c) ? (fail(n, `สาขา “${c}” เป็นข้อความ — บอร์ดเทียบได้เฉพาะตัวเลข`), 0) : +c)), L = cs.map(label), end = label();
          put([v('x')]); cs.forEach((c, i) => { num(c); E(p.mode === 'lt' ? 'CASLT' : 'CASE', L[i]); }); E('POP'); const d0 = depth;
          fire(n, 0, tail); if (!tail) E('JMP', end);
          cs.forEach((c, i) => { depth = d0; here(L[i]); fire(n, i + 1, tail); if (!tail) E('JMP', end); }); here(end); return;
        }
        case 'seq': fire(n, 0, false); fire(n, 1, false); return next(2);
        case 'loop': { const a = slot(n.uid + ':v0'), b = slot(n.uid + ':e'), L = label(), D = label(); put([v('from'), v('to')]); E('LOOP', a, b, D); here(L); fire(n, 0, false); E('NEXT', a, b, L); here(D); return next(1); }
        case 'wait': { put([v('sec')]); if (!any(n, 0)) { E('POP'); return stop(); } const l = label(); E('LATER', l); todo.push(() => { here(l); fire(n, 0, true); }); return stop(); }
        case 'cooldown': put([v('sec')]);
          if (p.mode === 'debounce') { const l = label(); E('DEB', l); todo.push(() => { here(l); fire(n, 0, true); }); return stop(); }
          return fork((l) => E('COOL', tm(n), l), (q) => fire(n, 0, q), (q) => fire(n, 1, q), tail);
        case 'flipflop': { const s = slot(n.uid + ':s'); put([mk('NOT', LD(s))]); E('ST', s); E('LD', s); return fork((l) => E('JZ', l), (q) => fire(n, 0, q), (q) => fire(n, 1, q), tail); }
        case 'gate': {
          const s = slot(n.uid + ':s', p.start ? 1 : 0); if (t.i === 0) { E('LD', s); return fork((l) => E('JZ', l), (q) => fire(n, 0, q), (q) => fire(n, 1, q), tail); }
          put([t.i === 1 ? C(1) : t.i === 2 ? C(0) : mk('NOT', LD(s))]); E('ST', s); return stop();
        }
        case 'statemachine': {
          const list = states(n), s = slot(n.uid + ':s', -1), old = slot(n.uid + ':old', -1); let k = 0; if (!list.length) return stop();
          if (t.i === 0) { if (n.s.vin.get(n.id + '|to')) { fail(n, 'บอร์ดรับชื่อสถานะจากเส้นไม่ได้ — พิมพ์ในช่องแทน'); return stop(); } k = list.indexOf(String(p.to).trim()); if (k < 0) { fail(n, `ไม่มีสถานะ “${p.to}”`); return stop(); } }
          const go = label(), end = label(), out1 = label(); put([mk('EQ', LD(s), C(k))]); E('JZ', go); if (tail) E('END'); else E('JMP', end);
          here(go); E('LD', s); E('ST', old); num(k); E('ST', s);
          list.forEach((x, j) => { if (j === k || !any(n, 2 * j + 1)) return; const no = label(); put([mk('EQ', LD(old), C(j))]); E('JZ', no); fire(n, 2 * j + 1, false); E('JMP', out1); here(no); });
          here(out1); fire(n, 2 * k, tail); if (!tail) here(end); return;
        }
        case 'setvar': { const o = varOf(n, p.name); if (!o) return stop(); put([v('value')]); E('SETV', o.s, vFlag(o.v) | (p.fire && heard(p.name) ? 4 : 0)); return next(); }
        case 'addvar': { const o = varOf(n, p.name); if (!o) return stop(); if (o.v.type === 'bool') { fail(n, 'เพิ่มค่าให้ตัวแปรจริง/เท็จไม่ได้'); return stop(); } put([v('by')]); E('ADDV', o.s, vFlag(o.v) | (heard(p.name) ? 4 : 0)); return next(); }
        case 'setlocal': put([v('value')]); E('ST', slot(`loc:${n.s.id}:${p.name}`, NaN)); return next();
        case 'pin_out': put([v('val')]); E('PINW', pin(n, p.pin, p.mode)); return next();
        case 'ee_put': put([v('val')]); E('EEP', clamp(Math.round(+p.slot || 0), 0, BD.SLOTS - 1)); return next();
        case 'serial_print': {
          let s = String(p.text); const a = [];
          for (const k of ['x', 'y']) { if (!s.includes(`{${k}}`)) continue; const w = n.s.vin.get(n.id + '|' + k), raw = p[k]; if (!w) s = s.split(`{${k}}`).join(isText(raw) ? raw : numText(f32(+raw || 0))); else { a.push(v(k)); s = s.split(`{${k}}`).join(String.fromCharCode(a.length)); } }
          const b = new TextEncoder().encode(s); if (b.length > 120) { fail(n, 'ข้อความยาวเกินไปสำหรับบอร์ด'); return stop(); }
          put(a); E('PRINT', a.length, b.length, ...b); depth -= a.length; return next();
        }
        case 'signal': {
          const d = g.sigDef(p.name); if (!d) { fail(n, 'ยังไม่ได้เลือกสัญญาณ'); return stop(); }
          const i = sig(p.name); put(d.params.map((q, j) => conv(v('p' + j), q.type))); E('SIG', i, d.params.length | (sigHeard(p.name) ? 128 : 0)); depth -= d.params.length; return next();
        }
        case 'timer_start': put([v('list'), v('loop')]); E('TSTART', timer(n)); return next();
        case 'timer_ctl': E('TCTL', timer(n), Math.max(0, ['stop', 'pause', 'resume', 'toggle'].indexOf(p.mode))); return next();
        case 'pulse_in': {
          const a = pin(n, p.pin, 'r'), b = p.trig ? pin(n, p.trig, 'g') : 255, us = slot(n.uid + ':v0'); E('PULSE', a, b, p.lvl !== '0' ? 1 : 0, clamp(Math.round(+p.to) || 30, 1, 200)); E('ST', us);
          if (used.has(n.uid + ':1')) { put([mk('DIV', mk('ROUND', mk('DIV', LD(us), C(5.8))), C(10))]); E('ST', slot(n.uid + ':v1')); }
          E('LD', us); return fork((l) => E('JZ', l), (q) => fire(n, 0, q), (q) => fire(n, 1, q), tail);
        }
        default: fail(n, 'บอร์ดทำโหนดนี้ไม่ได้'); return stop();
      }
    }

    /* ---------- อีเวนต์ ---------- */
    const top = [...root.nodes.values()], ev = (type) => top.filter((n) => n.type === type && [...Array(outsOf(n)).keys()].some((k) => any(n, k)));
    const heard = (name) => ev('ev_var').some((n) => !n.params.name || n.params.name === name), sigHeard = (name) => ev('ev_signal').some((n) => n.params.name === name);
    top.filter((n) => n.d && n.d.cat === 'event').forEach((n) => scan(n, outsOf(n)));
    const events = [];
    // ค่าที่มากับอีเวนต์อยู่บนสแตกแล้ว → เก็บลงช่องที่มีคนใช้ ที่เหลือทิ้ง
    const on = (n, kind, key, cnt, body) => { const l = label(); events.push([kind, key, l]); here(l); depth = cnt; maxDepth = Math.max(maxDepth, cnt); for (let i = cnt - 1; i >= 0; i--) { if (used.has(n.uid + ':' + i)) E('ST', slot(n.uid + ':v' + i)); else E('POP'); } body(); };
    const poll = label(), liveL = label(), init = label();
    ev('ev_start').forEach((n) => on(n, 0, 0, 0, () => fire(n, 0, true)));
    ev('ev_pin').forEach((n) => { if (n.params.mode !== 'a' && (any(n, 1) || any(n, 2))) used.add(n.uid + ':0'); on(n, 1, pin(n, n.params.pin, n.params.mode), 1, () => {
      if (n.params.mode === 'a' || (!any(n, 1) && !any(n, 2))) return fire(n, 0, true); fire(n, 0, false);
      E('LD', slot(n.uid + ':v0')); fork((l) => E('JZ', l), (q) => fire(n, 1, q), (q) => fire(n, 2, q), true);
    }); });
    ev('ev_var').forEach((n) => { const o = n.params.name ? varOf(n, n.params.name) : null; if (n.params.name && !o) return; on(n, 2, o ? o.s : 255, 2, () => fire(n, 0, true)); });
    ev('ev_signal').forEach((n) => { if (!g.sigDef(n.params.name)) { fail(n, 'ยังไม่ได้เลือกสัญญาณ'); return; } const i = sig(n.params.name); on(n, 3, i, sigs[i].n, () => fire(n, 0, true)); });
    ev('ev_timer').forEach((n) => on(n, 4, timer(n), 3, () => { fire(n, 0, false); if (!any(n, 1)) return E('END'); E('TDONE'); fork((l) => E('JZ', l), (q) => fire(n, 1, q), () => E('END'), true); }));
    here(poll);
    top.filter((n) => n.type === 'ev_tick' || n.type === 'ev_cross').filter((n) => ev(n.type).includes(n)).forEach((n) => {
      const cx = ctx(false), no = label(); depth = 0;
      if (n.type === 'ev_tick') { put([val(n, 'sec', cx)]); E('TICK', tm(n), used.has(n.uid + ':0') ? slot(n.uid + ':v0') : 255, no); fire(n, 0, false); here(no); }
      else { const dn = label(); put([val(n, 'x', cx), val(n, 'th', cx), C(Math.abs(+n.params.hys || 0) / 2)]); E('CROSS', slot(n.uid + ':s'), no, dn); fire(n, 0, false); E('JMP', no); here(dn); fire(n, 1, false); here(no); }
    });
    E('END');
    while (todo.length) { depth = 0; todo.shift()(); }
    here(liveL); depth = 0; for (const f of live.values()) if (f) f(); E('END');
    here(init); depth = 0; [...rolls.values()].forEach((e) => { if (e) { put([e]); E('POP'); } });
    const seeds = initV.slice(); seeds.forEach(([s, v]) => { num(v); E('ST', s); }); E('END');

    /* ---------- ตรวจขนาดและขา ---------- */
    const all = Object.fromEntries(pins.map((x) => [x.p, x.mode])); pins.forEach((x) => { const e = BD.pinError(g.type, x.p, x.mode, all); if (e) fail(x.n, e); });
    const over = (have, max, what) => { if (have > max) fail(null, `${what}มากเกินไปสำหรับบอร์ด (${have} จาก ${max})`); };
    over(nSlot, LIM.slots, 'ตัวแปรและค่าที่ต้องจำ'); over(tms.size, LIM.tm, 'โหนดจับเวลา'); over(named.size, LIM.named, 'ตัวจับเวลาที่ตั้งชื่อ'); over(pins.length, LIM.pins, 'ขา'); over(maxDepth, LIM.stack, 'สูตรซ้อนกัน'); over(events.length, 60, 'อีเวนต์');
    const base = 11 + pins.length * 2 + events.length * 4, bytes = [nSlot, tms.size, named.size, pins.length, events.length]; const w = (l) => { const a = base + l.at; bytes.push(a & 255, a >> 8); };
    w(init); w(liveL); w(poll); pins.forEach((x) => bytes.push(+x.p.slice(1) | (x.p[0] === 'A' ? 64 : 0), x.mode.charCodeAt(0))); events.forEach(([k, key, l]) => { bytes.push(k, key); w(l); });
    code.forEach((b) => { if (typeof b === 'object') { const a = base + b.l.at; bytes.push(b.hi ? a >> 8 : a & 255); } else bytes.push(b); });
    const room = BD.ROOM[g.type] || BD.ROOM.other; if (bytes.length > room) fail(null, `กราฟใหญ่เกินบอร์ดนี้ (${bytes.length} จาก ${room} ไบต์)`);
    const u = Uint8Array.from(bytes); return { bytes: u, crc: crc16(u), sigs, pins: all, errors, empty: !events.length && !ev('ev_tick').length && !ev('ev_cross').length };
  }

  /* =====================================================================
   *  ตัวรัน (ใช้กับบอร์ดจำลอง) · io: now() ms · read(i) · write(i, v) · print(s) · signal(id, vals) · eeGet(i) · eePut(i, v) · pulse(i, trig, lvl, ms) · error(code)
   * ===================================================================== */
  const pinsOf = (img) => Array.from({ length: img[3] }, (_, i) => ({ p: (img[11 + i * 2] & 64 ? 'A' : 'D') + (img[11 + i * 2] & 63), mode: String.fromCharCode(img[12 + i * 2]) }));
  function VM(img, io) {
    const D = new DataView(img.buffer, img.byteOffset, img.length), b = (a) => img[a], w = (a) => D.getUint16(a, true);
    const S = new Float32Array(LIM.slots), TM = new Float64Array(LIM.tm).fill(-1), N = Array.from({ length: LIM.named }, () => ({ on: false, paused: false, loop: false, sec: 0, at: 0, left: 0, round: 0 }));
    let late = [], Q = [], V = [], dt = 0, last = 0, t0 = 0, done = 0, nP = b(3), nE = b(4), evAt = 11 + nP * 2, bad = 0;
    const ms = () => Math.floor(io.now() - t0);
    const err = (c) => { if (bad !== c) { bad = c; io.error && io.error(c); } };
    const post = (kind, key, vals) => { if (Q.reduce((s, e) => s + 1 + e.vals.length, 0) + 1 + vals.length > LIM.queue) { err(3); return; } Q.push({ kind, key, vals: vals.map(f32) }); };
    function run(pc, vals = []) {
      V = vals.map(f32); const R = []; let steps = 0; const pop = () => V.pop(), push = (v) => V.push(f32(v));
      for (;;) {
        if (++steps > LIM.steps) return err(1);
        const op = NAME[b(pc)], o = OPS[op]; let im = pc + 1; pc = im + (op === 'PRINT' ? 2 + b(im + 1) : o[1]);
        if (BIN[op]) { const y = pop(), x = pop(); push(bin(op, x, y)); continue; } if (UNA[op]) { push(una(op, pop())); continue; }
        switch (op) {
          case 'END': if (!R.length) return; pc = R.pop(); break;
          case 'C8': push(D.getInt8(im)); break; case 'C16': push(D.getInt16(im, true)); break; case 'CF': push(D.getFloat32(im, true)); break;
          case 'LD': push(S[b(im)]); break; case 'ST': S[b(im)] = pop(); break; case 'POP': pop(); break;
          case 'ORN': { const d = pop(), x = pop(); push(isNaN(x) ? d : x); break; } case 'ISN': push(isNaN(pop()) ? 0 : 1); break;
          case 'SEL': { const y = pop(), x = pop(), c = pop(); push(isNaN(c) || isNaN(x) || isNaN(y) ? NaN : c ? x : y); break; }
          case 'MS': push(ms()); break; case 'SEC': push(ms() / 1000); break; case 'PIN': push(io.read(b(im))); break;
          case 'RNDI': { const y = pop(), x = pop(), lo = Math.ceil(Math.min(x, y)), hi = Math.floor(Math.max(x, y)); push(lo + Math.floor(Math.random() * (hi - lo + 1))); break; }
          case 'RNDF': { const y = pop(), x = pop(); push(x + Math.random() * (y - x)); break; }
          case 'EEG': { const v = io.eeGet(b(im)); push(v == null ? NaN : v); break; } case 'EEP': io.eePut(b(im), pop()); break;
          case 'TST': { const t = N[b(im)], k = b(im + 1); push(!t.on ? (k === 1 ? -1 : 0) : k === 0 ? (t.paused ? 0 : 1) : k === 1 ? 0 : k === 2 ? t.round : Math.max(0, (t.paused ? t.left : t.at - ms()) / 1000)); break; }
          case 'TDONE': push(done); break;
          case 'JMP': pc = w(im); break; case 'JZ': { const c = pop(); if (!c || isNaN(c)) pc = w(im); break; }
          case 'CALL': if (R.length >= LIM.calls) return err(2); R.push(pc); pc = w(im); break;
          case 'SETV': case 'ADDV': {
            const s = b(im), f = b(im + 1); let v = pop(); if (op === 'ADDV') v = (isNaN(v) ? 0 : v) + S[s]; if (isNaN(v)) break; v = f & 1 ? rnd(v) : f & 2 ? +!!v : v; v = f32(v);
            if (S[s] !== v) { if (f & 4) post(2, s, [S[s], v]); S[s] = v; } break;
          }
          case 'PINW': io.write(b(im), pop()); break;
          case 'PRINT': { const n = b(im), L = b(im + 1), a = []; for (let i = 0; i < n; i++) a.unshift(pop()); const txt = new TextDecoder().decode(img.slice(im + 2, im + 2 + L)); io.print(txt.replace(/[\x01\x02]/g, (c) => numText(a[c.charCodeAt(0) - 1]))); break; }
          case 'SIG': { const id = b(im), f = b(im + 1), a = []; for (let i = 0; i < (f & 15); i++) a.unshift(pop()); io.signal(id, a); if (f & 128) post(3, id, a); break; }
          case 'LATER': case 'DEB': { const s = pop(), a = w(im); if (op === 'DEB') late = late.filter((x) => x.a !== a); if (late.length >= LIM.late) { err(3); break; } late.push({ at: ms() + Math.max(0, s || 0) * 1000, a }); break; }
          case 'COOL': { const s = Math.max(0, pop() || 0) * 1000, i = b(im), t = ms(); if (TM[i] >= 0 && t - TM[i] < s) pc = w(im + 1); else TM[i] = t; break; }
          case 'TICK': { const s = Math.max(0.02, pop() || 1) * 1000, i = b(im), k = b(im + 1), t = ms(); if (TM[i] < 0) TM[i] = t + s; if (t < TM[i]) { pc = w(im + 2); break; } TM[i] = Math.max(TM[i] + s, t); if (k !== 255) S[k]++; break; }
          case 'CROSS': { const h = pop(), th = pop(), x = pop(), i = b(im), s = x > th + h ? 1 : x < th - h ? -1 : S[i]; if (!s || s === S[i]) pc = w(im + 1); else { S[i] = s; if (s < 0) pc = w(im + 3); } break; }
          case 'LOOP': { const y = rnd(pop()), x = rnd(pop()), e = Math.min(y, x + 499); if (!(x <= e)) pc = w(im + 2); else { S[b(im)] = x; S[b(im + 1)] = e; } break; }
          case 'NEXT': if (S[b(im)] < S[b(im + 1)]) { S[b(im)]++; pc = w(im + 2); } break;
          case 'CASE': case 'CASLT': { const c = pop(), x = V[V.length - 1]; if (op === 'CASE' ? same(x, c) : x < c) { pop(); pc = w(im); } break; }
          case 'TSTART': { const l = pop(), s = pop(), t = N[b(im)]; if (s > 0) Object.assign(t, { on: true, paused: false, loop: !!l, sec: s, at: ms() + s * 1000, round: 1 }); break; }
          case 'TCTL': { const t = N[b(im)]; let m = b(im + 1); if (!t.on) break; if (m === 3) m = t.paused ? 2 : 1; if (m === 0) t.on = false; else if (m === 1 && !t.paused) { t.paused = true; t.left = t.at - ms(); } else if (m === 2 && t.paused) { t.paused = false; t.at = ms() + t.left; } break; }
          case 'PULSE': push(io.pulse(b(im), b(im + 1), b(im + 2), b(im + 3))); break;
          case 'LFO': { const r = pop(), i = b(im); S[i] = (S[i] + dt * (r || 0)) % 1; break; }
          case 'SMOOTH': { const sp = Math.max(0, pop()), x = pop(), i = b(im), h = Math.min(0.5, dt); if (isNaN(x)) break; if (isNaN(S[i])) S[i] = x; if (b(im + 1)) { const st = sp * h, d = x - S[i]; S[i] = Math.abs(d) <= st ? x : S[i] + Math.sign(d) * st; } else S[i] += (x - S[i]) * (1 - Math.exp(-sp * h)); break; }
          default: return err(5);
        }
      }
    }
    const fireEv = (kind, key, vals) => { for (let i = 0; i < nE; i++) { const a = evAt + i * 4; if (b(a) === kind && (b(a + 1) === key || (kind === 2 && b(a + 1) === 255))) run(w(a + 2), vals); } };
    return {
      pins: pinsOf(img),
      pin: (i, v) => post(1, i, [v]), signal: (id, vals) => post(3, id, vals),
      start() { t0 = io.now(); last = 0; run(w(5)); run(w(7)); fireEv(0, 0, []); },
      frame() {
        const t = ms(); dt = (t - last) / 1000; last = t; run(w(7)); run(w(9));
        const due = late.filter((x) => x.at <= t); late = late.filter((x) => x.at > t); due.forEach((x) => run(x.a));
        N.forEach((T, i) => { if (!T.on || T.paused || t < T.at) return; const r = T.round, s = T.sec; done = T.loop ? 0 : 1; if (T.loop) { T.round++; T.at += s * 1000; if (T.at < t - 1000) T.at = t + s * 1000; } else T.on = false; fireEv(4, i, [0, r, s]); });
        for (let g = 0; Q.length && g < 60; g++) { const e = Q.shift(); fireEv(e.kind, e.key, e.vals); }
      },
      slots: S,
    };
  }

  window.SN_BOARDVM = { OPS, LIM, FRAME, pinsOf, compile, VM, crc16, numText };
})();
