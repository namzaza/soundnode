/* SoundNode — จุดควบคุมการไหล (สีส้ม)
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* ---------------- จุดควบคุมการไหล (สีส้ม) ---------------- */
  DEFS.branch = {
    title: 'สองสาขา', cat: 'flow',
    desc: 'ถ้าเงื่อนไขเป็นจริง ไปทาง “ใช่” ไม่เช่นนั้นไปทาง “ไม่”',
    inputs: [], outputs: [], exec: { in: true, outs: ['ใช่', 'ไม่'] },
    params: [{ key: 'cond', label: 'เงื่อนไข', kind: 'toggle', def: true, port: true, labels: ['จริง', 'เท็จ'] }],
    run(n) { n._last = !!n.pe.cond; return n._last ? 0 : 1; },
    readout(n) { return n._last == null ? notYet : `ไปทาง <b class="${n._last ? 'yes' : 'no'}">${n._last ? 'ใช่' : 'ไม่'}</b>`; },
  };

  DEFS.multi = {
    title: 'หลายสาขา', cat: 'flow',
    desc: 'เลือกทางตามค่าของตัวแปรควบคุม (ตัวเลขหรือข้อความ) เพิ่มสาขาได้',
    inputs: [], outputs: [], exec: { in: true, outs: ['ค่าเริ่มต้น'] }, cases: true, rebuildOn: ['mode'],
    params: [
      { key: 'x', label: 'ตัวแปรควบคุม', kind: 'anyval', def: 1, port: true, anyval: true },
      { key: 'mode', label: 'เทียบแบบ', kind: 'select', def: 'eq', options: [['eq', 'เท่ากับค่า'], ['lt', 'น้อยกว่าค่า (ช่วง)']] },
      { key: 'cases', label: '', kind: 'cases', def: [1, 2] },
    ],
    run(n) {
      const x = n.pe.x, cs = n.params.cases || [];
      const i = n.params.mode === 'lt' ? cs.findIndex((c) => +x < +c) : cs.findIndex((c) => same(c, x));
      n._last = i + 1;
      return i + 1;
    },
    readout(n) { return n._last == null ? notYet : n._last ? `ไปทาง <b class="yes">สาขา ${n._last}</b>` : 'ไปทาง <b>ค่าเริ่มต้น</b>'; },
  };

  DEFS.seq = {
    title: 'ทำตามลำดับ', cat: 'flow',
    desc: 'ทำงานทุกทาง เรียงตามลำดับ 1 → 2 → 3',
    inputs: [], outputs: [], exec: { in: true, outs: ['ขั้นที่ 1', 'ขั้นที่ 2', 'ขั้นที่ 3'] },
    params: [],
    run() { return [0, 1, 2]; },
  };

  DEFS.loop = {
    title: 'วนซ้ำ', cat: 'flow',
    desc: 'ทำทาง “แต่ละรอบ” ซ้ำตามจำนวนรอบ แล้วไป “เสร็จสิ้น”',
    inputs: [], outputs: [], vouts: ['รอบที่'], exec: { in: true, outs: ['แต่ละรอบ', 'เสร็จสิ้น'] },
    params: [
      { key: 'from', label: 'เริ่มที่', kind: 'num', def: 1, port: true },
      { key: 'to', label: 'ถึง', kind: 'num', def: 3, port: true },
    ],
    run(n, env) {
      const a = Math.round(+n.pe.from), b = Math.min(Math.round(+n.pe.to), a + 499);
      for (let i = a; i <= b; i++) { n.vout[0] = i; env.fire(n, 0); }
      n._last = Math.max(0, b - a + 1);
      return 1;
    },
    readout(n) { return n._last == null ? notYet : `<b>วนไปแล้ว</b> ${n._last} รอบ`; },
  };

  DEFS.wait = {
    title: 'รอเวลา', cat: 'flow',
    desc: 'รอกี่วินาทีแล้วจึงทำงานต่อ',
    inputs: [], outputs: [], exec: { in: true, outs: ['ทำต่อ'] },
    params: [{ key: 'sec', label: 'รอ (วินาที)', kind: 'num', def: 1, port: true }],
    run(n, env) { env.later(+n.pe.sec, n, 0); n._last = +n.pe.sec; return null; },
    readout(n) { return n._last == null ? notYet : `<b>รอ</b> ${nice(n._last)} วินาที`; },
  };


  DEFS.list_each = {
    title: 'วนซ้ำรายการ', cat: 'flow',
    desc: 'ทำทาง “แต่ละรอบ” หนึ่งครั้งต่อหนึ่งค่าในรายการ แล้วไป “เสร็จสิ้น”',
    inputs: [], outputs: [], vouts: ['ค่า', 'ID'], exec: { in: true, outs: ['แต่ละรอบ', 'เสร็จสิ้น'] },
    params: [LIST],
    run(n, env) {
      const src = env.listOf(n.pe.list);
      if (!src) { n._last = null; env.log(`${n.title}: ยังไม่ได้เลือกตัวแปรรายการ`, 'warn', n); return 1; }
      const a = src.slice(0, 1000);             // คัดลอกไว้ก่อน แก้รายการระหว่างวนก็ไม่สับสน
      a.forEach((v, i) => { n.vout = [v, i]; env.fire(n, 0); });
      n._last = a.length;
      return 1;
    },
    readout(n) { return n._last == null ? notYet : `<b>วนไปแล้ว</b> ${n._last} ค่า`; },
  };
  /* ---------------- สถานะและประตู: สลับ A/B · กันทำงานรัว · ประตูกั้น · ตัวจัดการสถานะ ---------------- */
  DEFS.flipflop = {
    title: 'สลับสถานะ (Flip-Flop)', cat: 'flow',
    desc: 'ทุกครั้งที่งานมาถึง สลับไปทาง A แล้ว B แล้ว A … — สวิตช์เปิด/ปิดจากปุ่มเดียวโดยไม่ต้องตั้งตัวแปร',
    inputs: [], outputs: [], vouts: ['อยู่ทาง A'], vtypes: ['bool'], exec: { in: true, outs: ['ทาง A', 'ทาง B'] },
    params: [{ key: 'reset', label: '', kind: 'button', text: '⟲ เริ่มที่ทาง A ใหม่', act: 'reset' }],
    create() { const a = { inputs: [], outputs: [], s: false }; a.reset = () => { a.s = false; }; return a; },
    run(n) { n.audio.s = !n.audio.s; n._ran2 = (n._ran2 || 0) + 1; return n.audio.s ? 0 : 1; },
    compute(n) { return [n.audio.s ? 1 : 0]; },
    readout(n) { return n._ran2 ? `ล่าสุดไปทาง <b>${n.audio.s ? 'A' : 'B'}</b> · ${n._ran2} ครั้ง` : notYet; },
  };

  DEFS.cooldown = {
    title: 'กันทำงานรัว (Cooldown / Debounce)', cat: 'flow',
    desc: 'กันอีเวนต์ที่เกิดซ้ำถี่ ๆ เช่น เสียงปรบมือหรือค่าข้ามเกณฑ์ที่สั่นไปมา',
    inputs: [], outputs: [], exec: { in: true, outs: ['ผ่าน', 'ถูกกันไว้'] },
    params: [
      { key: 'mode', label: 'แบบ', kind: 'select', def: 'cool', options: [['cool', 'ผ่านทันที แล้วพักตามเวลา (cooldown)'], ['debounce', 'รอให้นิ่งครบเวลา แล้วผ่านครั้งเดียว (debounce)']] },
      { key: 'sec', label: 'เวลา (วินาที)', kind: 'num', def: 0.5, port: true },
    ],
    run(n, env) {
      const T = nowS(), s = Math.max(0, +n.pe.sec || 0);
      if (n.pe.mode === 'debounce') {
        const tok = (n._tok = (n._tok || 0) + 1);
        env.later(s, n, 0, () => { if (n._tok !== tok) return false; n._pass = (n._pass || 0) + 1; return true; });
        n._blk = (n._blk || 0) + (tok > 1 ? 1 : 0);
        return null;
      }
      if (n._t != null && T - n._t < s) { n._blk = (n._blk || 0) + 1; return 1; }
      n._t = T; n._pass = (n._pass || 0) + 1; return 0;
    },
    readout(n) { return n._pass == null && n._blk == null ? notYet : `<b>ผ่าน</b> ${n._pass || 0} · <b>กันไว้</b> ${n._blk || 0} ครั้ง`; },
  };

  DEFS.gate = {
    title: 'ประตูกั้น (Gate)', cat: 'flow',
    desc: 'ให้งานผ่านทาง “ออก” เฉพาะตอนประตูเปิด — เช่น ผ่านเฉพาะตอนเกมกำลังเล่น หรือตอนเปิดไมโครโฟน',
    inputs: [], outputs: [], vouts: ['เปิดอยู่'], vtypes: ['bool'],
    exec: { ins: ['เข้า', 'เปิด', 'ปิด', 'สลับ'], outs: ['ออก', 'ถูกกั้น'] },
    params: [{ key: 'start', label: 'ตอนเริ่ม', kind: 'toggle', def: true, labels: ['เปิด', 'ปิด'] }],
    run(n, env, i) {
      if (n._open == null) n._open = !!n.params.start;
      if (i === 1) n._open = true; else if (i === 2) n._open = false; else if (i === 3) n._open = !n._open;
      else { n._in = (n._in || 0) + 1; if (n._open) { n._pass = (n._pass || 0) + 1; return 0; } return 1; }
      return null;
    },
    compute(n) { return [(n._open == null ? !!n.params.start : n._open) ? 1 : 0]; },
    readout(n) { const o = n._open == null ? !!n.params.start : n._open; return `ประตู <b class="${o ? 'yes' : 'no'}">${o ? 'เปิด' : 'ปิด'}</b>${n._in ? ` · ผ่าน ${n._pass || 0}/${n._in}` : ''}`; },
  };

  // รายชื่อสถานะ: คั่นด้วยจุลภาค สูงสุด 8 สถานะ
  const states = (n) => String(n.params.states || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);
  DEFS.statemachine = {
    title: 'ตัวจัดการสถานะ (State Machine)', cat: 'flow',
    desc: 'แยกช่วงของแอปเป็นสถานะ เช่น เมนู → กำลังทดลอง → สรุปคะแนน · เปลี่ยนสถานะแล้วทำงานทาง “ออกจาก” สถานะเดิม และ “เข้า” สถานะใหม่',
    inputs: [], outputs: [], vouts: ['สถานะปัจจุบัน', 'ลำดับสถานะ'], vtypes: ['str', 'int'],
    exec: { ins: ['เปลี่ยนสถานะ', 'กลับสถานะแรก'], outs: [] },
    xouts: (n) => states(n).flatMap((s) => ['เข้า: ' + s, 'ออกจาก: ' + s]),
    rebuildOn: ['states'],
    params: [
      { key: 'states', label: 'สถานะ (คั่นด้วย ,)', kind: 'text', def: 'เมนู, กำลังทดลอง, สรุปคะแนน' },
      { key: 'to', label: 'ไปสถานะ (ชื่อ)', kind: 'text', def: 'กำลังทดลอง', port: true },
    ],
    run(n, env, i) {
      const list = states(n); if (!list.length) return null;
      let k = 0;
      if (i === 0) {
        const want = String(n.pe.to == null ? '' : n.pe.to).trim();
        k = list.indexOf(want);
        if (k < 0) { env.log(`${n.title}: ไม่มีสถานะ “${want}” (มี ${list.join(', ')})`, 'warn', n); return null; }
      }
      const cur = n._cur;
      if (cur === k) return null;                           // อยู่สถานะนี้อยู่แล้ว
      n._cur = k; n._moves = (n._moves || 0) + 1;
      return cur == null || cur >= list.length ? [2 * k] : [2 * cur + 1, 2 * k];
    },
    compute(n) { const list = states(n); return n._cur == null ? ['', -1] : [list[n._cur] || '', n._cur]; },
    readout(n) { const list = states(n); return n._cur == null ? '<span class="na">ยังไม่ได้เข้าสถานะใด</span>' : `ตอนนี้: <b>${esc(list[n._cur] || '—')}</b> · เปลี่ยน ${n._moves} ครั้ง`; },
  };

  annotate({
    branch: { sub: 'แยกสาขา' },
    multi: { sub: 'แยกสาขา' },
    seq: { sub: 'แยกสาขา' },
    loop: { sub: 'วนซ้ำ', vtypes: ['int'], p: { from: { type: 'int' }, to: { type: 'int' } } },
    list_each: { sub: 'วนซ้ำ', vtypes: (n, env) => { const t = (env && (env.srcType(n, 'list') || env.varType(n.params.list))) || 'list'; return [(TYPES[t] && TYPES[t].list) || 'any', 'int']; } },
    wait: { sub: 'เวลา' },
    cooldown: { sub: 'เวลา' },
    flipflop: { sub: 'สถานะและประตู' },
    gate: { sub: 'สถานะและประตู' },
    statemachine: { sub: 'สถานะและประตู' },
  });
})();
