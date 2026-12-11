/* SoundNode — เอาต์พุต + ความคิดเห็น
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* =====================================================================
   *  เอาต์พุต
   * ===================================================================== */
  DEFS.speaker = {
    title: 'ลำโพง', cat: 'output',
    desc: 'ส่งเสียงออก (ผ่านตัวจำกัดเสียงเพื่อถนอมหู)',
    inputs: ['เข้า'], outputs: [],
    params: [
      { key: 'vol', label: 'ความดัง', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.8, port: true },
      { key: 'mute', label: 'ปิดเสียง', kind: 'toggle', def: false, port: true },
    ],
    create(ctx, p, env) {
      const g = ctx.createGain(); g.gain.value = p.mute ? 0 : p.vol; g.connect(env.master);
      return { inputs: [g], outputs: [], set() { ramp(g.gain, p.mute ? 0 : p.vol, ctx); }, dispose() { g.disconnect(); } };
    },
  };

  /* ---------------- ความคิดเห็น ---------------- */
  DEFS.note = {
    title: 'ความคิดเห็น', cat: 'note',
    desc: 'กล่องข้อความอธิบายกราฟ',
    inputs: [], outputs: [],
    params: [{ key: 'text', label: '', kind: 'area', def: 'พิมพ์คำอธิบายตรงนี้…' }],
  };
  annotate({ speaker: { sub: 'ลำโพง' }, note: { sub: 'กล่องข้อความ' } });
})();
