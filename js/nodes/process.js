/* SoundNode — ประมวลผลเสียง + รวมคลื่น
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  DEFS.aswitch = {
    title: 'สวิตช์เสียง 2 ทาง', cat: 'process',
    desc: 'ส่งเสียงไปทาง จริง หรือ เท็จ',
    inputs: ['เข้า'], outputs: ['จริง', 'เท็จ'],
    params: [{ key: 'cond', label: 'เงื่อนไข', kind: 'toggle', def: true, port: true, labels: ['จริง', 'เท็จ'] }],
    create(ctx, p) {
      const inp = ctx.createGain(), gt = ctx.createGain(), gf = ctx.createGain();
      inp.connect(gt); inp.connect(gf);
      const apply = () => { ramp(gt.gain, p.cond ? 1 : 0, ctx, 0.01); ramp(gf.gain, p.cond ? 0 : 1, ctx, 0.01); };
      gt.gain.value = p.cond ? 1 : 0; gf.gain.value = p.cond ? 0 : 1;
      return { inputs: [inp], outputs: [gt, gf], set: apply, dispose() { inp.disconnect(); gt.disconnect(); gf.disconnect(); } };
    },
  };

  DEFS.aswitchN = {
    title: 'สวิตช์เสียงหลายทาง', cat: 'process',
    desc: 'เลือกส่งเสียงไป 1 ใน 4 ทาง',
    inputs: ['เข้า'], outputs: ['ทาง 1', 'ทาง 2', 'ทาง 3', 'ทาง 4'],
    params: [{ key: 'sel', label: 'เลือกทาง', kind: 'range', min: 1, max: 4, step: 1, def: 1, port: true }],
    create(ctx, p) {
      const inp = ctx.createGain();
      const gs = [0, 1, 2, 3].map((i) => { const g = ctx.createGain(); g.gain.value = Math.round(p.sel) === i + 1 ? 1 : 0; inp.connect(g); return g; });
      return {
        inputs: [inp], outputs: gs,
        set() { gs.forEach((g, i) => ramp(g.gain, Math.round(p.sel) === i + 1 ? 1 : 0, ctx, 0.01)); },
        dispose() { inp.disconnect(); gs.forEach((g) => g.disconnect()); },
      };
    },
  };

  /* =====================================================================
   *  ประมวลผลเสียง
   * ===================================================================== */
  DEFS.gain = {
    title: 'ขยายสัญญาณ', cat: 'process',
    desc: 'คูณแอมพลิจูดด้วยตัวเลข',
    inputs: ['เข้า'], outputs: ['ออก'],
    params: [{ key: 'gain', label: 'อัตราขยาย ×', kind: 'range', min: 0, max: 2, step: 0.01, def: 1, port: true }],
    create(ctx, p) {
      const g = ctx.createGain(); g.gain.value = p.gain;
      return { inputs: [g], outputs: [g], set(k, v) { ramp(g.gain, v, ctx); }, dispose() { g.disconnect(); } };
    },
  };

  DEFS.invert = {
    title: 'กลับเฟส 180°', cat: 'process',
    desc: 'คูณสัญญาณด้วย −1',
    inputs: ['เข้า'], outputs: ['ออก'],
    params: [{ key: 'on', label: 'กลับเฟส', kind: 'toggle', def: true, port: true }],
    create(ctx, p) {
      const g = ctx.createGain(); g.gain.value = p.on ? -1 : 1;
      return { inputs: [g], outputs: [g], set(k, v) { ramp(g.gain, v ? -1 : 1, ctx, 0.004); }, dispose() { g.disconnect(); } };
    },
  };

  DEFS.delay = {
    title: 'หน่วงเวลา', cat: 'process',
    desc: 'หน่วงสัญญาณ τ มิลลิวินาที',
    inputs: ['เข้า'], outputs: ['ออก'],
    params: [{ key: 'ms', label: 'เวลา τ ms', kind: 'range', min: 0, max: 20, step: 0.01, def: 1, port: true }],
    create(ctx, p) {
      const d = ctx.createDelay(1); d.delayTime.value = p.ms / 1000;
      return { inputs: [d], outputs: [d], set(k, v) { ramp(d.delayTime, v / 1000, ctx, 0.02); }, dispose() { d.disconnect(); } };
    },
  };

  DEFS.filter = {
    title: 'ตัวกรองความถี่', cat: 'process', view: 'response', viewH: 56,
    desc: 'ผ่านต่ำ ผ่านสูง ผ่านแถบ ตัดแถบ',
    inputs: ['เข้า'], outputs: ['ออก'],
    params: [
      { key: 'type', label: 'ชนิด', kind: 'select', def: 'lowpass',
        options: [['lowpass', 'ผ่านความถี่ต่ำ'], ['highpass', 'ผ่านความถี่สูง'], ['bandpass', 'ผ่านแถบความถี่'], ['notch', 'ตัดแถบ (notch)']] },
      { key: 'freq', label: 'ความถี่ตัด', kind: 'range', min: 20, max: 20000, log: true, step: 1, def: 1000, port: true },
      { key: 'q', label: 'ค่า Q', kind: 'range', min: 0.1, max: 50, log: true, step: 0.01, def: 0.71, port: true },
      { key: 'bypass', label: 'ข้ามตัวกรอง', kind: 'toggle', def: false, port: true },
    ],
    create(ctx, p) {
      const inp = ctx.createGain(), out = ctx.createGain(), bq = ctx.createBiquadFilter();
      bq.type = p.type; bq.frequency.value = p.freq; bq.Q.value = p.q;
      bq.connect(out);
      const route = () => { inp.disconnect(); inp.connect(p.bypass ? out : bq); };
      route();
      return {
        inputs: [inp], outputs: [out], bq,
        set(k, v) {
          if (k === 'type') bq.type = v;
          else if (k === 'freq') ramp(bq.frequency, v, ctx, 0.01);
          else if (k === 'q') ramp(bq.Q, v, ctx, 0.01);
          else if (k === 'bypass') route();
        },
        dispose() { inp.disconnect(); bq.disconnect(); out.disconnect(); },
      };
    },
    draw(n, g, W, H) {
      if (!n._fr || n._fr.length !== W) {
        n._fr = new Float32Array(W); n._mag = new Float32Array(W); n._ph = new Float32Array(W);
        for (let i = 0; i < W; i++) n._fr[i] = 20 * Math.pow(1000, i / (W - 1));
      }
      n.audio.bq.getFrequencyResponse(n._fr, n._mag, n._ph);
      clearView(g, W, H);
      const top = 18, bot = -42, y = (db) => ((top - db) / (top - bot)) * H, byp = n.pe.bypass;
      g.strokeStyle = COL.grid; g.lineWidth = 1;
      [100, 1000, 10000].forEach((f) => { const x = (Math.log(f / 20) / Math.log(1000)) * W; g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); });
      g.strokeStyle = COL.axis; g.beginPath(); g.moveTo(0, y(0) + 0.5); g.lineTo(W, y(0) + 0.5); g.stroke();
      const path = () => {
        g.beginPath();
        for (let i = 0; i < W; i++) {
          const db = byp ? 0 : Math.max(bot - 5, 20 * Math.log10(n._mag[i] || 1e-6));
          i ? g.lineTo(i, y(db)) : g.moveTo(i, y(db));
        }
      };
      path(); g.lineTo(W, H); g.lineTo(0, H); g.closePath();
      g.fillStyle = byp ? 'rgba(90,90,100,.12)' : 'rgba(163,133,242,.16)'; g.fill();
      path(); g.strokeStyle = byp ? '#55555f' : CATS.process.color; g.lineWidth = 1.5; g.stroke();
      g.fillStyle = COL.txt; g.font = '9px ' + FONT;
      g.fillText(byp ? 'ข้ามตัวกรอง' : `ตัดที่ ${fmtHz(n.pe.freq)} Hz`, 4, 11);
    },
  };

  DEFS.mix = {
    title: 'Σ รวมคลื่น', cat: 'mix',
    desc: 'ซ้อนทับคลื่น y = Σ xᵢ',
    inputs: ['เข้า 1', 'เข้า 2', 'เข้า 3', 'เข้า 4'], outputs: ['ผลรวม'],
    params: [{ key: 'gain', label: 'อัตราขยาย ×', kind: 'range', min: 0, max: 2, step: 0.01, def: 1, port: true }],
    create(ctx, p) {
      const sum = ctx.createGain(); sum.gain.value = p.gain;
      const ins = [0, 1, 2, 3].map(() => { const g = ctx.createGain(); g.connect(sum); return g; });
      return { inputs: ins, outputs: [sum], set(k, v) { ramp(sum.gain, v, ctx); }, dispose() { ins.forEach((g) => g.disconnect()); sum.disconnect(); } };
    },
  };
  /* =====================================================================
   *  ประมวลผลเสียงเพิ่มเติม (Web Audio API ที่มีในเบราว์เซอร์)
   * ===================================================================== */
  /* ดอปเพลอร์ด้วยเส้นหน่วงที่เปลี่ยนตามระยะทางจริง (τ = d / c) → เสียงสูงขึ้นตอนเข้าใกล้ ต่ำลงตอนวิ่งออก
   * แหล่งกำเนิดวิ่งตามถนน (แกน x) ผู้ฟังยืนห่างถนน y เมตร — ความถี่ที่ได้ยินคำนวณจาก f' = f (c + vo cosθ)/(c − vs cosθ) */
  const C_AIR = 343;
  DEFS.doppler = {
    title: 'ปรากฏการณ์ดอปเพลอร์ (Doppler)', cat: 'process', view: 'doppler', viewH: 56,
    desc: 'จำลองรถพยาบาลวิ่งผ่าน: ต่อเสียงเข้า (เช่น ไซเรนจากตัวกำเนิดคลื่น) ได้ยินความถี่เลื่อนตามสูตรจริง',
    inputs: ['เสียงต้นทาง'], outputs: ['เสียงที่ได้ยิน'], vouts: ['ความถี่ที่ได้ยิน Hz', 'ระยะห่าง m', 'กำลังเข้าใกล้'], vtypes: ['num', 'num', 'bool'],
    params: [
      { key: 'vs', label: 'ความเร็วแหล่งกำเนิด vs (m/s)', kind: 'range', min: 0, max: 120, step: 0.5, def: 30, port: true },
      { key: 'vo', label: 'ความเร็วผู้ฟัง vo (m/s)', kind: 'range', min: 0, max: 60, step: 0.5, def: 0, port: true },
      { key: 'f0', label: 'ความถี่ต้นทาง Hz', kind: 'num', def: 700, port: true },
      { key: 'y', label: 'ผู้ฟังห่างถนน (m)', kind: 'range', min: 1, max: 60, step: 0.5, def: 8 },
      { key: 'span', label: 'วิ่งช่วง ± (m)', kind: 'range', min: 20, max: 300, step: 1, def: 120 },
    ],
    create(ctx) {
      const inp = ctx.createGain(), dl = ctx.createDelay(2), g = ctx.createGain(), pan = ctx.createStereoPanner();
      inp.connect(dl); dl.connect(g); g.connect(pan);
      return { inputs: [inp], outputs: [pan], dl, g, pan, t0: ctx.currentTime, ctx, dispose() { inp.disconnect(); dl.disconnect(); g.disconnect(); pan.disconnect(); } };
    },
    compute(n) {
      const a = n.audio, c = a.ctx, p = n.pe, vrel = Math.max(0.1, +p.vs + +p.vo), span = Math.max(5, +p.span || 120), y = Math.max(0.5, +p.y || 8);
      const T = (2 * span) / vrel, u = ((c.currentTime - a.t0) % T) / T, x = -span + u * 2 * span;
      const d = Math.hypot(x, y), cos = -x / d;                   // > 0 = กำลังเข้าใกล้
      const t = c.currentTime;   // เปลี่ยนเวลาหน่วงอย่างต่อเนื่อง → ความถี่เลื่อนจริงตามอัตราการเปลี่ยนระยะทาง
      a.dl.delayTime.setTargetAtTime(Math.min(1.99, d / C_AIR), t, 0.03);
      a.g.gain.setTargetAtTime(Math.min(1, 6 / d), t, 0.03);
      a.pan.pan.setTargetAtTime(clamp(x / (Math.abs(x) + y), -1, 1) * 0.8, t, 0.03);
      const f = (+p.f0 * (C_AIR + +p.vo * cos)) / (C_AIR - Math.min(C_AIR - 1, +p.vs) * cos);
      n._x = x; n._u = u;
      return [f, d, cos > 0 ? 1 : 0];
    },
    draw(n, g, W, H) {
      clearView(g, W, H);
      const span = Math.max(5, +n.pe.span || 120), road = H * 0.35, X = (x) => W / 2 + (x / span) * (W / 2 - 8), ly = H - 10;
      g.strokeStyle = '#3a3a44'; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(0, road); g.lineTo(W, road); g.stroke(); g.setLineDash([]);
      // หน้าคลื่น: วงกลมที่ปล่อยออกมาเป็นระยะ (ด้านหน้าอัดแน่น ด้านหลังห่าง)
      const vs = +n.pe.vs, x = n._x || 0;
      g.strokeStyle = 'rgba(163,133,242,.35)';
      for (let k = 1; k <= 6; k++) { const age = k * 0.12, r = (C_AIR * age) / span * (W / 2 - 8) * 0.35; g.beginPath(); g.arc(X(x - vs * age), road, r, 0, 7); g.stroke(); }
      g.fillStyle = '#f0584e'; g.fillRect(X(x) - 5, road - 3, 10, 6);
      g.fillStyle = '#e9e9ef'; g.beginPath(); g.arc(W / 2, ly, 3, 0, 7); g.fill();
      g.fillStyle = COL.txt; g.font = '8px ' + FONT; g.fillText('ผู้ฟัง', W / 2 + 5, ly + 3);
      if (n.readout && (n._rt = (n._rt || 0) + 1) % 6 === 0) n.readout.innerHTML = `<b>ได้ยิน</b> ${fmtV(n.vout[0])} Hz (ต้นทาง ${fmtV(+n.pe.f0)}) · ${n.vout[2] ? '<b class="yes">เข้าใกล้</b>' : '<b class="no">วิ่งออก</b>'}`;
    },
  };

  DEFS.panner = {
    title: 'แพนซ้าย–ขวา / เสียง 3 มิติ', cat: 'process',
    desc: 'วางตำแหน่งเสียงซ้าย–ขวา หรือในพื้นที่ 3 มิติ (HRTF) — ใส่หูฟังเพื่อฟังทิศทาง ทำ Binaural Beats หรือเกมเสียง 3 มิติ',
    inputs: ['เข้า'], outputs: ['สเตอริโอ'],
    params: [
      { key: 'mode', label: 'แบบ', kind: 'select', def: 'stereo', options: [['stereo', 'ซ้าย–ขวา (สเตอริโอ)'], ['3d', '3 มิติ (HRTF)']] },
      { key: 'pan', label: 'ซ้าย −1 ↔ ขวา +1', kind: 'range', min: -1, max: 1, step: 0.01, def: 0, port: true },
      { key: 'x', label: 'X (ซ้าย/ขวา m)', kind: 'range', min: -10, max: 10, step: 0.1, def: 2, port: true },
      { key: 'y', label: 'Y (ล่าง/บน m)', kind: 'range', min: -10, max: 10, step: 0.1, def: 0, port: true },
      { key: 'z', label: 'Z (หน้า −/หลัง + m)', kind: 'range', min: -10, max: 10, step: 0.1, def: -1, port: true },
    ],
    create(ctx, p) {
      const inp = ctx.createGain(), out = ctx.createGain(), sp = ctx.createStereoPanner(), pn = ctx.createPanner();
      pn.panningModel = 'HRTF'; pn.distanceModel = 'inverse'; pn.refDistance = 1;
      sp.connect(out); pn.connect(out); sp.pan.value = p.pan;
      const pos = () => { const t = ctx.currentTime; if (pn.positionX) { pn.positionX.setTargetAtTime(+p.x, t, 0.02); pn.positionY.setTargetAtTime(+p.y, t, 0.02); pn.positionZ.setTargetAtTime(+p.z, t, 0.02); } else pn.setPosition(+p.x, +p.y, +p.z); };
      const route = () => { inp.disconnect(); inp.connect(p.mode === '3d' ? pn : sp); };
      pos(); route();
      return {
        inputs: [inp], outputs: [out],
        set(k, v) { if (k === 'mode') route(); else if (k === 'pan') ramp(sp.pan, v, ctx, 0.01); else pos(); },
        dispose() { inp.disconnect(); sp.disconnect(); pn.disconnect(); out.disconnect(); },
      };
    },
    readout(n) {
      const p = n.pe;
      if (p.mode !== '3d') return `<b>${Math.abs(p.pan) < 0.02 ? 'ตรงกลาง' : p.pan < 0 ? 'ซ้าย' : 'ขวา'}</b> ${fmtV(+p.pan)}`;
      const az = Math.round((Math.atan2(+p.x, -p.z) * 180) / Math.PI), d = Math.hypot(+p.x, +p.y, +p.z);
      return `<b>มุม</b> ${az}° (${az > 5 ? 'ขวา' : az < -5 ? 'ซ้าย' : 'ตรงหน้า'}) · ห่าง ${d.toFixed(1)} m`;
    },
  };

  DEFS.adsr = {
    title: 'คุมรูปร่างเสียง ADSR (Envelope)', cat: 'process', view: 'adsr', viewH: 44,
    desc: 'ทำให้เสียงมีหัวเสียงและหางเสียงเหมือนเครื่องดนตรีจริง: Attack ขึ้น → Decay ลง → Sustain ค้าง → Release ปล่อย',
    inputs: ['เข้า'], outputs: ['ออก'], vouts: ['ระดับซอง (0–1)'],
    exec: { ins: ['กด (เริ่ม)', 'ปล่อย'], outs: [''] },
    params: [
      { key: 'a', label: 'Attack (s)', kind: 'range', min: 0.001, max: 3, log: true, step: 0.001, def: 0.02, port: true },
      { key: 'd', label: 'Decay (s)', kind: 'range', min: 0.001, max: 3, log: true, step: 0.001, def: 0.25, port: true },
      { key: 's', label: 'Sustain (ระดับ)', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.6, port: true },
      { key: 'r', label: 'Release (s)', kind: 'range', min: 0.005, max: 6, log: true, step: 0.001, def: 0.6, port: true },
      { key: 'gate', label: 'ค้างไว้ (gate)', kind: 'toggle', def: false, port: true, labels: ['กดอยู่', 'ปล่อย'] },
    ],
    create(ctx, p) {
      const g = ctx.createGain(); g.gain.value = 0;
      const S = { t: 0, on: false, from: 0 };
      const level = () => {   // ระดับตอนนี้ (คำนวณเอง เพื่อวาดและเริ่มช่วงใหม่ต่อจากค่าปัจจุบัน)
        const t = ctx.currentTime - S.t, A = +p.a, D = +p.d, sus = +p.s, R = +p.r;
        if (S.on) return t < A ? S.from + (1 - S.from) * (t / A) : t < A + D ? 1 - (1 - sus) * ((t - A) / D) : sus;
        return t < R ? S.from * (1 - t / R) : 0;
      };
      return {
        inputs: [g], outputs: [g], S, level,
        attack() {
          const t = ctx.currentTime, from = level();
          g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(from, t);
          g.gain.linearRampToValueAtTime(1, t + +p.a); g.gain.linearRampToValueAtTime(+p.s, t + +p.a + +p.d);
          Object.assign(S, { t, on: true, from });
        },
        release() {
          if (!S.on) return;
          const t = ctx.currentTime, from = level();
          g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(from, t); g.gain.linearRampToValueAtTime(0, t + +p.r);
          Object.assign(S, { t, on: false, from });
        },
        set(k, v) { if (k === 'gate') { if (v) this.attack(); else this.release(); } },
        dispose() { g.disconnect(); },
      };
    },
    run(n, env, i) { if (i === 1) n.audio.release(); else n.audio.attack(); return 0; },
    compute(n) { return [n.audio.level()]; },
    draw(n, g, W, H) {
      const p = n.pe, A = +p.a, D = +p.d, S = +p.s, R = +p.r, hold = Math.max(0.2, (A + D + R) * 0.35), tot = A + D + hold + R;
      const X = (t) => 4 + (t / tot) * (W - 8), Y = (v) => H - 5 - v * (H - 10);
      clearView(g, W, H);
      g.strokeStyle = CATS.process.color; g.lineWidth = 1.5; g.beginPath();
      g.moveTo(X(0), Y(0)); g.lineTo(X(A), Y(1)); g.lineTo(X(A + D), Y(S)); g.lineTo(X(A + D + hold), Y(S)); g.lineTo(X(tot), Y(0)); g.stroke();
      g.fillStyle = COL.txt; g.font = '8px ' + FONT;
      [['A', A / 2], ['D', A + D / 2], ['S', A + D + hold / 2], ['R', A + D + hold + R / 2]].forEach(([s, t]) => g.fillText(s, X(t) - 2, H - 1));
      const lv = n.audio.level(); g.fillStyle = '#c8e04c'; g.fillRect(W - 5, Y(lv), 3, H - 5 - Y(lv));
      if (n.readout && (n._rt = (n._rt || 0) + 1) % 6 === 0) n.readout.innerHTML = `${n.audio.S.on ? '<b class="yes">กดอยู่</b>' : '<b>ปล่อยแล้ว</b>'} · ระดับ ${lv.toFixed(2)}`;
    },
  };

  // เสียงก้อง: สร้างการตอบสนองอิมพัลส์ (สัญญาณรบกวนที่ลดลงแบบเอ็กซ์โพเนนเชียล) ให้ลดลง 60 dB ใน RT60 วินาที
  const ROOMS = [['class', 'ห้องเรียน (RT60 ≈ 0.6 s)', 0.6], ['bath', 'ห้องน้ำ (≈ 1.2 s)', 1.2], ['hall', 'หอประชุม/โถง (≈ 2.2 s)', 2.2], ['church', 'โบสถ์ (≈ 3.5 s)', 3.5], ['cave', 'ถ้ำ (≈ 5 s)', 5], ['custom', 'กำหนดเอง', 0]];
  const rt60Of = (p) => { const r = ROOMS.find((x) => x[0] === p.room); return r && r[2] ? r[2] : Math.max(0.1, +p.rt || 1); };
  function makeIR(ctx, rt) {
    const sr = ctx.sampleRate, len = Math.floor(sr * Math.min(8, rt * 1.1 + 0.05)), buf = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-6.91 * i) / (sr * rt)) * (i < sr * 0.004 ? i / (sr * 0.004) : 1); }
    return buf;
  }
  DEFS.reverb = {
    title: 'เสียงก้องห้อง (Room Reverb)', cat: 'process',
    desc: 'จำลองเสียงสะท้อนในห้อง เลือกห้องเรียน โถง ถ้ำ หรือตั้ง RT60 เอง — สอนเรื่องเวลาก้องและสร้างบรรยากาศฉากในเกม',
    inputs: ['เข้า'], outputs: ['ออก'], vouts: ['RT60 (s)'],
    params: [
      { key: 'room', label: 'ห้อง', kind: 'select', def: 'hall', options: ROOMS.map((r) => [r[0], r[1]]) },
      { key: 'rt', label: 'RT60 กำหนดเอง (s)', kind: 'range', min: 0.1, max: 8, log: true, step: 0.01, def: 1.5 },
      { key: 'mix', label: 'Dry ↔ Wet', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.35, port: true },
    ],
    create(ctx, p) {
      const inp = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), out = ctx.createGain(), cv = ctx.createConvolver();
      inp.connect(dry); inp.connect(cv); cv.connect(wet); dry.connect(out); wet.connect(out);
      const mix = () => { ramp(dry.gain, Math.cos((p.mix * Math.PI) / 2), ctx); ramp(wet.gain, Math.sin((p.mix * Math.PI) / 2), ctx); };
      let rtNow = 0;
      const build = () => { const rt = rt60Of(p); if (Math.abs(rt - rtNow) < 1e-3) return; rtNow = rt; cv.buffer = makeIR(ctx, rt); };
      build(); mix();
      return { inputs: [inp], outputs: [out], set(k) { if (k === 'mix') mix(); else build(); }, dispose() { [inp, dry, wet, out, cv].forEach((x) => x.disconnect()); } };
    },
    compute(n) { return [rt60Of(n.pe)]; },
    readout(n) { return `<b>RT60</b> ${fmtV(n.vout[0])} s · Wet ${Math.round(n.pe.mix * 100)}%`; },
  };

  DEFS.modam = {
    title: 'มอดูเลต AM / FM', cat: 'process',
    desc: 'มอดูเลตคลื่นพาหะด้วยคลื่นสัญญาณระดับความถี่เสียง (audio-rate) — หลักการส่งวิทยุ AM/FM และการสังเคราะห์เสียง FM',
    inputs: ['คลื่นสัญญาณเพิ่ม (ไม่ต่อก็ได้)'], outputs: ['ออก'],
    params: [
      { key: 'mode', label: 'โหมด', kind: 'select', def: 'am', options: [['am', 'AM — มอดูเลตแอมพลิจูด'], ['fm', 'FM — มอดูเลตความถี่']] },
      { key: 'fc', label: 'คลื่นพาหะ Hz', kind: 'range', min: 20, max: 5000, log: true, step: 0.1, def: 440, port: true },
      { key: 'fm', label: 'คลื่นสัญญาณ Hz', kind: 'range', min: 0.1, max: 2000, log: true, step: 0.01, def: 5, port: true },
      { key: 'depth', label: 'ความลึก (AM 0–1 · FM Hz)', kind: 'range', min: 0, max: 1000, step: 0.01, def: 0.5, port: true },
      { key: 'amp', label: 'แอมพลิจูด', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.4, port: true },
    ],
    create(ctx, p) {
      const car = ctx.createOscillator(), mod = ctx.createOscillator(), md = ctx.createGain(), ext = ctx.createGain(), vca = ctx.createGain(), out = ctx.createGain();
      car.frequency.value = p.fc; mod.frequency.value = p.fm;
      car.connect(vca); vca.connect(out); mod.connect(md); ext.connect(md);
      const depth = () => (p.mode === 'am' ? clamp(+p.depth, 0, 1) : Math.max(0, +p.depth));
      const route = () => {
        md.disconnect();
        if (p.mode === 'am') { vca.gain.value = 1; md.connect(vca.gain); } else { vca.gain.value = 1; md.connect(car.frequency); }
        ramp(md.gain, depth(), ctx); ramp(out.gain, p.mode === 'am' ? p.amp / (1 + depth()) : p.amp, ctx);
      };
      route(); car.start(); mod.start();
      return {
        inputs: [ext], outputs: [out],
        set(k, v) { if (k === 'fc') ramp(car.frequency, v, ctx, 0.005); else if (k === 'fm') ramp(mod.frequency, v, ctx, 0.005); else route(); },
        dispose() { try { car.stop(); mod.stop(); } catch (e) {} [car, mod, md, ext, vca, out].forEach((x) => x.disconnect()); },
      };
    },
    readout(n) {
      const p = n.pe;
      return p.mode === 'am' ? `AM: แถบข้าง ${fmtV(p.fc - p.fm)} / ${fmtV(+p.fc + +p.fm)} Hz · m = ${Math.min(1, +p.depth).toFixed(2)}`
        : `FM: เบี่ยง ±${fmtV(+p.depth)} Hz · ดัชนี β = ${(p.depth / Math.max(0.01, p.fm)).toFixed(2)}`;
    },
  };

  DEFS.comp = {
    title: 'บีบอัดความดัง (Compressor)', cat: 'process',
    desc: 'ลดเสียงส่วนที่ดังเกินเกณฑ์ตามอัตราส่วน — สอนเรื่อง Dynamic Range และคุมเสียงพูด/เพลงไม่ให้ดังกระโดด',
    inputs: ['เข้า'], outputs: ['ออก'], vouts: ['ค่าการกดเสียง (dB)'],
    params: [
      { key: 'th', label: 'เกณฑ์ (dB)', kind: 'range', min: -60, max: 0, step: 0.5, def: -24, port: true },
      { key: 'ratio', label: 'อัตราส่วน ?:1', kind: 'range', min: 1, max: 20, step: 0.1, def: 4, port: true },
      { key: 'knee', label: 'โค้งเข่า (dB)', kind: 'range', min: 0, max: 40, step: 0.5, def: 6 },
      { key: 'atk', label: 'Attack (s)', kind: 'range', min: 0.001, max: 1, log: true, step: 0.001, def: 0.01 },
      { key: 'rel', label: 'Release (s)', kind: 'range', min: 0.01, max: 1, log: true, step: 0.01, def: 0.25 },
      { key: 'makeup', label: 'ชดเชยความดัง (dB)', kind: 'range', min: 0, max: 24, step: 0.5, def: 6, port: true },
    ],
    create(ctx, p) {
      const c = ctx.createDynamicsCompressor(), g = ctx.createGain();
      const apply = () => { c.threshold.value = p.th; c.ratio.value = p.ratio; c.knee.value = p.knee; c.attack.value = p.atk; c.release.value = p.rel; ramp(g.gain, Math.pow(10, p.makeup / 20), ctx); };
      c.connect(g); apply();
      return { inputs: [c], outputs: [g], c, set: apply, dispose() { c.disconnect(); g.disconnect(); } };
    },
    compute(n) { const r = n.audio.c.reduction; return [typeof r === 'number' ? r : r && r.value || 0]; },
    readout(n) { const r = n.vout[0]; return `<b>กดลง</b> ${r.toFixed(1)} dB <span class="seek"><i style="width:${Math.min(100, (-r / 30) * 100).toFixed(0)}%;background:#f0b44e"></i></span>`; },
  };

  // ตัดยอดคลื่น: เส้นโค้งแปลงสัญญาณ y = f(x)
  const CLIP = { hard: 'ตัดแข็ง (hard clip)', soft: 'ตัดนุ่ม (tanh)', fold: 'พับคลื่น (wavefold)' };
  function clipCurve(mode, k) {
    const N = 2048, c = new Float32Array(N), t = Math.tanh(k);
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * 2 - 1, y = x * k;
      c[i] = mode === 'soft' ? Math.tanh(y) / t : mode === 'fold' ? Math.sin(y * Math.PI / 2) : clamp(y, -1, 1);
    }
    return c;
  }
  DEFS.clip = {
    title: 'ตัดยอดคลื่น (WaveShaper / Clipping)', cat: 'process', view: 'clip', viewH: 46,
    desc: 'ขยายสัญญาณจนเกินขีดแล้วถูกตัดยอด — ดูฮาร์มอนิกแปลกปลอมที่โผล่บน FFT (เสียงแตก/อิ่มตัว)',
    inputs: ['เข้า'], outputs: ['ออก'],
    params: [
      { key: 'mode', label: 'แบบ', kind: 'select', def: 'hard', options: Object.entries(CLIP) },
      { key: 'drive', label: 'ความแรง (Drive ×)', kind: 'range', min: 1, max: 50, log: true, step: 0.01, def: 4, port: true },
      { key: 'out', label: 'ระดับออก', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.6, port: true },
    ],
    create(ctx, p) {
      const ws = ctx.createWaveShaper(), g = ctx.createGain(); ws.oversample = '4x'; g.gain.value = p.out;
      ws.curve = clipCurve(p.mode, +p.drive); ws.connect(g);
      return { inputs: [ws], outputs: [g], set(k, v) { if (k === 'out') ramp(g.gain, v, ctx); else ws.curve = clipCurve(p.mode, +p.drive); }, dispose() { ws.disconnect(); g.disconnect(); } };
    },
    draw(n, g, W, H) {
      clearView(g, W, H);
      g.strokeStyle = COL.axis; g.beginPath(); g.moveTo(0, H / 2 + 0.5); g.lineTo(W, H / 2 + 0.5); g.moveTo(W / 2 + 0.5, 0); g.lineTo(W / 2 + 0.5, H); g.stroke();
      const c = clipCurve(n.pe.mode, +n.pe.drive);
      g.strokeStyle = CATS.process.color; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i < W; i++) { const y = c[Math.floor((i / (W - 1)) * (c.length - 1))]; const py = H / 2 - y * (H / 2 - 3); i ? g.lineTo(i, py) : g.moveTo(i, py); }
      g.stroke();
      g.fillStyle = COL.txt; g.font = '8px ' + FONT; g.fillText('เข้า → ออก', 4, 10);
    },
  };

  annotate({
    gain: { sub: 'ระดับเสียง' },
    comp: { sub: 'ระดับเสียง' },
    clip: { sub: 'ระดับเสียง' },
    invert: { sub: 'เฟสและเวลา' },
    delay: { sub: 'เฟสและเวลา' },
    filter: { sub: 'ตัวกรองและเอฟเฟกต์' },
    reverb: { sub: 'ตัวกรองและเอฟเฟกต์' },
    adsr: { sub: 'ตัวกรองและเอฟเฟกต์' },
    modam: { sub: 'ตัวกรองและเอฟเฟกต์' },
    doppler: { sub: 'ทิศทางและการเคลื่อนที่' },
    panner: { sub: 'ทิศทางและการเคลื่อนที่' },
    aswitch: { sub: 'สวิตช์เสียง' },
    aswitchN: { sub: 'สวิตช์เสียง', p: { sel: { type: 'int' } } },
    mix: { sub: 'ทั่วไป' },
  });
})();
