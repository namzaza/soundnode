/* SoundNode — จุดเชื่อมอีเวนต์ (สีชมพู)
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* ---------------- จุดเชื่อมอีเวนต์ (สีชมพู) ---------------- */
  DEFS.ev_start = {
    title: 'เมื่อเริ่มทำงาน', cat: 'event',
    desc: 'ทำงานหนึ่งครั้งเมื่อเปิดกราฟหรือโหลดการทดลอง',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    params: [],
  };

  DEFS.ev_tick = {
    title: 'ทุก ๆ ช่วงเวลา', cat: 'event',
    desc: 'ตัวจับเวลา ทำงานซ้ำทุก ๆ กี่วินาที',
    inputs: [], outputs: [], vouts: ['ครั้งที่'], exec: { in: false, outs: [''] },
    params: [{ key: 'sec', label: 'ทุก ๆ (วินาที)', kind: 'num', def: 1, port: true }],
    poll(n, T) {
      const s = Math.max(0.02, +n.pe.sec || 1);
      if (n._next == null) n._next = T + s;
      if (T < n._next) return null;
      n._next = Math.max(n._next + s, T);
      n.vout[0] = (n.vout[0] || 0) + 1;
      return 0;
    },
    readout(n) { return `<b>ทำงานแล้ว</b> ${n.vout[0] || 0} ครั้ง`; },
  };

  DEFS.ev_var = {
    title: 'เมื่อตัวแปรกำหนดเองมีการเปลี่ยนแปลง', cat: 'event',
    desc: 'ทำงานเมื่อค่าตัวแปรกราฟเปลี่ยน ได้ค่าก่อนและหลังเปลี่ยน',
    inputs: [], outputs: [], vouts: ['ค่าก่อนเปลี่ยน', 'ค่าหลังเปลี่ยน'], exec: { in: false, outs: [''] },
    params: [{ key: 'name', label: 'ตัวแปร', kind: 'varselect', def: '', any: true, port: true, anyval: true, type: 'str' }],
    readout(n) { return n._evName == null ? '<span class="na">รอการเปลี่ยนแปลง</span>' : `<b>${esc(n._evName)}</b> ${nice(n.vout[0])} → ${nice(n.vout[1])}`; },
  };

  DEFS.ev_cross = {
    title: 'เมื่อค่าข้ามเกณฑ์', cat: 'event',
    desc: 'ทำงานเมื่อค่าขึ้นเกินหรือลงต่ำกว่าเกณฑ์ เช่น ความดังเสียง',
    inputs: [], outputs: [], exec: { in: false, outs: ['ขึ้นเกินเกณฑ์', 'ลงต่ำกว่าเกณฑ์'] },
    params: [
      { key: 'x', label: 'ค่า', kind: 'num', def: 0, port: true },
      { key: 'th', label: 'เกณฑ์', kind: 'num', def: 0, port: true },
      { key: 'hys', label: 'ช่วงกันสั่น', kind: 'num', def: 1 },
    ],
    poll(n) {
      const x = +n.pe.x, th = +n.pe.th, h = Math.abs(+n.pe.hys) / 2;
      const s = x > th + h ? 1 : x < th - h ? -1 : n._s || 0;
      if (s === 0 || s === n._s) return null;
      n._s = s;
      return s > 0 ? 0 : 1;
    },
    readout(n) { return n._s == null ? notYet : n._s > 0 ? '<b>ตอนนี้</b> เกินเกณฑ์' : '<b>ตอนนี้</b> ต่ำกว่าเกณฑ์'; },
  };

  DEFS.ev_key = {
    title: 'เมื่อกดแป้นพิมพ์', cat: 'event',
    desc: 'ทำงานเมื่อกดแป้นที่กำหนด (ใช้แทนคีย์ลัดเดิม)',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    params: [{ key: 'key', label: 'แป้น', kind: 'text', def: 'n' }],
  };

  DEFS.ev_button = {
    title: 'ปุ่มกด', cat: 'event',
    desc: 'มีปุ่มบนโหนด กดแล้วเริ่มทำงาน',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    params: [{ key: 'press', label: '', kind: 'button', text: '▶ กดเพื่อทำงาน', def: 0 }],
  };


  DEFS.ev_signal = {
    title: 'เมื่อได้รับสัญญาณ', cat: 'event',
    desc: 'ทำงานเมื่อมีการส่งสัญญาณของโปรเจกต์ชื่อนี้ (จากไฟล์ใดก็ได้ในโปรเจกต์) พร้อมค่าพารามิเตอร์',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    vouts: Array.from({ length: SIG_MAX }, (_, i) => `พารามิเตอร์ ${i + 1}`), vcount: (n) => +n.params.count || 0,
    vlabels(n, env) { const s = env && env.sigDef(n.params.name); return s ? s.params.map((p) => `${p.name} · ${sigTypeName(p.type)}`) : null; },
    params: [
      { key: 'name', label: 'สัญญาณ', kind: 'sigdef', def: '' },
      { key: 'count', label: '', kind: 'hidden', def: 0 },
    ],
    readout(n) {
      if (!n._got) return '<span class="na">รอสัญญาณ</span>';
      const c = +n.params.count || 0;
      return `<b>ได้รับ</b> ${n._got} ครั้ง${c ? ' · ' + n.vout.slice(0, c).map(nice).join(', ') : ''}${n._from ? `<br><span class="na">จากไฟล์ “${esc(n._from)}”</span>` : ''}`;
    },
  };

  DEFS.ev_timer = {
    title: 'เมื่อตัวจับเวลาเกิดผล', cat: 'event',
    desc: 'ทำงานทุกครั้งที่ช่วงเวลาในลำดับของตัวจับเวลาชื่อนี้ครบ',
    inputs: [], outputs: [], vouts: ['ลำดับ', 'ค่าวนซ้ำปัจจุบัน', 'วินาทีของลำดับนี้'], exec: { in: false, outs: ['เกิดผล', 'จบลำดับ (ไม่วนซ้ำ)'] },
    params: [TIMER],
    readout(n) { return n._got ? `<b>เกิดผล</b> ${n._got} ครั้ง · ลำดับ ${n.vout[0]} · รอบที่ ${n.vout[1]}` : '<span class="na">รอตัวจับเวลา</span>'; },
  };
  /* ---------------- อีเวนต์ใหม่: ปล่อยแป้น · เสียงเล่นจบ · ได้ยินโน้ต/ปรบมือ · MIDI ----------------
   * on: 'ชื่ออีเวนต์' + handle(n, data, env) → หมายเลขจุดออก (null = ไม่ทำงาน) — แอปส่งอีเวนต์ผ่าน env.emit() */
  DEFS.ev_keyup = {
    title: 'เมื่อปล่อยแป้นพิมพ์', cat: 'event',
    desc: 'ทำงานเมื่อปล่อยแป้นที่กำหนด — คู่กับ “เมื่อกดแป้นพิมพ์” เช่น กดค้างเล่นโน้ต ปล่อยแล้วหยุด',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    params: [{ key: 'key', label: 'แป้น', kind: 'text', def: 'n' }],
    on: 'keyup',
    handle(n, k) { if (String(n.params.key).toLowerCase() !== k) return null; n._got = (n._got || 0) + 1; return 0; },
    readout(n) { return n._got ? `<b>ปล่อยแป้น</b> ${n._got} ครั้ง` : '<span class="na">รอปล่อยแป้น</span>'; },
  };

  DEFS.ev_audioend = {
    title: 'เมื่อเสียงเล่นจบ', cat: 'event',
    desc: 'ทำงานเมื่อไฟล์เสียงเล่นจบ (จาก “เล่นไฟล์เสียง” หรือ “ไฟล์เสียง” ที่ไม่วนซ้ำ) — ต่อคิวเพลงถัดไป หรือประกาศทีละท่อน',
    inputs: [], outputs: [], vouts: ['ไฟล์ที่เล่นจบ'], vtypes: ['file'], exec: { in: false, outs: [''] },
    params: [{ key: 'file', label: 'ไฟล์ (ว่าง = ทุกไฟล์)', kind: 'text', def: '' }],
    on: 'audioend',
    handle(n, d) {
      const want = String(n.params.file || '').trim();
      if (want && d.name !== want && d.name.split('/').pop() !== want) return null;
      n.vout = [d.name]; n._got = (n._got || 0) + 1;
      return 0;
    },
    readout(n) { return n._got ? `<b>จบ</b> ${esc(String(n.vout[0]).split('/').pop())} · ${n._got} ครั้ง` : '<span class="na">รอเสียงเล่นจบ</span>'; },
  };

  DEFS.ev_pitch = {
    title: 'เมื่อได้ยินโน้ต / เสียงปรบมือ', cat: 'event',
    desc: 'ฟังเสียงที่ต่อเข้ามา (เช่น ไมโครโฟน) แล้วทำงานเมื่อได้ยินเสียงปรบมือ หรือโน้ตที่กำหนด — สวิตช์ปรบมือ เกมสั่งด้วยเสียง',
    inputs: ['เสียงเข้า'], outputs: ['ผ่าน'], vouts: ['ค่าที่วัดได้', 'โน้ตที่ได้ยิน'], vtypes: ['num', 'str'], exec: { in: false, outs: ['เมื่อตรงเงื่อนไข'] },
    params: [
      { key: 'mode', label: 'ฟังหา', kind: 'select', def: 'clap', options: [['clap', 'เสียงปรบมือ / เสียงกระแทก'], ['note', 'โน้ตที่กำหนด'], ['any', 'โน้ตใดก็ได้ (เปลี่ยนโน้ต)']] },
      { key: 'note', label: 'โน้ต / Hz', kind: 'text', def: 'A4', port: true },
      { key: 'cents', label: 'เพี้ยนได้ ± เซนต์', kind: 'num', def: 40 },
      { key: 'th', label: 'ดังอย่างน้อย dB', kind: 'range', min: -70, max: -5, step: 1, def: -40, port: true },
      { key: 'gap', label: 'เว้นระยะ (วินาที)', kind: 'num', def: 0.3 },
    ],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      return { inputs: [an], outputs: [an], an, buf: new Float32Array(1024), sr: ctx.sampleRate, dispose() { an.disconnect(); } };
    },
    poll(n, T) {
      const a = n.audio; a.an.getFloatTimeDomainData(a.buf);
      const rms = rmsOf(a.buf), db = 20 * Math.log10(rms + 1e-9);
      n._slow = n._slow == null ? db : n._slow * 0.95 + db * 0.05;
      const quiet = T - (n._last || 0) < Math.max(0.05, +n.params.gap || 0.3);
      if (n.params.mode === 'clap') {
        n.vout = [db, n.vout[1] || ''];
        const hit = db > +n.pe.th && db - n._slow > 10;
        if (hit && !quiet) { n._last = T; n._got = (n._got || 0) + 1; return 0; }
        return null;
      }
      if (db < +n.pe.th) { n._held = null; return null; }
      if ((n._k = (n._k || 0) + 1) % 2) return null;                 // ตรวจความถี่ทุก 2 เฟรม (ประหยัดเครื่อง)
      const p = detectPitch(a.buf, a.sr, 0.003); if (!p) return null;
      const m = hzMidi(p.f), nm = noteName(m);
      n.vout = [p.f, nm];
      if (n.params.mode === 'any') {
        if (nm === n._held || quiet) return null;
        n._held = nm; n._last = T; n._got = (n._got || 0) + 1; return 0;
      }
      const want = parseNote(n.pe.note); if (want == null) return null;
      const off = Math.abs(m - want) * 100, ok = off <= Math.abs(+n.params.cents || 40);
      if (!ok) { n._held = null; return null; }
      if (n._held || quiet) return null;
      n._held = nm; n._last = T; n._got = (n._got || 0) + 1; return 0;
    },
    readout(n) {
      const v = n.vout || [];
      const now = n.params.mode === 'clap' ? `ระดับ ${isFinite(v[0]) ? (+v[0]).toFixed(0) : '—'} dB` : v[1] ? `ได้ยิน <b>${esc(v[1])}</b> ${(+v[0]).toFixed(1)} Hz` : 'ยังไม่ได้ยินโน้ต';
      return `${now}${n._got ? ` · <b>ทำงาน</b> ${n._got} ครั้ง` : ''}`;
    },
  };

  DEFS.ev_midi = {
    title: 'เมื่อรับสัญญาณ MIDI', cat: 'event',
    desc: 'ทำงานเมื่อกด/ปล่อยคีย์บนคีย์บอร์ดดนตรี MIDI จริงที่ต่อกับเครื่อง (Chrome / Edge) ได้เลขโน้ต ความถี่ และความแรง',
    inputs: [], outputs: [], vouts: ['โน้ต (MIDI)', 'ความถี่ Hz', 'ความแรง (0–127)', 'ชื่อโน้ต'], vtypes: ['int', 'num', 'int', 'str'],
    exec: { in: false, outs: ['กดโน้ต', 'ปล่อยโน้ต'] },
    params: [{ key: 'ch', label: 'ช่อง (0 = ทุกช่อง)', kind: 'num', def: 0, type: 'int' }],
    create(ctx, p, env) { midiStart(env); return { inputs: [], outputs: [], dispose() { midiStop(); } }; },
    on: 'midi',
    handle(n, d) {
      const ch = Math.round(+n.params.ch || 0); if (ch && d.ch !== ch) return null;
      n.vout = [d.note, midiHz(d.note), d.vel, noteName(d.note)]; n._got = (n._got || 0) + 1;
      return d.on ? 0 : 1;
    },
    readout(n) {
      const st = midiHub.state;
      if (st === 'none') return '<span class="na">เบราว์เซอร์นี้ไม่รองรับ MIDI (ใช้ Chrome / Edge)</span>';
      if (st === 'denied') return '<span class="na">ไม่ได้รับอนุญาตให้ใช้ MIDI</span>';
      return n._got ? `<b>${esc(n.vout[3])}</b> (${n.vout[0]}) · แรง ${n.vout[2]} · ${n._got} ครั้ง` : '<span class="na">รอคีย์ MIDI…</span>';
    },
  };

  // กลุ่มย่อยในคลังโหนด + ประเภทข้อมูลของจุดออก
  annotate({
    ev_start: { sub: 'เริ่มและเวลา' },
    ev_tick: { sub: 'เริ่มและเวลา', vtypes: ['int'] },
    ev_timer: { sub: 'เริ่มและเวลา', vtypes: ['int', 'int', 'num'] },
    ev_key: { sub: 'แป้นพิมพ์ ปุ่ม และ MIDI' },
    ev_keyup: { sub: 'แป้นพิมพ์ ปุ่ม และ MIDI' },
    ev_button: { sub: 'แป้นพิมพ์ ปุ่ม และ MIDI' },
    ev_midi: { sub: 'แป้นพิมพ์ ปุ่ม และ MIDI' },
    ev_var: { sub: 'ค่าและตัวแปร', vtypes: (n, env) => { const t = (n.params.name && env && !env.srcType(n, 'name') && env.varType(n.params.name)) || 'any'; return [t, t]; } },
    ev_cross: { sub: 'ค่าและตัวแปร' },
    ev_audioend: { sub: 'เสียง' },
    ev_pitch: { sub: 'เสียง' },
    ev_signal: { sub: 'สัญญาณของโปรเจกต์', vtypes: (n, env) => { const s = env && env.sigDef(n.params.name); return s ? s.params.map((p) => sigType(p.type)) : []; } },
  });
})();
