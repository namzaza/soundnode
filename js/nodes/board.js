/* SoundNode — โหนดขาของบอร์ด (มีเฉพาะในไฟล์ “ควบคุมบอร์ด”)
 * ไฟล์หนึ่งใช้บอร์ดเดียว เลือกที่แผงขวา · โหมดของขา (เข้า/ออก) ตั้งให้เองจากโหนดที่ใช้
 * window.SN_BOARDNODES: รายการโหนดที่บอร์ดทำได้ (OK) · trim() ตัดตัวเลือกที่บอร์ดทำไม่ได้
 * window.SN_BOARDCTX (จาก js/app.js): pins() = ที่จับบอร์ดของไฟล์นี้ · modes() = { ขา: โหมด } · clash(ขา)
 */
(() => {
  'use strict';
  const { DEFS, esc, nice, toType, annotate } = window.SN_KIT, B = window.SN_BOARD;
  const ctx = () => window.SN_BOARDCTX || null;
  const pinOf = (n) => B.pinName(n.params.pin);
  const num = (v) => toType(v, 'num');
  const PIN = (def) => ({ key: 'pin', label: 'ขา', kind: 'pin', def });
  const IN = [['u', 'ปุ่ม / สวิตช์ ต่อกับ GND (กด = 1)'], ['i', 'ดิจิทัล (มีไฟเข้า = 1)'], ['a', 'แอนะล็อก 0–100']];
  const OUT = [['o', 'เปิด / ปิด (1 / 0)'], ['p', 'ความแรง 0–100'], ['s', 'มุมเซอร์โว 0–180°'], ['t', 'เสียงบัซเซอร์ (Hz)']];

  // ขาที่โหนดใช้ [[ชื่อขาที่พิมพ์, โหมด], …]
  const pins = (n) => [[n.params.pin, n.params.mode]];
  // เหตุผลที่โหนดขึ้นสีแดงขณะกราฟทำงาน (null = ปกติ)
  function check(n) {
    const C = ctx(); if (!C) return 'ใช้ได้ในไฟล์ “ควบคุมบอร์ด” เท่านั้น';
    const P = C.pins(), L = (DEFS[n.type].pins ? DEFS[n.type].pins(n) : []).map(([p, m]) => [B.pinName(p), m]); if (!P) return 'เปิดผ่านแอปหลักเท่านั้น';
    for (const [p, m] of L) { const bad = C.clash(p) || B.pinError(P.type(), p, m, C.modes()); if (bad) return bad; }
    const s = P.state(); if (s.st !== 'on') return s.msg || 'ยังไม่ได้เชื่อมต่อบอร์ด';
    if (P.owner() !== C.doc) return `บอร์ดนี้ไฟล์ “${C.nameOf(P.owner())}” ใช้อยู่`;
    for (const [p] of L) if (P.err(p)) return P.err(p);
    return null;
  }
  const unit = { o: '', p: '%', s: '°', t: ' Hz' };

  DEFS.ev_pin = {
    title: 'เมื่อขาบอร์ดเปลี่ยน', cat: 'event', board: true,
    desc: 'ทำงานเมื่อค่าที่ขาเข้าของบอร์ดเปลี่ยน เช่น กดปุ่ม หรือหมุนตัวต้านทาน — ต่อไป “ส่งสัญญาณ” เพื่อบอกไฟล์เสียง',
    inputs: [], outputs: [], exec: { in: false, outs: ['เปลี่ยน', 'เป็น 1', 'เป็น 0'] }, vouts: ['ค่า'], vtypes: ['any'],
    params: [PIN('D2'), { key: 'mode', label: 'แบบ', kind: 'select', def: 'u', options: IN }],
    on: 'pin', pins, check,
    handle(n, e) {
      if (pinOf(n) !== e.pin) return null;
      n.vout = [e.val]; n._got = (n._got || 0) + 1;
      return n.params.mode === 'a' ? 0 : [0, e.val ? 1 : 2];      // “เป็น 1 / เป็น 0” ใช้กับปุ่มและดิจิทัล
    },
    readout(n) { return n._got ? `ขา ${esc(pinOf(n) || '')} = <b>${esc(nice(n.vout[0]))}</b> · ${n._got} ครั้ง` : '<span class="na">รอขาเปลี่ยน</span>'; },
  };

  DEFS.pin_get = {
    title: 'อ่านค่าขาบอร์ด', cat: 'query', board: true,
    desc: 'ค่าล่าสุดของขาเข้า: ปุ่มและดิจิทัล 0 / 1 · แอนะล็อก 0–100 — ต่อเข้าโหนดที่มีเส้นขาว ▶ จะอ่านเฉพาะตอนโหนดนั้นทำงาน',
    inputs: [], outputs: [], vouts: ['ค่า'], vtypes: ['any'],
    params: [PIN('A0'), { key: 'mode', label: 'แบบ', kind: 'select', def: 'a', options: IN }], pins, check,
    compute(n, t, env) {
      const C = ctx(), P = C && C.pins(), used = !env.usedBy || env.usedBy(n); n._use = used;
      if (!P || !used) return [null];
      if (used === 'run' && !env.pulling) return n.vout;
      return [P.val(pinOf(n))];
    },
    readout(n) { return !n._use ? '<span class="na">ยังไม่ได้ต่อ — ไม่อ่านค่า</span>' : n.vout[0] == null ? '<span class="na">ยังไม่มีค่า</span>' : `ขา ${esc(pinOf(n) || '')} = <b>${esc(nice(n.vout[0]))}</b>`; },
  };

  DEFS.pin_out = {
    title: 'สั่งขาบอร์ด', cat: 'action', board: true,
    desc: 'สั่งขาออกของบอร์ด: เปิด/ปิด ปรับความแรง หมุนเซอร์โว หรือส่งเสียงบัซเซอร์ — ค่าคงอยู่จนกว่าจะสั่งใหม่ · กดหยุดแล้วปิดขาทั้งหมด',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [PIN('D9'), { key: 'mode', label: 'แบบ', kind: 'select', def: 'o', options: OUT }, { key: 'val', label: 'ค่า', kind: 'anyval', def: 1, port: true, anyval: true }], pins, check,
    run(n) {
      const C = ctx(), P = C && C.pins(); if (!P) return 0;
      const v = num(n.pe.val); P.out(pinOf(n), v); n._last = B.outVal(n.params.mode, v); n._cnt = (n._cnt || 0) + 1;
      return 0;
    },
    readout(n) { return n._last == null ? '<span class="na">รอเส้นดำเนินการ</span>' : `ขา ${esc(pinOf(n) || '')} = <b>${esc(nice(n._last))}${unit[n.params.mode] || ''}</b> · ${n._cnt} ครั้ง`; },
  };

  DEFS.pulse_in = {
    title: 'วัดความยาวพัลส์', cat: 'action', board: true,
    desc: 'จับเวลาว่าขาเข้าเปิดอยู่นานกี่ไมโครวินาที (pulseIn) — ใส่ขายิงด้วยสำหรับเซนเซอร์วัดระยะแบบ HC-SR04',
    inputs: [], outputs: [], exec: { in: true, outs: ['วัดได้', 'หมดเวลา'] }, vouts: ['ความยาว (µs)', 'ระยะ (cm)'], vtypes: ['int', 'num'],
    params: [
      { key: 'pin', label: 'ขารับ (Echo)', kind: 'pin', def: 'D7', pmode: 'r' },
      { key: 'trig', label: 'ขายิง (Trig)', kind: 'pin', def: 'D8', pmode: 'g', none: 'ไม่ใช้' },
      { key: 'lvl', label: 'วัดช่วงที่ขา', kind: 'select', def: '1', options: [['1', 'เปิด (HIGH)'], ['0', 'ปิด (LOW)']] },
      { key: 'to', label: 'รอไม่เกิน (ms)', kind: 'num', def: 30 },
    ],
    pins: (n) => [[n.params.pin, 'r'], ...(n.params.trig ? [[n.params.trig, 'g']] : [])], check,
    run(n, env) {
      const C = ctx(), P = C && C.pins(), now = performance.now(), rid = env.runId; if (!P || (n._busy && now < n._busy)) return null;
      const ok = P.pulse(pinOf(n), { trig: n.params.trig ? B.pinName(n.params.trig) : null, lvl: n.params.lvl !== '0', to: n.params.to }, (us) => {
        n._busy = 0; if (!env.running() || env.runId !== rid || (env.nodes && env.nodes().get(n.id) !== n)) return;
        n.vout = [us, +(us / 58).toFixed(1)]; n._cnt = (n._cnt || 0) + 1; n._ok = us > 0; env.fireNow(n, us ? 0 : 1);
      });
      n._busy = ok ? now + 1000 : 0; return null;
    },
    readout(n) { return !n._cnt ? '<span class="na">รอเส้นดำเนินการ</span>' : n._ok ? `<b>${n.vout[0]}</b> µs · ${n.vout[1]} cm` : '<span class="na">หมดเวลา ไม่พบพัลส์</span>'; },
  };

  DEFS.brd_time = {
    title: 'เวลาตั้งแต่เปิดบอร์ด', cat: 'query', board: true,
    desc: 'เวลาที่ผ่านไปตั้งแต่บอร์ดเริ่มทำงาน (millis) — เก็บลงตัวแปรแล้วลบกัน เพื่อดูว่าผ่านไปนานเท่าไร',
    inputs: [], outputs: [], vouts: ['มิลลิวินาที', 'วินาที'], vtypes: ['int', 'num'], params: [],
    compute() { const C = ctx(), ms = C ? C.since() : 0; return [ms, ms / 1000]; },
    readout(n) { return `<b>${(n.vout[1] || 0).toFixed(1)}</b> s`; },
  };

  const SERIAL_MAX = 60;                                 // ไบต์ต่อข้อความ (ตัวอักษรไทย = 3 ไบต์)
  const bytes = (s) => new TextEncoder().encode(String(s)).length;
  DEFS.serial_print = {
    title: 'พิมพ์ออก Serial', cat: 'action', board: true,
    desc: 'ส่งข้อความหนึ่งบรรทัดออกทางสาย USB (Serial.println) ใส่ {x} {y} เพื่อแทรกค่า — ดูได้ที่แท็บ “บันทึก (Log)”',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'text', label: 'ข้อความ', kind: 'text', def: 'x = {x}' },
      { key: 'x', label: 'ค่า {x}', kind: 'anyval', def: 0, port: true, anyval: true },
      { key: 'y', label: 'ค่า {y}', kind: 'anyval', def: 0, port: true, anyval: true },
    ],
    check: (n) => (bytes(n.params.text) > SERIAL_MAX ? `ข้อความยาว ${bytes(n.params.text)} ไบต์ — ใช้ได้ไม่เกิน ${SERIAL_MAX} (ตัวอักษรไทยนับเป็น 3)` : check(n)),
    run(n, env) { n._last = String(n.pe.text).replace(/\{x\}/g, nice(n.pe.x)).replace(/\{y\}/g, nice(n.pe.y)); env.log(n._last, 'info', n); return 0; },
    readout(n) { return n._last == null ? '<span class="na">รอเส้นดำเนินการ</span>' : esc(n._last); },
  };

  // ช่องจำค่าแม้ปิดไฟ (EEPROM) · เขียนซ้ำได้ราว 100,000 ครั้งต่อช่อง → เตือนเมื่อเขียนถี่
  const SLOT = { key: 'slot', label: 'ช่องที่ (0–15)', kind: 'num', def: 0, type: 'int' };
  const slotOf = (n) => Math.round(+n.params.slot || 0), slotBad = (n) => { const i = slotOf(n); return i < 0 || i >= B.SLOTS ? `ช่องจำค่ามี 0 ถึง ${B.SLOTS - 1}` : null; };
  const recent = (n) => (n._w = (n._w || []).filter((t) => performance.now() - t < 60000)).length;
  DEFS.ee_put = {
    title: 'จำค่าไว้แม้ปิดไฟ', cat: 'action', board: true,
    desc: 'เก็บตัวเลขลงหน่วยความจำถาวรของบอร์ด (EEPROM) ปิดไฟแล้วค่ายังอยู่ — ใช้ตอนค่าเปลี่ยนจริงเท่านั้น ไม่ควรเขียนทุกวินาที',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [SLOT, { key: 'val', label: 'ค่า', kind: 'num', def: 0, port: true }],
    check: (n) => slotBad(n) || (recent(n) > 30 ? 'เขียนถี่เกินไป — หน่วยความจำนี้เขียนซ้ำได้จำกัด ให้เขียนเฉพาะตอนค่าเปลี่ยน' : check(n)),
    run(n) {
      const C = ctx(), P = C && C.pins(), i = slotOf(n), v = num(n.pe.val); if (!P || slotBad(n)) return 0;
      const old = P.mem().get(i); if (P.remember(i, v)) { if (P.mem().get(i) !== old) { recent(n); n._w.push(performance.now()); } n._last = P.mem().get(i); }
      return 0;
    },
    readout(n) { return n._last == null ? '<span class="na">รอเส้นดำเนินการ</span>' : `ช่อง ${slotOf(n)} ← <b>${esc(nice(n._last))}</b>`; },
  };
  DEFS.ee_get = {
    title: 'อ่านค่าที่จำไว้', cat: 'query', board: true,
    desc: 'อ่านตัวเลขจากหน่วยความจำถาวรของบอร์ด (EEPROM) — ยังไม่เคยจำ = ได้ค่าเริ่มต้น',
    inputs: [], outputs: [], vouts: ['ค่า', 'เคยจำไว้'], vtypes: ['num', 'bool'],
    params: [{ ...SLOT }, { key: 'def', label: 'ค่าเริ่มต้น', kind: 'num', def: 0 }],
    check: (n) => slotBad(n) || check(n),
    compute(n) { const C = ctx(), P = C && C.pins(), m = P && P.mem(), i = slotOf(n); return m && m.has(i) ? [m.get(i), 1] : [+n.pe.def || 0, 0]; },
    readout(n) { return `ช่อง ${slotOf(n)} = <b>${esc(nice(n.vout[0]))}</b>${n.vout[1] ? '' : ' <span class="na">(ยังไม่เคยจำ)</span>'}`; },
  };

  const PINS = 'ขาของบอร์ด', OWN = 'ในตัวบอร์ด';
  annotate({ ev_pin: { sub: PINS }, pin_get: { sub: PINS }, pin_out: { sub: PINS }, pulse_in: { sub: PINS }, brd_time: { sub: OWN }, serial_print: { sub: OWN }, ee_put: { sub: OWN }, ee_get: { sub: OWN } });

  /* ---------- ขอบเขตของไฟล์ควบคุมบอร์ด: มีเฉพาะสิ่งที่บอร์ดทำได้จริง ---------- */
  const OK = new Set(['ev_start', 'ev_tick', 'ev_timer', 'ev_var', 'ev_cross', 'ev_signal', 'branch', 'multi', 'seq', 'loop', 'wait', 'cooldown', 'flipflop', 'gate', 'statemachine',
    'setvar', 'addvar', 'setlocal', 'signal', 'timer_start', 'timer_ctl', 'getvar', 'getlocal', 'random', 'random2', 'timer_state',
    'number', 'math', 'compare', 'logic', 'select', 'convert', 'func', 'expr', 'map', 'lfo', 'smooth', 'hzmidi', 'note',
    'ev_pin', 'pin_get', 'pin_out', 'pulse_in', 'brd_time', 'serial_print', 'ee_put', 'ee_get']);
  const VARS = ['num', 'int', 'bool'];
  const INSTEAD = { print: 'serial_print', printstr: 'serial_print', watch: 'serial_print', time: 'brd_time', ts_now: 'brd_time', ev_button: 'ev_pin', ev_key: 'ev_pin', ev_keyup: 'ev_pin' };
  const CONV_OK = ['num', 'int', 'floor', 'bool', 'pct'];
  // แก้นิยามโหนดในกรอบของไฟล์นี้: เหลือเฉพาะตัวเลือกที่บอร์ดทำได้
  function trim() {
    const par = (t, k) => DEFS[t].params.find((d) => d.key === k);
    ['setvar', 'addvar', 'getvar', 'ev_var'].forEach((t) => { const d = par(t, 'name'); if (d) d.port = false; });      // ชื่อตัวแปรต้องเลือกไว้ก่อน
    par('convert', 'to').options = par('convert', 'to').options.filter(([k]) => CONV_OK.includes(k));
    const r = DEFS.random2; r.title = 'สุ่มทศนิยม'; r.desc = 'สุ่มเลขทศนิยมในช่วง — สุ่มใหม่ทุกครั้งที่โหนดดำเนินการขอค่า'; r.vouts = ['ค่าที่สุ่มได้']; r.vtypes = ['num']; ['mode', 'list', 'norep'].forEach((k) => { par('random2', k).kind = 'hidden'; par('random2', k).port = false; });
    // ตัวจับเวลา: บอร์ดไม่มีรายการ → ใส่วินาทีเดียว
    const t = DEFS.timer_start, i = t.params.findIndex((d) => d.key === 'list'), run = t.run;
    t.params[i] = { key: 'list', label: 'วินาที', kind: 'num', def: 1, port: true, type: 'num' };
    t.desc = 'เริ่ม (หรือเริ่มใหม่) ตัวจับเวลาตามชื่อ ครบเวลา → “เมื่อตัวจับเวลาเกิดผล”';
    t.init = (p) => { if (typeof p.list !== 'number') p.list = 1; };
    t.run = (n, env) => { const v = n.pe.list; n.pe.list = [num(v)]; try { return run(n, env); } finally { n.pe.list = v; } };
  }
  window.SN_BOARDNODES = { OK, VARS, INSTEAD, CONV_OK, trim };
})();
