/* SoundNode — จุดเชื่อมการคำนวณ (สีฟ้า)
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* ---------------- จุดเชื่อมการคำนวณ (สีฟ้า) ---------------- */
  DEFS.number = {
    title: 'ตัวเลข', cat: 'calc',
    desc: 'ค่าคงที่ ปรับได้ด้วยแถบเลื่อน',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [
      { key: 'value', label: 'ค่า', kind: 'range', minKey: 'lo', maxKey: 'hi', step: 0.01, def: 1 },
      { key: 'lo', label: 'ต่ำสุด', kind: 'num', def: 0 },
      { key: 'hi', label: 'สูงสุด', kind: 'num', def: 10 },
    ],
    compute(n) { return [+n.pe.value]; },
  };

  const OPS = {
    add: ['A + B', (a, b) => a + b], sub: ['A − B', (a, b) => a - b], mul: ['A × B', (a, b) => a * b],
    div: ['A ÷ B', (a, b) => (b ? a / b : 0)], pow: ['A ^ B', (a, b) => Math.pow(a, b)],
    absdiff: ['|A − B|', (a, b) => Math.abs(a - b)], min: ['ค่าน้อย(A,B)', Math.min], max: ['ค่ามาก(A,B)', Math.max],
    mod: ['A mod B', (a, b) => (b ? a % b : 0)],
  };
  DEFS.math = {
    title: 'คำนวณ', cat: 'calc',
    desc: 'บวก ลบ คูณ หาร ยกกำลัง ผลต่าง',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'op', label: 'ตัวดำเนินการ', kind: 'select', def: 'add', options: Object.entries(OPS).map(([k, v]) => [k, v[0]]) },
      { key: 'a', label: 'A', kind: 'num', def: 0, port: true },
      { key: 'b', label: 'B', kind: 'num', def: 0, port: true },
    ],
    compute(n) { return [(OPS[n.pe.op] || OPS.add)[1](+n.pe.a, +n.pe.b)]; },
    readout(n) { return `${(OPS[n.pe.op] || OPS.add)[0]} <b>=</b> ${fmtV(n.vout[0])}`; },
  };

  // ตัวเลขทั้งคู่ → เทียบตัวเลข · มีข้อความ → เทียบตามข้อความ (เท่ากัน / เรียงตามตัวอักษร)
  const ord = (a, b) => { a = val(a); b = val(b); return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'th'); };
  const CMP = {
    eq: ['A = B (เท่ากันหรือไม่)', (a, b) => same(a, b)], ne: ['A ≠ B', (a, b) => !same(a, b)],
    gt: ['A > B', (a, b) => ord(a, b) > 0], lt: ['A < B', (a, b) => ord(a, b) < 0], ge: ['A ≥ B', (a, b) => ord(a, b) >= 0], le: ['A ≤ B', (a, b) => ord(a, b) <= 0],
  };
  DEFS.compare = {
    title: 'เปรียบเทียบ', cat: 'calc',
    desc: 'เทียบ A กับ B (ตัวเลขหรือข้อความ) ได้ จริง (1) หรือ เท็จ (0) — ใช้ต่อเข้า “สองสาขา”',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'a', label: 'ป้อนค่า 1', kind: 'anyval', def: 0, port: true, anyval: true },
      { key: 'op', label: 'เงื่อนไข', kind: 'select', def: 'eq', options: Object.entries(CMP).map(([k, v]) => [k, v[0]]) },
      { key: 'b', label: 'ป้อนค่า 2', kind: 'anyval', def: 0, port: true, anyval: true },
    ],
    compute(n) { return [(CMP[n.pe.op] || CMP.eq)[1](n.pe.a, n.pe.b) ? 1 : 0]; },
    readout(n) { return `${(CMP[n.pe.op] || CMP.eq)[0].split(' (')[0]} → ${n.vout[0] ? '<b class="yes">จริง</b>' : '<b class="no">เท็จ</b>'}`; },
  };

  const LOG = {
    and: ['A และ B', (a, b) => a && b], or: ['A หรือ B', (a, b) => a || b], xor: ['อย่างใดอย่างหนึ่ง', (a, b) => a !== b],
    not: ['ไม่ใช่ A', (a) => !a],
  };
  DEFS.logic = {
    title: 'ตรรกะ', cat: 'calc',
    desc: 'และ / หรือ / ไม่ใช่ (ค่า ≠ 0 คือจริง)',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'op', label: 'ตัวดำเนินการ', kind: 'select', def: 'and', options: Object.entries(LOG).map(([k, v]) => [k, v[0]]) },
      { key: 'a', label: 'A', kind: 'num', def: 1, port: true },
      { key: 'b', label: 'B', kind: 'num', def: 0, port: true },
    ],
    compute(n) { return [(LOG[n.pe.op] || LOG.and)[1](+n.pe.a !== 0, +n.pe.b !== 0) ? 1 : 0]; },
    readout(n) { return `<b>=</b> ${n.vout[0] ? 'จริง (1)' : 'เท็จ (0)'}`; },
  };

  DEFS.select = {
    title: 'เลือกค่า', cat: 'calc',
    desc: 'ถ้าเงื่อนไขจริงได้ค่า A ไม่เช่นนั้นได้ค่า B',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'cond', label: 'เงื่อนไข', kind: 'toggle', def: true, port: true, labels: ['จริง', 'เท็จ'] },
      { key: 'a', label: 'ค่าถ้าจริง', kind: 'num', def: 1, port: true },
      { key: 'b', label: 'ค่าถ้าเท็จ', kind: 'num', def: 0, port: true },
    ],
    compute(n) { return [n.pe.cond ? +n.pe.a : +n.pe.b]; },
    readout(n) { return `<b>=</b> ${fmtV(n.vout[0])}`; },
  };

  /* แปลงประเภทข้อมูล — พอร์ตต่างประเภทต่อกันตรง ๆ ไม่ได้ ต้องผ่านโหนดนี้ (ลากต่อต่างประเภท แอปแทรกโหนดนี้ให้เอง)
   * [ชื่อ, ประเภทผลลัพธ์, ฟังก์ชันแปลง] */
  const num = (v) => toType(v, 'num');
  const CONV = {
    num: ['ทศนิยม', 'num', (v) => toType(v, 'num')],
    int: ['จำนวนเต็ม (ปัดเศษ)', 'int', (v) => toType(v, 'int')],
    floor: ['จำนวนเต็ม (ปัดลง)', 'int', (v) => Math.floor(num(v))],
    bool: ['จริง/เท็จ (≠ 0 คือจริง)', 'bool', (v) => toType(v, 'bool')],
    str: ['สตริง', 'str', (v) => toType(v, 'str')],
    file: ['ตำแหน่งไฟล์', 'file', (v) => toType(v, 'file')],
    list_num: ['รายการทศนิยม', 'list_num', (v) => toType(v, 'list_num')],
    list_int: ['รายการจำนวนเต็ม', 'list_int', (v) => toType(v, 'list_int')],
    list_str: ['รายการสตริง', 'list_str', (v) => toType(v, 'list_str')],
    list_file: ['รายการตำแหน่งไฟล์', 'list_file', (v) => toType(v, 'list_file')],
    pct: ['ทศนิยม: เปอร์เซ็นต์ (×100)', 'num', (v) => num(v) * 100],
    db: ['ทศนิยม: dB → เท่า', 'num', (v) => Math.pow(10, num(v) / 20)],
    lin: ['ทศนิยม: เท่า → dB', 'num', (v) => 20 * Math.log10(Math.max(1e-9, Math.abs(num(v))))],
  };
  DEFS.convert = {
    title: 'แปลงประเภทข้อมูล', cat: 'calc',
    desc: 'แปลงค่าจากประเภทหนึ่งเป็นอีกประเภท เช่น ทศนิยม → จำนวนเต็ม, ตัวเลข → สตริง, สตริง → ตำแหน่งไฟล์, ค่าเดียว → รายการ',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'], rebuildOn: ['to'],
    vtypes: (n) => [(CONV[n.params.to] || CONV.int)[1]],
    params: [
      { key: 'x', label: 'ป้อนค่า', kind: 'anyval', def: 0, port: true, anyval: true, type: 'any' },
      { key: 'to', label: 'แปลงเป็น', kind: 'select', def: 'int', options: Object.entries(CONV).map(([k, v]) => [k, v[0]]) },
    ],
    compute(n) {
      const c = CONV[n.pe.to] || CONV.int, v = c[2](n.pe.x);
      if (Array.isArray(v) && n._arr && n._arr.length === v.length && n._arr.every((x, i) => x === v[i])) return [n._arr];   // ค่าเดิม → รายการเดิม
      if (Array.isArray(v)) n._arr = v;
      return [v];
    },
    readout(n) { const c = CONV[n.pe.to] || CONV.int; return `→ ${esc(TYPES[c[1]].name)} <b>=</b> ${esc(nice(n.vout[0]))}`; },
  };

  const FN = {
    sin: ['sin(x°)', (x) => Math.sin((x * Math.PI) / 180)], cos: ['cos(x°)', (x) => Math.cos((x * Math.PI) / 180)],
    sqrt: ['√x', (x) => Math.sqrt(Math.max(0, x))], abs: ['|x|', Math.abs], inv: ['1 / x', (x) => (x ? 1 / x : 0)],
    neg: ['−x', (x) => -x], log10: ['log₁₀ x', (x) => Math.log10(Math.max(1e-12, x))],
    db2lin: ['dB → เท่า', (x) => Math.pow(10, x / 20)], lin2db: ['เท่า → dB', (x) => 20 * Math.log10(Math.max(1e-9, Math.abs(x)))],
    round: ['ปัดเศษ', Math.round],
  };
  DEFS.func = {
    title: 'ฟังก์ชัน', cat: 'calc',
    desc: 'sin, cos, √, log, แปลง dB',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'fn', label: 'ฟังก์ชัน', kind: 'select', def: 'sin', options: Object.entries(FN).map(([k, v]) => [k, v[0]]) },
      { key: 'x', label: 'x', kind: 'num', def: 0, port: true },
    ],
    compute(n) { return [(FN[n.pe.fn] || FN.abs)[1](+n.pe.x)]; },
    readout(n) { return `<b>f(x) =</b> ${fmtV(n.vout[0])}`; },
  };

  // สูตรที่พิมพ์เองได้ ใช้ตัวแปร a b c และเวลา t
  const ALLOWED = new Set(['a', 'b', 'c', 't', 'pi', 'e', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'log', 'log10', 'exp', 'min', 'max', 'floor', 'round', 'ceil', 'pow', 'sign']);
  const exprCache = new Map();
  function compileExpr(src) {
    if (exprCache.has(src)) return exprCache.get(src);
    let fn = null;
    if (/^[\w\s+\-*/%^().,]*$/.test(src) && (src.match(/[A-Za-z_]\w*/g) || []).every((w) => ALLOWED.has(w))) {
      try {
        fn = new Function('a', 'b', 'c', 't',
          '"use strict"; const {sin,cos,tan,asin,acos,atan,sqrt,abs,log,log10,exp,min,max,floor,round,ceil,pow,sign}=Math; const pi=Math.PI, e=Math.E; return (' +
          (src.trim() || '0').replace(/\^/g, '**') + ');');
      } catch (err) { fn = null; }
    }
    exprCache.set(src, fn);
    return fn;
  }
  DEFS.expr = {
    title: 'สูตร', cat: 'calc',
    desc: 'พิมพ์สูตรเอง ใช้ a, b, c, t, sin, sqrt …',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'expr', label: 'สูตร', kind: 'text', def: 'a + b' },
      { key: 'a', label: 'a', kind: 'num', def: 0, port: true },
      { key: 'b', label: 'b', kind: 'num', def: 0, port: true },
      { key: 'c', label: 'c', kind: 'num', def: 0, port: true },
    ],
    compute(n, t) {
      const f = compileExpr(n.pe.expr);
      n._bad = !f;
      if (!f) return [0];
      try { const v = +f(+n.pe.a, +n.pe.b, +n.pe.c, t); n._bad = !isFinite(v); return [isFinite(v) ? v : 0]; } catch (e) { n._bad = true; return [0]; }
    },
    readout(n) { return n._bad ? '<span style="color:#f0584e">สูตรไม่ถูกต้อง</span>' : `<b>=</b> ${fmtV(n.vout[0])}`; },
  };

  DEFS.map = {
    title: 'แปลงช่วง', cat: 'calc',
    desc: 'แปลงค่าจากช่วงหนึ่งไปอีกช่วงหนึ่ง',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'x', label: 'ค่าเข้า', kind: 'num', def: 0, port: true },
      { key: 'i0', label: 'เข้า ต่ำ', kind: 'num', def: -1 },
      { key: 'i1', label: 'เข้า สูง', kind: 'num', def: 1 },
      { key: 'o0', label: 'ออก ต่ำ', kind: 'num', def: 200 },
      { key: 'o1', label: 'ออก สูง', kind: 'num', def: 2000 },
      { key: 'log', label: 'ลอการิทึม', kind: 'toggle', def: true },
    ],
    compute(n) {
      const p = n.pe, span = p.i1 - p.i0 || 1;
      const u = Math.min(1, Math.max(0, (p.x - p.i0) / span));
      const o0 = +p.o0, o1 = +p.o1;
      return [p.log && o0 > 0 && o1 > 0 ? o0 * Math.pow(o1 / o0, u) : o0 + u * (o1 - o0)];
    },
    readout(n) { return `<b>ผลลัพธ์</b> ${fmtV(n.vout[0])}`; },
  };

  DEFS.wavelen = {
    title: 'ความยาวคลื่น λ = v/f', cat: 'calc',
    desc: 'คำนวณความยาวคลื่นและคาบจากความถี่',
    inputs: [], outputs: [], vouts: ['λ (m)', 'คาบ T (ms)'],
    params: [
      { key: 'f', label: 'ความถี่ f', kind: 'num', def: 440, port: true },
      { key: 'v', label: 'อัตราเร็ว v', kind: 'num', def: 343, port: true },
    ],
    compute(n) { const f = +n.pe.f || 1e-9; return [n.pe.v / f, 1000 / f]; },
    readout(n) { return `<b>λ</b> ${fmtV(n.vout[0])} m <b>· T</b> ${fmtV(n.vout[1])} ms`; },
  };

  DEFS.lfo = {
    title: 'ค่าแกว่ง (LFO)', cat: 'calc',
    desc: 'ตัวเลขที่เปลี่ยนเป็นคาบตามเวลา',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [
      { key: 'wave', label: 'รูปแบบ', kind: 'select', def: 'sine',
        options: [['sine', 'ไซน์'], ['tri', 'สามเหลี่ยม'], ['square', 'สี่เหลี่ยม'], ['saw', 'ฟันเลื่อย']] },
      { key: 'rate', label: 'ความถี่ Hz', kind: 'range', min: 0.01, max: 20, log: true, step: 0.01, def: 0.5, port: true },
      { key: 'depth', label: 'ขนาด', kind: 'num', def: 1, port: true },
      { key: 'center', label: 'ค่ากลาง', kind: 'num', def: 0, port: true },
    ],
    compute(n, t) {
      const dt = n._t == null ? 0 : Math.max(0, t - n._t); n._t = t;
      n._ph = ((n._ph || 0) + dt * n.pe.rate) % 1;
      const x = n._ph;
      const w = { sine: Math.sin(2 * Math.PI * x), tri: 1 - 4 * Math.abs(x - 0.5), square: x < 0.5 ? 1 : -1, saw: 2 * x - 1 }[n.pe.wave] || 0;
      return [+n.pe.center + +n.pe.depth * w];
    },
    readout(n) { return `<b>ค่า</b> ${fmtV(n.vout[0])}`; },
  };


  DEFS.list_make = {
    title: 'ประกอบรายการ', cat: 'calc',
    desc: 'รวมหลายค่าเป็นรายการเดียว เพิ่ม/ลบช่องค่าได้',
    inputs: [], outputs: [], vouts: ['รายการ'],
    params: [
      ...itemParams('i', 16, (i) => `ID ${i}`, { kind: 'anyval', anyval: true }),
      { key: 'count', label: '', kind: 'counter', def: 3, min: 0, max: 16, prefix: 'i', add: '+ เพิ่มค่า', rm: '− ลบค่า' },
    ],
    compute(n) {
      const c = +n.pe.count || 0, a = [];
      for (let i = 0; i < c; i++) a.push(val(n.pe['i' + i]));
      if (n._arr && n._arr.length === a.length && n._arr.every((x, i) => x === a[i])) return [n._arr];   // ค่าเดิม → ส่งรายการเดิม
      n._arr = a;
      return [a];
    },
    readout(n) { return nice(n.vout[0] || []); },
  };

  DEFS.ts_split = {
    title: 'แปลงประทับเวลาเป็นวันที่และเวลา', cat: 'calc',
    desc: 'แยกประทับเวลาเป็น ปี เดือน วัน ชั่วโมง นาที วินาที (เวลาประเทศไทย UTC+7)',
    inputs: [], outputs: [], vouts: ['ปี (ค.ศ.)', 'เดือน', 'วัน', 'ชั่วโมง', 'นาที', 'วินาที', 'วันในสัปดาห์ (0 = อาทิตย์)', 'ปี (พ.ศ.)'],
    params: [{ key: 'ts', label: 'ประทับเวลา', kind: 'num', def: 0, port: true }],
    compute(n) { const t = tsParts(n.pe.ts); return [t.y, t.mo, t.d, t.h, t.mi, t.s, t.wd, t.y + 543]; },
    readout(n) { return `<b>${esc(tsText(n.pe.ts, 'full'))}</b>`; },
  };

  DEFS.ts_make = {
    title: 'แปลงวันที่และเวลาเป็นประทับเวลา', cat: 'calc',
    desc: 'รวม ปี เดือน วัน ชั่วโมง นาที วินาที (เวลาไทย) เป็นประทับเวลา · ปีใส่ ค.ศ. หรือ พ.ศ. ก็ได้',
    inputs: [], outputs: [], vouts: ['ประทับเวลา'],
    params: [
      { key: 'y', label: 'ปี (ค.ศ./พ.ศ.)', kind: 'num', def: 2570, port: true },
      { key: 'mo', label: 'เดือน', kind: 'num', def: 1, port: true },
      { key: 'd', label: 'วัน', kind: 'num', def: 1, port: true },
      { key: 'h', label: 'ชั่วโมง', kind: 'num', def: 0, port: true },
      { key: 'mi', label: 'นาที', kind: 'num', def: 0, port: true },
      { key: 's', label: 'วินาที', kind: 'num', def: 0, port: true },
    ],
    compute(n) {
      let y = Math.round(+n.pe.y || 0); if (y > 2400) y -= 543;          // พ.ศ. → ค.ศ.
      const ms = Date.UTC(y, Math.round(+n.pe.mo || 1) - 1, Math.round(+n.pe.d || 1), Math.round(+n.pe.h || 0), Math.round(+n.pe.mi || 0), Math.round(+n.pe.s || 0));
      return [ms / 1000 - TZ];
    },
    readout(n) { return `<b>${Math.floor(n.vout[0])}</b><br><span class="na">${esc(tsText(n.vout[0]))}</span>`; },
  };

  DEFS.ts_format = {
    title: 'แปลงประทับเวลาเป็นข้อความ', cat: 'calc',
    desc: 'จัดรูปแบบประทับเวลาเป็นข้อความภาษาไทย ใช้กับ “พิมพ์สตริง” ได้',
    inputs: [], outputs: [], vouts: ['ข้อความ'],
    params: [
      { key: 'ts', label: 'ประทับเวลา', kind: 'num', def: 0, port: true },
      { key: 'fmt', label: 'รูปแบบ', kind: 'select', def: 'datetime', options: [['datetime', '11/12/2569 14:05:03'], ['date', '11/12/2569'], ['time', '14:05:03'], ['hm', '14:05 น.'], ['full', 'วันพฤหัสบดีที่ 11 ธันวาคม 2569 …'], ['iso', 'ISO 2026-12-11T14:05:03+07:00']] },
    ],
    compute(n) { return [tsText(n.pe.ts, n.pe.fmt)]; },
    readout(n) { return esc(n.vout[0]); },
  };

  DEFS.duration = {
    title: 'แยกระยะเวลาเป็นวัน ชั่วโมง นาที วินาที', cat: 'calc',
    desc: 'แปลงจำนวนวินาที (เช่น ผลต่างของประทับเวลา) เป็นวัน ชั่วโมง นาที วินาที',
    inputs: [], outputs: [], vouts: ['วัน', 'ชั่วโมง', 'นาที', 'วินาที', 'ข้อความ'],
    params: [{ key: 'sec', label: 'ระยะเวลา (วินาที)', kind: 'num', def: 3661, port: true }],
    compute(n) {
      const t = durParts(n.pe.sec);
      const txt = (t.neg ? 'เลยมาแล้ว ' : '') + (t.d ? `${t.d} วัน ` : '') + `${p2(t.h)}:${p2(t.m)}:${p2(t.s)}`;
      return [t.d, t.h, t.m, t.s, txt];
    },
    readout(n) { return `<b>${esc(n.vout[4])}</b>`; },
  };
  /* ---------------- สูตรฟิสิกส์เสียง ---------------- */
  DEFS.sos = {
    title: 'ความเร็วเสียงตามอุณหภูมิ', cat: 'calc',
    desc: 'v = 331 + 0.6T (m/s) — ต่อเข้า “ความยาวคลื่น λ = v/f” เพื่อดูผลของอุณหภูมิอากาศ',
    inputs: [], outputs: [], vouts: ['v (m/s)'],
    params: [
      { key: 'T', label: 'อุณหภูมิ °C', kind: 'range', min: -40, max: 60, step: 0.1, def: 25, port: true },
      { key: 'exact', label: 'สูตร', kind: 'select', def: 'lin', options: [['lin', 'v = 331 + 0.6T (ม.ปลาย)'], ['sqrt', 'v = 331.3 √(1 + T/273.15) (ละเอียด)']] },
    ],
    compute(n) { const T = +n.pe.T; return [n.pe.exact === 'sqrt' ? 331.3 * Math.sqrt(Math.max(0, 1 + T / 273.15)) : 331 + 0.6 * T]; },
    readout(n) { return `<b>v</b> = ${fmtV(n.vout[0])} m/s ที่ ${fmtV(+n.pe.T)} °C`; },
  };

  DEFS.dbint = {
    title: 'แปลง dB ↔ ความเข้มเสียง', cat: 'calc',
    desc: 'β = 10 log₁₀(I / I₀) · I₀ = 10⁻¹² W/m² (เสียงเบาที่สุดที่หูได้ยิน)',
    inputs: [], outputs: [], vouts: ['ระดับเสียง β (dB)', 'ความเข้ม I (W/m²)'],
    params: [
      { key: 'mode', label: 'ป้อนเป็น', kind: 'select', def: 'db', options: [['db', 'ระดับเสียง β (dB) → I'], ['i', 'ความเข้ม I (W/m²) → β']] },
      { key: 'x', label: 'ค่าที่ป้อน', kind: 'num', def: 60, port: true },
      { key: 'i0', label: 'I₀ (W/m²)', kind: 'num', def: 1e-12 },
    ],
    compute(n) {
      const I0 = +n.pe.i0 || 1e-12, x = +n.pe.x;
      if (n.pe.mode === 'i') return [10 * Math.log10(Math.max(1e-30, x) / I0), x];
      return [x, I0 * Math.pow(10, x / 10)];
    },
    readout(n) { return `<b>β</b> ${fmtV(n.vout[0])} dB <b>·</b> <b>I</b> ${(+n.vout[1]).toExponential(2)} W/m²`; },
  };

  DEFS.hzmidi = {
    title: 'แปลง Hz ↔ โน้ต MIDI', cat: 'calc',
    desc: 'f = 440 × 2^((m − 69)/12) · แปลงความถี่ เลข MIDI และชื่อโน้ต (A4, C#5, ลา4) ไปมาได้',
    inputs: [], outputs: [], vouts: ['ความถี่ Hz', 'เลข MIDI', 'ชื่อโน้ต', 'เพี้ยน (เซนต์)'], vtypes: ['num', 'int', 'str', 'int'],
    params: [
      { key: 'mode', label: 'ป้อนเป็น', kind: 'select', def: 'midi', options: [['midi', 'เลข MIDI → Hz'], ['hz', 'ความถี่ Hz → โน้ต'], ['name', 'ชื่อโน้ต → Hz']] },
      { key: 'midi', label: 'เลข MIDI', kind: 'num', def: 69, port: true, type: 'int' },
      { key: 'hz', label: 'ความถี่ Hz', kind: 'num', def: 440, port: true },
      { key: 'name', label: 'ชื่อโน้ต', kind: 'text', def: 'C4', port: true },
    ],
    compute(n) {
      let m = n.pe.mode === 'hz' ? hzMidi(+n.pe.hz) : n.pe.mode === 'name' ? parseNote(n.pe.name) : +n.pe.midi;
      if (m == null || !isFinite(m)) m = 69;
      const r = Math.round(m), f = n.pe.mode === 'hz' ? +n.pe.hz : midiHz(m);
      return [f, r, noteName(r), Math.round((m - r) * 100)];
    },
    readout(n) { return `<b>${esc(n.vout[2])}</b> · MIDI ${n.vout[1]} · ${fmtV(n.vout[0])} Hz${n.vout[3] ? ` (${n.vout[3] > 0 ? '+' : ''}${n.vout[3]} เซนต์)` : ''}`; },
  };

  DEFS.smooth = {
    title: 'ปรับค่าลื่นไหล (Smooth / Lerp)', cat: 'calc',
    desc: 'ค่อย ๆ เลื่อนค่าเข้าหาเป้าหมาย — กันเข็มวัดหรือความถี่กระตุกเมื่อค่าเปลี่ยนฉับพลัน',
    inputs: [], outputs: [], vouts: ['ค่าที่ลื่นไหล'],
    params: [
      { key: 'x', label: 'ค่าเป้าหมาย', kind: 'num', def: 0, port: true },
      { key: 'mode', label: 'แบบ', kind: 'select', def: 'exp', options: [['exp', 'เข้าใกล้เรื่อย ๆ (ยิ่งไกลยิ่งเร็ว)'], ['lin', 'ความเร็วคงที่ (หน่วย/วินาที)']] },
      { key: 'speed', label: 'ความเร็ว', kind: 'range', min: 0.1, max: 50, log: true, step: 0.01, def: 4, port: true },
    ],
    compute(n, t) {
      const x = +n.pe.x, dt = n._t == null ? 0 : Math.min(0.5, Math.max(0, t - n._t)); n._t = t;
      if (n._y == null || !isFinite(n._y)) n._y = x;
      const s = Math.max(0, +n.pe.speed);
      if (n.pe.mode === 'lin') { const st = s * dt, d = x - n._y; n._y = Math.abs(d) <= st ? x : n._y + Math.sign(d) * st; }
      else n._y += (x - n._y) * (1 - Math.exp(-s * dt));
      return [n._y];
    },
    readout(n) { return `<b>ค่า</b> ${fmtV(n.vout[0])} → ${fmtV(+n.pe.x)}`; },
  };

  // ประกอบรายการ: เลือกประเภทสมาชิก → ช่องค่าและรายการที่ได้เป็นประเภทนั้น (ไฟล์รุ่นก่อน: เดาจากค่าที่มี)
  DEFS.list_make.params.unshift({ key: 'etype', label: 'ประเภทสมาชิก', kind: 'select', def: 'num', options: [['num', 'ทศนิยม'], ['int', 'จำนวนเต็ม'], ['str', 'สตริง'], ['file', 'ตำแหน่งไฟล์']] });
  DEFS.list_make.init = (p, saved) => {
    if (saved.etype) return;
    const vs = Object.keys(saved).filter((k) => /^i\d+$/.test(k) && +k.slice(1) < (+saved.count || 0)).map((k) => saved[k]);
    const strs = vs.filter((v) => typeof v === 'string' && !(v.trim() !== '' && isFinite(v)));
    p.etype = strs.length && strs.length === vs.length && strs.every((v) => /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(v)) ? 'file' : strs.length ? 'str' : 'num';
  };
  DEFS.list_make.compute = (n) => {
    const c = +n.pe.count || 0, et = n.pe.etype || 'num', a = [];
    for (let i = 0; i < c; i++) a.push(et === 'num' || et === 'int' ? toType(n.pe['i' + i], et) : toType(n.pe['i' + i], 'str'));
    if (n._arr && n._arr.length === a.length && n._arr.every((x, i) => x === a[i])) return [n._arr];   // ค่าเดิม → ส่งรายการเดิม
    n._arr = a;
    return [a];
  };

  // คำนวณ / สูตร: เลือกได้ว่าผลลัพธ์เป็นทศนิยมหรือจำนวนเต็ม (ปัดเศษ) — ต่อเข้าช่องจำนวนเต็มได้โดยไม่ต้องมีโหนดแปลง
  const OTYPE = { key: 'otype', label: 'ผลลัพธ์เป็น', kind: 'select', def: 'num', options: [['num', 'ทศนิยม'], ['int', 'จำนวนเต็ม (ปัดเศษ)']] };
  ['math', 'expr'].forEach((k) => {
    const d = DEFS[k], c = d.compute;
    d.params.push({ ...OTYPE });
    d.compute = function (n, t, env) { const r = c.call(this, n, t, env); return n.pe.otype === 'int' ? [Math.round(r[0])] : r; };
    d.vtypes = (n) => [n.params.otype === 'int' ? 'int' : 'num'];
    d.rebuildOn = [...(d.rebuildOn || []), 'otype'];
  });

  annotate({
    number: { sub: 'ตัวเลข' },
    math: { sub: 'ตัวเลข' },
    expr: { sub: 'ตัวเลข' },
    func: { sub: 'ตัวเลข' },
    map: { sub: 'ตัวเลข' },
    smooth: { sub: 'ตัวเลข' },
    lfo: { sub: 'ตัวเลข' },
    compare: { sub: 'ตรรกะ', vtypes: ['bool'] },
    logic: { sub: 'ตรรกะ', vtypes: ['bool'], p: { a: { kind: 'toggle', type: 'bool', labels: ['จริง', 'เท็จ'] }, b: { kind: 'toggle', type: 'bool', labels: ['จริง', 'เท็จ'] } } },
    select: { sub: 'ตรรกะ' },
    convert: { sub: 'แปลงประเภทข้อมูล' },
    list_make: { sub: 'รายการ', rebuildOn: ['etype'], vtypes: (n) => ['list_' + (n.params.etype || 'num')], ptype: (n, d) => (d.item != null ? n.params.etype || 'num' : null) },
    wavelen: { sub: 'ฟิสิกส์เสียง' },
    sos: { sub: 'ฟิสิกส์เสียง' },
    dbint: { sub: 'ฟิสิกส์เสียง' },
    hzmidi: { sub: 'ฟิสิกส์เสียง' },
    ts_split: { sub: 'วันและเวลา', vtypes: ['int', 'int', 'int', 'int', 'int', 'int', 'int', 'int'] },
    ts_make: { sub: 'วันและเวลา', p: { y: { type: 'int' }, mo: { type: 'int' }, d: { type: 'int' }, h: { type: 'int' }, mi: { type: 'int' }, s: { type: 'int' } } },
    ts_format: { sub: 'วันและเวลา', vtypes: ['str'] },
    duration: { sub: 'วันและเวลา', vtypes: ['int', 'int', 'int', 'int', 'str'] },
  });
})();
