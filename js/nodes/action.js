/* SoundNode — จุดเชื่อมดำเนินการ (สีเขียว)
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* ---------------- จุดเชื่อมดำเนินการ (สีเขียว) ---------------- */
  DEFS.setvar = {
    title: 'ตั้งค่าตัวแปรโหนดกราฟ', cat: 'action',
    desc: 'เขียนค่าลงตัวแปรกราฟ เมื่อเส้นดำเนินการมาถึง',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'ชื่อตัวแปร', kind: 'varselect', def: '', port: true, anyval: true, type: 'str' },
      { key: 'value', label: 'ค่าตัวแปร', kind: 'num', def: 0, port: true, anyval: true },
      { key: 'fire', label: 'ทำให้เกิดอีเวนต์', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่'] },
    ],
    run(n, env) { n._last = env.setVar(n.pe.name, n.pe.value, !!n.pe.fire); return 0; },   // แปลงตามประเภทตัวแปร (ค่าที่พิมพ์เอง)
    readout(n) { return n._last == null ? notYet : `<b>${esc(n.pe.name)}</b> ← ${nice(n._last)}`; },
  };

  DEFS.addvar = {
    title: 'เพิ่มค่าตัวแปร', cat: 'action',
    desc: 'บวกค่าเข้าตัวแปรกราฟ เช่น ตัวนับจำนวนครั้ง',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'ชื่อตัวแปร', kind: 'varselect', def: '', port: true, anyval: true, type: 'str' },
      { key: 'by', label: 'เพิ่มทีละ', kind: 'num', def: 1, port: true },
    ],
    run(n, env) { n._last = env.addVar(n.pe.name, +n.pe.by); return 0; },
    readout(n) { return n._last == null ? notYet : `<b>${esc(n.pe.name)}</b> = ${nice(n._last)}`; },
  };

  DEFS.setlocal = {
    title: 'ตั้งค่าตัวแปรเฉพาะที่', cat: 'action',
    desc: 'สร้าง/เขียนตัวแปรภายในกราฟ (ไม่บันทึกลงไฟล์)',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'ชื่อ', kind: 'text', def: 'x' },
      { key: 'value', label: 'ค่าใหม่', kind: 'num', def: 0, port: true, anyval: true },
    ],
    run(n, env) { const v = n.pe.value; n._last = Array.isArray(v) ? v.slice() : typeof v === 'string' && (v.trim() === '' || !isFinite(v)) ? v : +v; env.locals.set(n.pe.name, n._last); return 0; },
    readout(n) { return n._last == null ? notYet : `<b>${esc(n.pe.name)}</b> ← ${nice(n._last)}`; },
  };

  DEFS.print = {
    title: 'แสดงข้อความ', cat: 'action',
    desc: 'แสดงข้อความแจ้งเตือนบนจอ (พร้อมค่าตัวเลขได้)',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'text', label: 'ข้อความ', kind: 'text', def: 'ค่าตอนนี้ =' },
      { key: 'value', label: 'ค่า', kind: 'num', def: 0, port: true, anyval: true },
      { key: 'show', label: 'แสดงค่าด้วย', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่'] },
    ],
    run(n, env) {
      n._last = n.pe.text + (n.pe.show ? ' ' + nice(n.pe.value) : '');
      env.toast(n._last);
      env.log(n._last, 'info', n);
      return 0;
    },
    readout(n) { return n._last == null ? notYet : esc(n._last); },
  };

  DEFS.printstr = {
    title: 'พิมพ์สตริง', cat: 'action',
    desc: 'พิมพ์ข้อความลงบันทึก (Log) ที่แผงขวา ใส่ {x} {y} เพื่อแทรกค่า',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'text', label: 'สตริง', kind: 'text', def: 'ค่า x = {x}' },
      { key: 'x', label: 'ค่า {x}', kind: 'num', def: 0, port: true, anyval: true },
      { key: 'y', label: 'ค่า {y}', kind: 'num', def: 0, port: true, anyval: true },
      { key: 'level', label: 'ระดับ', kind: 'select', def: 'info', options: [['info', 'ข้อมูล'], ['warn', 'คำเตือน'], ['error', 'ข้อผิดพลาด']] },
      { key: 'screen', label: 'แสดงบนจอด้วย', kind: 'toggle', def: false, labels: ['ใช่', 'ไม่'] },
    ],
    run(n, env) {
      const s = String(n.pe.text).replace(/\{x\}/g, nice(n.pe.x)).replace(/\{y\}/g, nice(n.pe.y));
      n._last = s;
      env.log(s, n.pe.level, n);
      if (n.pe.screen) env.toast(s);
      return 0;
    },
    readout(n) { return n._last == null ? notYet : esc(n._last); },
  };

  DEFS.play = {
    title: 'เล่นโน้ต', cat: 'action',
    desc: 'เล่นเสียงสั้น ๆ หนึ่งครั้งเมื่อเส้นดำเนินการมาถึง',
    inputs: [], outputs: ['เสียงออก'], exec: { in: true, outs: [''] },
    params: [
      { key: 'wave', label: 'รูปคลื่น', kind: 'select', def: 'triangle',
        options: [['sine', 'ไซน์'], ['triangle', 'สามเหลี่ยม'], ['square', 'สี่เหลี่ยม'], ['sawtooth', 'ฟันเลื่อย']] },
      { key: 'freq', label: 'ความถี่ Hz', kind: 'range', min: 50, max: 2000, log: true, step: 0.01, def: 440, port: true },
      { key: 'dur', label: 'ยาว (วินาที)', kind: 'num', def: 0.5, port: true },
      { key: 'amp', label: 'ความดัง', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.5, port: true },
    ],
    create(ctx, p) {
      const out = ctx.createGain();
      return {
        inputs: [], outputs: [out],
        play() {
          const t = ctx.currentTime + 0.005, d = Math.max(0.05, +p.dur || 0.5);
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = p.wave; o.frequency.value = p.freq;
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(p.amp, t + 0.012);
          g.gain.setTargetAtTime(0, t + 0.012, d / 4);
          o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.3);
          o.onended = () => { o.disconnect(); g.disconnect(); };
        },
        dispose() { out.disconnect(); },
      };
    },
    run(n) { n.audio.play(); n._last = n.pe.freq; return 0; },
    readout(n) { return n._last == null ? notYet : `<b>เล่น</b> ${fmtV(n._last)} Hz`; },
  };


  DEFS.list_insert = {
    title: 'แทรกค่าลงในรายการ', cat: 'action',
    desc: 'แทรกค่าใหม่ที่ตำแหน่ง ID (ค่าเดิมเลื่อนไปทีละช่อง) · ID −1 = ต่อท้าย',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [LIST, { key: 'index', label: 'ID แทรก', kind: 'num', def: -1, port: true }, VALUE()],
    run(n, env) {
      const v = val(n.pe.value); let at = 0;
      return listDo(n, env, (a) => { at = ID(n.pe.index); if (at < 0 || at > a.length) at = a.length; a.splice(at, 0, v); }, () => `<b>${esc(lname(n))}[${at}]</b> ← ${nice(v)}`);
    },
    readout: listRO,
  };

  DEFS.list_set = {
    title: 'ตั้งค่าให้กับรายการ', cat: 'action',
    desc: 'เขียนทับค่าที่ตำแหน่ง ID ที่มีอยู่แล้ว',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [LIST, { key: 'index', label: 'ID ตั้งค่า', kind: 'num', def: 0, port: true }, VALUE()],
    run(n, env) {
      const v = val(n.pe.value), i = ID(n.pe.index);
      return listDo(n, env, (a) => { if (i < 0 || i >= a.length) return outOf(i, a); a[i] = v; }, () => `<b>${esc(lname(n))}[${i}]</b> = ${nice(v)}`);
    },
    readout: listRO,
  };

  DEFS.list_remove = {
    title: 'ลบค่าออกจากรายการ', cat: 'action',
    desc: 'ลบค่าตาม ID หรือตามค่า (ตัวแรกที่พบ) ค่าที่อยู่หลังเลื่อนขึ้นมาแทน',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      LIST,
      { key: 'mode', label: 'ลบตาม', kind: 'select', def: 'id', options: [['id', 'ID'], ['value', 'ค่า (ตัวแรกที่พบ)']] },
      { key: 'index', label: 'ID', kind: 'num', def: 0, port: true },
      VALUE(),
    ],
    run(n, env) {
      let i = 0, v = 0;
      return listDo(n, env, (a) => {
        if (n.pe.mode === 'value') { i = findIdx(a, n.pe.value); if (i < 0) return `ไม่พบค่า ${nice(val(n.pe.value))} ในรายการ`; }
        else { i = ID(n.pe.index); if (i < 0 || i >= a.length) return outOf(i, a); }
        v = a.splice(i, 1)[0];
      }, () => `ลบ <b>ID ${i}</b> (ค่า ${nice(v)})`);
    },
    readout: listRO,
  };

  DEFS.list_clear = {
    title: 'ล้างรายการ', cat: 'action',
    desc: 'ลบทุกค่าในรายการ ให้เหลือรายการว่าง',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [LIST],
    run(n, env) { return listDo(n, env, (a) => { a.length = 0; }, () => `<b>${esc(lname(n))}</b> ว่างแล้ว`); },
    readout: listRO,
  };

  /* ---------------- เล่นไฟล์เสียงหนึ่งครั้ง (รับชื่อไฟล์จากรายการได้) ---------------- */
  DEFS.playfile = {
    title: 'เล่นไฟล์เสียง', cat: 'action',
    desc: 'เล่นไฟล์เสียงหนึ่งครั้งเมื่อเส้นขาวมาถึง ชื่อไฟล์ต่อมาจากรายการได้ เล่นจบแล้วไปทาง “เมื่อเล่นจบ”',
    inputs: [], outputs: ['เสียงออก'], exec: { in: true, outs: ['ทำต่อทันที', 'เมื่อเล่นจบ'] },
    params: [
      { key: 'file', label: 'ไฟล์', kind: 'file', def: '', port: true, anyval: true },
      { key: 'amp', label: 'ความดัง', kind: 'range', min: 0, max: 1.5, step: 0.01, def: 1, port: true },
      { key: 'cut', label: 'หยุดเสียงเดิมก่อน', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่ (เล่นซ้อน)'] },
    ],
    create(ctx, p, env) {
      const out = ctx.createGain(); out.gain.value = p.amp;
      let cur = null, dead = false;
      const stop = () => { if (!cur) return; const s = cur; cur = null; s.onended = null; try { s.stop(); } catch (e) {} s.disconnect(); };
      return {
        inputs: [], outputs: [out],
        // โหลดล่วงหน้าเมื่อชื่อไฟล์เปลี่ยน (เช่น สถานีถัดไป) → ตอนเล่นจริงไม่ต้องรอ
        set(k, v) { if (k === 'amp') ramp(out.gain, v, ctx); else if (k === 'file' && v) AudioStore.get(ctx, String(v)); },
        play(name, done) {
          const run = env.runId;
          AudioStore.get(ctx, name).then((buf) => {
            if (dead || run !== env.runId) return;            // หยุดกราฟระหว่างโหลดไฟล์ → ไม่เล่น
            if (!buf) { done(null); return; }
            if (p.cut) stop();
            const s = ctx.createBufferSource(); s.buffer = buf; s.connect(out); s.start();
            s.onended = () => { s.disconnect(); if (cur === s) cur = null; env.emit('audioend', { name }); };   // → อีเวนต์ “เมื่อเสียงเล่นจบ”
            cur = s; done(buf.duration, s);
          });
        },
        isCur: (s) => cur === s,
        playing: () => !!cur,
        stop, runReset: stop,
        dispose() { dead = true; stop(); out.disconnect(); },
      };
    },
    run(n, env) {
      const name = String(n.pe.file == null ? '' : n.pe.file).trim();
      if (!name || name === '0') { n._st = 'ยังไม่ได้เลือกไฟล์'; env.log(`${n.title}: ยังไม่ได้เลือกไฟล์เสียง`, 'warn', n); return 0; }
      n._name = name; n._st = 'กำลังโหลด…';
      n.audio.play(name, (dur, src) => {
        if (dur == null) { n._st = 'ไม่พบไฟล์'; env.log(`${n.title}: ไม่พบไฟล์ ${name} (ต้องเปิดผ่าน localhost)`, 'warn', n); return; }
        n._st = null; n._dur = dur; n._plays = (n._plays || 0) + 1;
        // เล่นจบ → ทาง “เมื่อเล่นจบ” (ถ้าถูกเสียงใหม่ตัดกลางคัน จะไม่ไปทางนี้)
        env.later(dur, n, 1, () => !n.params.cut || n.audio.isCur(src) || !n.audio.playing());
      });
      return 0;
    },
    readout(n) {
      if (n._st) return `<span class="na">${esc(n._st)}</span>`;
      if (!n._name) return notYet;
      const f = n._name.split('/').pop();
      return `${n.audio.playing() ? '▶' : '■'} <b>${esc(f)}</b> · ${n._dur.toFixed(1)} s`;
    },
  };

  /* ---------------- อ่านออกเสียง (เสียงอ่านของเบราว์เซอร์ Web Speech) ---------------- */
  const TTS = window.speechSynthesis || null;
  let ttsVoices = [];
  const ttsHold = new Set();
  const loadVoices = () => { if (TTS) ttsVoices = TTS.getVoices() || []; };
  if (TTS) { loadVoices(); TTS.addEventListener && TTS.addEventListener('voiceschanged', loadVoices); }
  // เลือกเสียงที่ดีที่สุดของภาษา: เสียงธรรมชาติ (Natural/Online) ก่อน
  const pickVoice = (lang) => {
    const L = lang.toLowerCase(), base = L.split('-')[0];
    const vs = ttsVoices.filter((v) => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(base));
    const exact = vs.filter((v) => v.lang.toLowerCase().replace('_', '-') === L);
    const pool = exact.length ? exact : vs;
    return pool.find((v) => /natural|online|premium/i.test(v.name)) || pool[0] || null;
  };
  const LANGS = [['th-TH', 'ไทย'], ['en-US', 'อังกฤษ (US)'], ['en-GB', 'อังกฤษ (UK)'], ['ja-JP', 'ญี่ปุ่น'], ['zh-CN', 'จีน'], ['ko-KR', 'เกาหลี'], ['fr-FR', 'ฝรั่งเศส'], ['de-DE', 'เยอรมัน']];
  DEFS.speak = {
    title: 'อ่านออกเสียง', cat: 'action',
    desc: 'อ่านข้อความออกเสียงด้วยเสียงอ่านของเบราว์เซอร์ · ใส่ {x} ในข้อความเพื่อแทนด้วยค่าที่ต่อเข้ามา',
    inputs: [], outputs: [], exec: { in: true, outs: ['ทำต่อทันที', 'เมื่ออ่านจบ'] },
    params: [
      { key: 'text', label: 'ข้อความ', kind: 'area', def: 'สวัสดีครับ ค่าตอนนี้คือ {x}' },
      { key: 'x', label: 'ค่า {x}', kind: 'anyval', def: 0, port: true, anyval: true },
      { key: 'lang', label: 'ภาษา', kind: 'select', def: 'th-TH', options: LANGS },
      { key: 'rate', label: 'ความเร็ว ×', kind: 'range', min: 0.5, max: 2, step: 0.05, def: 1, port: true },
      { key: 'pitch', label: 'ระดับเสียง', kind: 'range', min: 0, max: 2, step: 0.05, def: 1, port: true },
      { key: 'vol', label: 'ความดัง', kind: 'range', min: 0, max: 1, step: 0.01, def: 1, port: true },
      { key: 'cut', label: 'หยุดประโยคเดิมก่อน', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่ (ต่อคิว)'] },
    ],
    create(ctx, p, env) {
      let mine = 0;
      return {
        inputs: [], outputs: [],
        running: () => env.running(),
        add() { mine++; }, done() { mine = Math.max(0, mine - 1); },
        speaking: () => mine > 0,
        runReset() { if (mine && TTS) TTS.cancel(); },
        dispose() { if (mine && TTS) TTS.cancel(); },
      };
    },
    run(n, env) {
      const x = n.pe.x, xs = Array.isArray(x) ? x.join(', ') : typeof x === 'number' ? String(+x.toFixed(4)) : String(x == null ? '' : x);
      const text = String(n.pe.text).replace(/\{x\}/g, xs).trim();
      n._text = text;
      if (!TTS) { n._err = 'เบราว์เซอร์นี้ไม่มีเสียงอ่าน'; env.log(`${n.title}: ${n._err}`, 'warn', n); return 0; }
      if (!text) return 0;
      if (!n.audio.running()) { n._err = 'หยุดอยู่ — กด ▶ รัน'; return 0; }
      loadVoices();
      const v = pickVoice(n.pe.lang);
      if (!v && ttsVoices.length) { n._err = `ไม่มีเสียงอ่าน${(LANGS.find((l) => l[0] === n.pe.lang) || ['', n.pe.lang])[1]}ในเครื่องนี้ (ลองเบราว์เซอร์ Edge)`; env.log(`${n.title}: ${n._err}`, 'warn', n); }
      else n._err = null;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = n.pe.lang; if (v) u.voice = v;
      u.rate = clamp(+n.pe.rate || 1, 0.1, 4); u.pitch = clamp(+n.pe.pitch, 0, 2); u.volume = clamp(+n.pe.vol, 0, 1);
      n._voice = v ? v.name : n.pe.lang;
      let ended = false;
      ttsHold.add(u);                     // Chrome: ต้องเก็บอ้างอิงไว้ ไม่งั้น onend อาจไม่ถูกเรียก
      const end = () => { if (ended) return; ended = true; ttsHold.delete(u); n.audio.done(); env.later(0, n, 1); };
      u.onend = end; u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') env.log(`${n.title}: อ่านไม่สำเร็จ (${e.error})`, 'warn', n); ended = true; ttsHold.delete(u); n.audio.done(); };
      if (n.pe.cut) TTS.cancel();
      n.audio.add(); n._count = (n._count || 0) + 1;
      TTS.speak(u);
      return 0;
    },
    readout(n) {
      if (n._err) return `<span class="na">${esc(n._err)}</span>`;
      if (!n._text) return notYet;
      return `${n.audio.speaking() ? '🔊' : '■'} “${esc(n._text.length > 40 ? n._text.slice(0, 40) + '…' : n._text)}”<br><span class="na">${esc(n._voice || '')}</span>`;
    },
  };

  /* ---------------- บันทึกเสียง (เก็บเป็นไฟล์ WAV ในเครื่อง เล่นต่อด้วย “เล่นไฟล์เสียง”) ---------------- */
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
        const l = clamp(L[i], -1, 1), r = clamp(R[i], -1, 1);
        dv.setInt16(o, l < 0 ? l * 0x8000 : l * 0x7fff, true); dv.setInt16(o + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true); o += 4;
      }
    }
    return buf;
  }
  DEFS.recorder = {
    title: 'บันทึกเสียง', cat: 'action',
    desc: 'บันทึกเสียงที่ต่อเข้ามา (เช่น ไมโครโฟน) เป็นไฟล์ WAV ในเครื่อง → ต่อ ◆ ชื่อไฟล์ เข้า “เล่นไฟล์เสียง” เพื่อเล่นกลับ',
    inputs: ['เสียงเข้า'], outputs: ['ผ่าน'], vouts: ['ชื่อไฟล์', 'ความยาว s', 'กำลังบันทึก (1/0)'],
    exec: { in: true, outs: ['ทำต่อทันที', 'เมื่อบันทึกเสร็จ'] },
    params: [
      { key: 'name', label: 'ชื่อไฟล์', kind: 'text', def: 'เสียงบันทึก1' },
      { key: 'mode', label: 'คำสั่ง', kind: 'select', def: 'toggle', options: [['start', 'เริ่มบันทึก'], ['stop', 'หยุดและเก็บไฟล์'], ['toggle', 'สลับ เริ่ม / หยุด']] },
      { key: 'max', label: 'บันทึกนานสุด (วินาที)', kind: 'num', def: 5, port: true },
      { key: 'dl', label: 'ไฟล์', kind: 'button', text: '⬇ ดาวน์โหลด WAV', act: 'download' },
    ],
    create(ctx, p, env) {
      const inp = ctx.createGain(), out = ctx.createGain();
      inp.connect(out);
      const sp = ctx.createScriptProcessor(4096, 2, 2), sink = ctx.createGain(); sink.gain.value = 0;
      inp.connect(sp); sp.connect(sink); sink.connect(ctx.destination);
      const R = { on: false, chunks: [[], []], len: 0, max: 0, done: null, file: '', dur: 0, bytes: null, saving: false };
      const finish = () => {
        if (!R.on) return;
        R.on = false;
        const secs = R.len / ctx.sampleRate, cb = R.done; R.done = null;
        if (secs < 0.05) { env.toast('ยังไม่มีเสียงเข้า — ต่อไมโครโฟนเข้า ● เสียงเข้า แล้วกด ▶ รัน'); R.chunks = [[], []]; return; }
        const name = String(p.name || 'เสียงบันทึก').trim() + '.wav';
        R.bytes = encodeWav(R.chunks, R.len, ctx.sampleRate); R.chunks = [[], []]; R.saving = true;
        AudioStore.put(ctx, name, R.bytes).then(() => {
          R.saving = false; R.file = name; R.dur = secs;
          env.log(`บันทึกเสียง ${secs.toFixed(1)} s เป็น “${name}” แล้ว`, 'sys');
          cb && cb();
        });
      };
      sp.onaudioprocess = (e) => {
        if (!R.on) return;
        const b = e.inputBuffer;
        for (let c = 0; c < 2; c++) R.chunks[c].push(new Float32Array(b.getChannelData(Math.min(c, b.numberOfChannels - 1))));
        R.len += b.length;
        if (R.len >= ctx.sampleRate * R.max) finish();
      };
      return {
        inputs: [inp], outputs: [out],
        // ชื่อ recStart/recStop: ห้ามใช้ start() เพราะแอปเรียก start(t) ของทุกโหนดตอนซิงก์เฟส
        recStart(max, done) { R.chunks = [[], []]; R.len = 0; R.max = clamp(+max || 5, 0.2, 600); R.done = done; R.on = true; },
        recStop: finish, runReset() { if (R.on) finish(); },   // หยุดกราฟขณะบันทึก → เก็บส่วนที่บันทึกไว้
        info: () => ({ on: R.on, t: R.len / ctx.sampleRate, max: R.max, file: R.file, dur: R.dur, saving: R.saving, running: ctx.state === 'running' }),
        download() {
          if (!R.bytes) { env.toast('ยังไม่มีเสียงที่บันทึก'); return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([R.bytes], { type: 'audio/wav' })); a.download = R.file || 'บันทึก.wav';
          document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        },
        dispose() { R.on = false; sp.onaudioprocess = null; inp.disconnect(); sp.disconnect(); sink.disconnect(); out.disconnect(); },
      };
    },
    run(n, env) {
      const i = n.audio.info();
      const mode = n.pe.mode === 'toggle' ? (i.on ? 'stop' : 'start') : n.pe.mode;
      if (mode === 'start') {
        if (!i.running) env.toast('กด ▶ รัน ก่อน จึงจะบันทึกได้');
        n.audio.recStart(n.pe.max, () => env.later(0, n, 1));
      } else n.audio.recStop();
      return 0;
    },
    compute(n) { const i = n.audio.info(); return [i.file, i.dur, i.on ? 1 : 0]; },
    readout(n) {
      const i = n.audio.info();
      if (i.on) return `<b style="color:#f0584e">⏺ กำลังบันทึก</b> ${i.t.toFixed(1)} / ${i.max} s`;
      if (i.saving) return '<span class="na">กำลังเก็บไฟล์…</span>';
      return i.file ? `■ <b>${esc(i.file)}</b> · ${i.dur.toFixed(1)} s` : '<span class="na">ยังไม่ได้บันทึก</span>';
    },
  };

  DEFS.signal = {
    title: 'ส่งสัญญาณ', cat: 'action',
    desc: 'ส่งสัญญาณของโปรเจกต์พร้อมพารามิเตอร์ → “เมื่อได้รับสัญญาณ” ชื่อเดียวกันทำงาน ทุกไฟล์ที่เปิดอยู่ในโปรเจกต์',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'สัญญาณ', kind: 'sigdef', def: '' },
      ...itemParams('p', SIG_MAX, (i) => `พารามิเตอร์ ${i + 1}`, { kind: 'anyval', anyval: true }),
      { key: 'count', label: '', kind: 'hidden', def: 0 },
    ],
    plabel: sigParamLabel,
    run(n, env) {
      const s = env.sigDef(n.pe.name);
      if (!s) { n._err = n.pe.name ? `ไม่มีสัญญาณ “${n.pe.name}” ในโปรเจกต์` : 'ยังไม่ได้เลือกสัญญาณ'; env.log(`${n.title}: ${n._err} — สร้างที่เมนู ☰ → การจัดการสัญญาณของโปรเจกต์`, 'warn', n); return 0; }
      const vals = s.params.map((p, i) => sigCoerce(n.pe['p' + i], p.type));
      const reached = env.signal(s.name, vals);
      n._err = null; n._last = vals; n._sent = (n._sent || 0) + 1; n._files = reached;
      return 0;
    },
    readout(n) {
      if (n._err) return `<span class="na">${esc(n._err)}</span>`;
      if (n._last == null) return notYet;
      return `<b>ส่ง “${esc(n.pe.name)}”</b> ${n._sent} ครั้ง${n._last.length ? ' · ' + n._last.map(nice).join(', ') : ''}${n._files > 1 ? `<br><span class="na">ถึง ${n._files} ไฟล์ที่เปิดอยู่</span>` : ''}`;
    },
  };

  DEFS.timer_start = {
    title: 'เริ่มตัวจับเวลา', cat: 'action',
    desc: 'เริ่ม (หรือเริ่มใหม่) ตัวจับเวลาตามชื่อ เดินตามลำดับวินาทีในรายการ แต่ละช่วงครบ → “เมื่อตัวจับเวลาเกิดผล”',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'ชื่อตัวจับเวลา', kind: 'text', def: 'ตัวจับเวลา1' },
      // รับเฉพาะรายการตัวเลข: ต้องต่อเส้นจาก “ประกอบรายการ” หรือ “รับตัวแปรโหนดกราฟ” ที่เป็นตัวแปรรายการ
      { key: 'list', label: 'ลำดับ (รายการวินาที)', kind: 'wire', def: null, port: true, anyval: true, listOnly: true, hint: 'ต่อเส้นจาก ประกอบรายการ / ตัวแปรรายการ' },
      { key: 'loop', label: 'วนซ้ำ', kind: 'toggle', def: false, port: true, labels: ['ใช่', 'ไม่'] },
    ],
    run(n, env) {
      const a = n.pe.list;
      if (!Array.isArray(a)) { n._last = null; n._err = 'ยังไม่ได้ต่อรายการวินาที'; env.log(`${n.title}: ต้องต่อเส้น ◆ ลำดับ จาก “ประกอบรายการ” หรือตัวแปรรายการ (ค่าเดียว = จับเวลาครั้งเดียว)`, 'warn', n); return 0; }
      const bad = a.filter((x) => typeof val(x) !== 'number' || !(val(x) > 0));
      const seq = a.map(val).filter((x) => typeof x === 'number' && x > 0);
      if (bad.length) env.log(`${n.title}: ข้ามค่าที่ไม่ใช่ตัวเลขบวก ${nice(bad)} — ลำดับต้องเป็นวินาที เช่น 10, 3, 8`, 'warn', n);
      if (!seq.length) { n._last = null; n._err = 'รายการไม่มีวินาทีที่ใช้ได้'; return 0; }
      env.timerStart(String(n.pe.name), seq, !!n.pe.loop);
      n._last = seq; n._err = null;
      return 0;
    },
    readout(n) {
      if (n._err) return `<span class="na">${esc(n._err)}</span>`;
      if (n._last == null) return notYet;
      const t = window.SN_TIMERS && window.SN_TIMERS.info(String(n.pe.name));
      return `<b>${esc(n.pe.name)}</b> ${nice(n._last)} s${n.pe.loop ? ' ⟲' : ''}` + (t ? ` · ${t.paused ? '❚❚ หยุดชั่วคราว' : '▶ ลำดับ ' + t.i}` : ' · <span class="na">จบแล้ว</span>');
    },
  };

  DEFS.timer_ctl = {
    title: 'หยุดตัวจับเวลา', cat: 'action',
    desc: 'หยุดถาวร หยุดชั่วคราว หรือทำต่อ ตัวจับเวลาตามชื่อ',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      TIMER,
      { key: 'mode', label: 'คำสั่ง', kind: 'select', def: 'stop', options: [['stop', 'หยุดถาวร'], ['pause', 'หยุดชั่วคราว'], ['resume', 'ทำต่อ'], ['toggle', 'สลับ หยุดชั่วคราว / ทำต่อ']] },
    ],
    run(n, env) {
      const r = env.timerCtl(String(n.pe.name), n.pe.mode);
      n._last = r || 'ไม่มีตัวจับเวลาชื่อนี้ทำงานอยู่';
      return 0;
    },
    readout(n) { return n._last == null ? notYet : `<b>${esc(n.pe.name)}</b> ${esc(n._last)}`; },
  };
  // กลุ่มย่อยในคลังโหนด + ประเภทข้อมูลของช่อง/จุดออก
  const varT = (n, env) => (env && !env.srcType(n, 'name') && n.params.name && env.varType(n.params.name)) || 'any';
  annotate({
    setvar: { sub: 'ตัวแปร', rebuildOn: ['name'], ptype: (n, d, env) => (d.key === 'value' ? varT(n, env) : null), p: { value: { kind: 'anyval' } } },
    addvar: { sub: 'ตัวแปร' },
    setlocal: { sub: 'ตัวแปร', p: { value: { kind: 'anyval' } } },
    list_insert: { sub: 'รายการ', rebuildOn: ['list'], p: { index: { type: 'int' } } },
    list_set: { sub: 'รายการ', rebuildOn: ['list'], p: { index: { type: 'int' } } },
    list_remove: { sub: 'รายการ', rebuildOn: ['list'], p: { index: { type: 'int' } } },
    list_clear: { sub: 'รายการ' },
    print: { sub: 'ข้อความและบันทึก' },
    printstr: { sub: 'ข้อความและบันทึก' },
    play: { sub: 'เสียง' },
    playfile: { sub: 'เสียง', p: { file: { type: 'file' } } },
    speak: { sub: 'เสียง' },
    recorder: { sub: 'เสียง', vtypes: ['file', 'num', 'bool'] },
    timer_start: { sub: 'ตัวจับเวลา', p: { list: { type: 'list_num' } } },
    timer_ctl: { sub: 'ตัวจับเวลา' },
    signal: { sub: 'สัญญาณของโปรเจกต์', ptype: (n, d, env) => { if (d.item == null) return null; const s = env && env.sigDef(n.params.name), p = s && s.params[d.item]; return p ? sigType(p.type) : 'any'; } },
  });
})();
