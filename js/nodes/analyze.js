/* SoundNode — วิเคราะห์เสียง
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* =====================================================================
   *  วัดระดับ + สวิตช์เสียง
   * ===================================================================== */
  DEFS.level = {
    title: 'ระดับสัญญาณ', cat: 'analyze',
    desc: 'แปลงความดังของเสียงเป็นค่าตัวเลข (RMS, dB)',
    inputs: ['เข้า'], outputs: ['ผ่าน'], vouts: ['RMS', 'dB'],
    params: [{ key: 'smooth', label: 'หน่วงค่า', kind: 'range', min: 0, max: 0.99, step: 0.01, def: 0.85 }],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      return { inputs: [an], outputs: [an], an, buf: new Float32Array(2048), dispose() { an.disconnect(); } };
    },
    compute(n) {
      const a = n.audio; a.an.getFloatTimeDomainData(a.buf);
      let s = 0; for (let i = 0; i < a.buf.length; i++) s += a.buf[i] * a.buf[i];
      const r = Math.sqrt(s / a.buf.length), k = n.pe.smooth;
      n._r = (n._r || 0) * k + r * (1 - k);
      return [n._r, Math.max(-120, 20 * Math.log10(n._r + 1e-9))];
    },
    readout(n) { return `<b>RMS</b> ${n.vout[0].toFixed(3)} <b>·</b> ${n.vout[1].toFixed(1)} dB`; },
  };

  /* =====================================================================
   *  วิเคราะห์
   * ===================================================================== */
  DEFS.scope = {
    title: 'ออสซิลโลสโคป', cat: 'analyze', view: 'scope', viewH: 92,
    desc: 'ดูรูปคลื่นตามเวลา x(t)',
    inputs: ['เข้า'], outputs: ['ผ่าน'],
    params: [
      { key: 'win', label: 'ช่วงเวลา ms', kind: 'range', min: 1, max: 600, log: true, step: 0.1, def: 10 },
      { key: 'zoom', label: 'ซูมแนวตั้ง', kind: 'range', min: 0.25, max: 8, log: true, step: 0.01, def: 1 },
    ],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 32768; an.smoothingTimeConstant = 0;
      return { inputs: [an], outputs: [an], an, buf: new Float32Array(an.fftSize), dispose() { an.disconnect(); } };
    },
    draw(n, g, W, H, ctx, tick) {
      const { an, buf } = n.audio; an.getFloatTimeDomainData(buf);
      const L = buf.length, sr = ctx.sampleRate;
      const N = Math.min(L - 2, Math.max(16, Math.round((n.pe.win / 1000) * sr)));
      let s = L - N;
      if (n.pe.win <= 80) {
        const lim = Math.max(1, s - Math.round(sr * 0.05));
        for (let i = s; i > lim; i--) if (buf[i - 1] < 0 && buf[i] >= 0) { s = i; break; }
      }
      clearView(g, W, H);
      g.strokeStyle = COL.grid; g.lineWidth = 1;
      for (let i = 1; i < 6; i++) { const x = Math.round((i * W) / 6) + 0.5; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      [0.25, 0.75].forEach((f) => { g.beginPath(); g.moveTo(0, Math.round(f * H) + 0.5); g.lineTo(W, Math.round(f * H) + 0.5); g.stroke(); });
      g.strokeStyle = COL.axis; g.beginPath(); g.moveTo(0, H / 2 + 0.5); g.lineTo(W, H / 2 + 0.5); g.stroke();

      const mid = H / 2, amp = (H / 2) * 0.9 * n.pe.zoom;
      let pk = 0, ss = 0;
      for (let i = s; i < s + N; i++) { const v = buf[i]; ss += v * v; const a = v < 0 ? -v : v; if (a > pk) pk = a; }
      g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
      g.strokeStyle = COL.trace; g.lineWidth = 1.3; g.beginPath();
      if (N > W * 2) {
        const spp = N / W;
        for (let x = 0; x < W; x++) {
          let mn = 1e9, mx = -1e9;
          const i0 = s + Math.floor(x * spp), i1 = Math.min(L, s + Math.floor((x + 1) * spp));
          for (let i = i0; i < i1; i++) { const v = buf[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
          g.moveTo(x + 0.5, mid - mx * amp); g.lineTo(x + 0.5, mid - mn * amp + 0.6);
        }
      } else {
        for (let j = 0; j < N; j++) { const x = (j / (N - 1)) * W, yv = mid - buf[s + j] * amp; j ? g.lineTo(x, yv) : g.moveTo(x, yv); }
      }
      g.stroke(); g.restore();
      g.fillStyle = COL.txt; g.font = '9px ' + FONT;
      g.fillText(`${n.pe.win < 10 ? n.pe.win.toFixed(1) : Math.round(n.pe.win)} ms`, 4, H - 4);
      if (tick % 5 === 0 && n.readout) {
        const rms = Math.sqrt(ss / N), db = rms > 1e-5 ? (20 * Math.log10(rms)).toFixed(1) : '−∞';
        n.readout.innerHTML = `<b>ค่ายอด</b> ${pk.toFixed(2)} <b>· ระดับ</b> ${db} dB`;
      }
    },
  };

  DEFS.fft = {
    title: 'สเปกตรัม (FFT)', cat: 'analyze', view: 'fft', viewH: 92,
    desc: 'ดูองค์ประกอบความถี่ X(f)',
    inputs: ['เข้า'], outputs: ['ผ่าน'],
    params: [
      { key: 'fmax', label: 'ถึงความถี่', kind: 'select', def: '5000',
        options: [['1000', '1 kHz'], ['2000', '2 kHz'], ['5000', '5 kHz'], ['20000', '20 kHz']] },
      { key: 'scale', label: 'แกนความถี่', kind: 'select', def: 'log', options: [['log', 'ลอการิทึม'], ['lin', 'เชิงเส้น']] },
      { key: 'tolog', label: 'บันทึกยอด', kind: 'toggle', def: true, labels: ['ลง Log', 'ไม่บันทึก'] },
    ],
    create(ctx, p, env) {
      const an = ctx.createAnalyser(); an.fftSize = 16384; an.smoothingTimeConstant = 0.72;
      an.minDecibels = -110; an.maxDecibels = -10;
      return { inputs: [an], outputs: [an], an, log: env.log, buf: new Float32Array(an.frequencyBinCount), dispose() { an.disconnect(); } };
    },
    draw(n, g, W, H, ctx, tick) {
      const { an, buf } = n.audio; an.getFloatFrequencyData(buf);
      const sr = ctx.sampleRate, binHz = sr / an.fftSize;
      const fmax = +n.pe.fmax, log = n.pe.scale === 'log', fmin = log ? 20 : 0;
      const X = (f) => (log ? (Math.log(Math.max(f, fmin) / fmin) / Math.log(fmax / fmin)) * W : (f / fmax) * W);
      const F = (x) => (log ? fmin * Math.pow(fmax / fmin, x / W) : (x / W) * fmax);
      const lo = -100, hi = -15, Y = (db) => ((hi - db) / (hi - lo)) * H;

      clearView(g, W, H);
      g.font = '8px ' + FONT;
      const ticks = log ? [50, 100, 200, 500, 1000, 2000, 5000, 10000] : [0.2, 0.4, 0.6, 0.8].map((k) => k * fmax);
      ticks.filter((f) => f < fmax).forEach((f) => {
        const x = Math.round(X(f)) + 0.5;
        g.strokeStyle = COL.grid; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
        g.fillStyle = '#4a4a55'; g.fillText(fmtHz(f), x + 2, H - 3);
      });

      g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x++) {
        const b0 = Math.floor(F(x) / binHz), b1 = Math.max(b0 + 1, Math.ceil(F(x + 1) / binHz));
        let m = -200;
        for (let b = b0; b < b1 && b < buf.length; b++) if (buf[b] > m) m = buf[b];
        g.lineTo(x, Y(Math.max(lo, m)));
      }
      g.lineTo(W, H); g.closePath();
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, 'rgba(124,208,255,.55)'); grd.addColorStop(1, 'rgba(47,149,207,.05)');
      g.fillStyle = grd; g.fill();
      g.strokeStyle = COL.trace; g.lineWidth = 1.1; g.stroke();

      let kb = -1, mv = -200;
      const bmin = Math.max(1, Math.floor(Math.max(fmin, 15) / binHz)), bmax = Math.min(buf.length - 2, Math.floor(fmax / binHz));
      for (let b = bmin; b <= bmax; b++) if (buf[b] > mv) { mv = buf[b]; kb = b; }
      let txt = '<b>ยอด</b> —', peak = null;
      if (kb > 0 && mv > -85) {
        const a = buf[kb - 1], bb = buf[kb], c = buf[kb + 1];
        const d = a - 2 * bb + c, off = d ? (0.5 * (a - c)) / d : 0;
        const fp = (kb + off) * binHz, xp = X(fp);
        g.strokeStyle = 'rgba(200,224,76,.7)'; g.setLineDash([2, 2]);
        g.beginPath(); g.moveTo(xp + 0.5, 0); g.lineTo(xp + 0.5, H); g.stroke(); g.setLineDash([]);
        txt = `<b>ยอดที่</b> ${fp < 1000 ? fp.toFixed(1) : (fp / 1000).toFixed(2) + 'k'} Hz <b>·</b> ${mv.toFixed(0)} dB`;
        peak = { f: fp, db: mv };
      }
      if (tick % 6 === 0 && n.readout) n.readout.innerHTML = txt;
      n._peak = peak;
      if (n.pe.tolog) logPeak(n, peak);
    },
  };

  DEFS.meter = {
    title: 'มาตรวัดระดับเสียง', cat: 'analyze', view: 'meter', viewH: 26,
    desc: 'วัดความดัง (dBFS)',
    inputs: ['เข้า'], outputs: ['ผ่าน'],
    params: [],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 2048;
      return { inputs: [an], outputs: [an], an, buf: new Float32Array(2048), lvl: -100, hold: -100, dispose() { an.disconnect(); } };
    },
    draw(n, g, W, H, ctx, tick) {
      const a = n.audio; a.an.getFloatTimeDomainData(a.buf);
      let ss = 0; for (let i = 0; i < a.buf.length; i++) ss += a.buf[i] * a.buf[i];
      const db = Math.max(-80, 20 * Math.log10(Math.sqrt(ss / a.buf.length) + 1e-9));
      a.lvl = db > a.lvl ? db : a.lvl - 0.8;
      a.hold = db > a.hold ? db : a.hold - 0.15;
      clearView(g, W, H);
      const X = (d) => ((d + 80) / 80) * W;
      const grd = g.createLinearGradient(0, 0, W, 0);
      grd.addColorStop(0, '#3fae6a'); grd.addColorStop(0.7, '#c8e04c'); grd.addColorStop(0.88, '#f0b44e'); grd.addColorStop(1, '#f0584e');
      g.fillStyle = '#17171c'; g.fillRect(0, 6, W, H - 12);
      g.fillStyle = grd; g.fillRect(0, 6, X(a.lvl), H - 12);
      g.fillStyle = '#fff'; g.fillRect(X(a.hold) - 1, 4, 2, H - 8);
      g.fillStyle = COL.bg;
      for (let d = -70; d < 0; d += 10) g.fillRect(X(d), 6, 1, H - 12);
      if (tick % 6 === 0 && n.readout) n.readout.innerHTML = `<b>ระดับ</b> ${a.lvl.toFixed(1)} dBFS`;
    },
  };

  DEFS.watch = {
    title: 'แสดงค่า', cat: 'analyze', view: 'watch', viewH: 54, noPull: true,
    desc: 'แสดงตัวเลขและกราฟค่าตามเวลา',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [{ key: 'x', label: 'ค่าเข้า', kind: 'num', def: 0, port: true }],
    compute(n) {
      const v = +n.pe.x;
      if (!n._hist) { n._hist = new Float32Array(180); n._hi = 0; }
      n._hist[n._hi] = v; n._hi = (n._hi + 1) % n._hist.length;
      return [v];
    },
    draw(n, g, W, H) {
      clearView(g, W, H);
      const h = n._hist;
      if (h) {
        let mn = Infinity, mx = -Infinity;
        for (let i = 0; i < h.length; i++) { if (h[i] < mn) mn = h[i]; if (h[i] > mx) mx = h[i]; }
        const span = mx - mn || 1;
        g.beginPath();
        for (let i = 0; i < h.length; i++) {
          const v = h[(n._hi + i) % h.length], x = (i / (h.length - 1)) * W, y = H - 6 - ((v - mn) / span) * (H - 22);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.strokeStyle = 'rgba(124,208,255,.55)'; g.lineWidth = 1.2; g.stroke();
      }
      g.fillStyle = '#e7e7ec'; g.font = '600 17px "JetBrains Mono", monospace';
      g.fillText(fmtV(n.vout ? n.vout[0] : 0), 6, 20);
    },
  };
  /* =====================================================================
   *  วิเคราะห์และแปลงเสียงเป็นข้อมูล (เสียงจริง → ตัวเลขและอีเวนต์)
   * ===================================================================== */
  const passAn = (ctx, fft) => { const an = ctx.createAnalyser(); an.fftSize = fft; an.smoothingTimeConstant = 0; return an; };
  // สีของสเปกโตรแกรม: ดำ → ม่วง → ส้ม → เหลือง ตามความแรง 0..1
  const heat = (v) => {
    v = clamp(v, 0, 1);
    const r = Math.round(255 * clamp(v * 1.8, 0, 1)), gg = Math.round(255 * clamp((v - 0.45) * 1.9, 0, 1)), b = Math.round(255 * (v < 0.4 ? v * 1.6 : clamp(1 - (v - 0.4) * 2.2, 0, 1) * 0.65));
    return `rgb(${r},${gg},${b})`;
  };
  DEFS.spectro = {
    title: 'สเปกโตรแกรม (Spectrogram)', cat: 'analyze', view: 'spectro', viewH: 96,
    desc: 'ภาพความถี่ไล่สีตามเวลา (แกนนอน = เวลา แกนตั้ง = ความถี่) — เห็นฟอร์แมนต์ของเสียงพูด เสียงดอปเพลอร์ และทำนองดนตรี',
    inputs: ['เข้า'], outputs: ['ผ่าน'],
    params: [
      { key: 'fmax', label: 'ถึงความถี่', kind: 'select', def: '5000', options: [['1000', '1 kHz'], ['2000', '2 kHz'], ['5000', '5 kHz'], ['10000', '10 kHz'], ['20000', '20 kHz']] },
      { key: 'scale', label: 'แกนความถี่', kind: 'select', def: 'log', options: [['log', 'ลอการิทึม'], ['lin', 'เชิงเส้น']] },
      { key: 'speed', label: 'ความเร็วเลื่อน', kind: 'range', min: 1, max: 4, step: 1, def: 2 },
    ],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0.2; an.minDecibels = -110; an.maxDecibels = -20;
      return { inputs: [an], outputs: [an], an, buf: new Uint8Array(an.frequencyBinCount), dispose() { an.disconnect(); } };
    },
    draw(n, g, W, H, ctx) {
      const { an, buf } = n.audio;
      if (!n._oc) { n._oc = document.createElement('canvas'); n._oc.width = W; n._oc.height = H; n._og = n._oc.getContext('2d'); n._og.fillStyle = '#000'; n._og.fillRect(0, 0, W, H); }
      const og = n._og, sp = Math.round(+n.pe.speed || 2);
      an.getByteFrequencyData(buf);
      og.drawImage(n._oc, -sp, 0);
      const binHz = ctx.sampleRate / an.fftSize, fmax = +n.pe.fmax, log = n.pe.scale === 'log', fmin = log ? 40 : 0;
      for (let y = 0; y < H; y++) {
        const u = 1 - y / H, f = log ? fmin * Math.pow(fmax / fmin, u) : u * fmax, b = Math.min(buf.length - 1, Math.round(f / binHz));
        og.fillStyle = heat(buf[b] / 255); og.fillRect(W - sp, y, sp, 1);
      }
      g.drawImage(n._oc, 0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '8px ' + FONT;
      (log ? [100, 1000, 10000] : [0.25, 0.5, 0.75].map((k) => k * fmax)).filter((f) => f < fmax && f > fmin).forEach((f) => {
        const u = log ? Math.log(f / fmin) / Math.log(fmax / fmin) : f / fmax; g.fillText(fmtHz(f), 2, H - u * H + 3);
      });
    },
  };

  DEFS.xyscope = {
    title: 'กราฟลิซซาจูส์ (XY Scope)', cat: 'analyze', view: 'xy', viewH: 150,
    desc: 'วาดเสียงสองเส้นเป็นแกน X และ Y — เห็นความต่างเฟสและอัตราส่วนความถี่ (1:1, 1:2, 2:3) เป็นลวดลายทันที',
    inputs: ['แกน X', 'แกน Y'], outputs: ['ผ่าน X', 'ผ่าน Y'],
    params: [
      { key: 'zoom', label: 'ซูม', kind: 'range', min: 0.25, max: 8, log: true, step: 0.01, def: 1.2 },
      { key: 'trail', label: 'ร่องรอย', kind: 'range', min: 0, max: 0.95, step: 0.01, def: 0.6 },
    ],
    create(ctx) {
      const ax = passAn(ctx, 2048), ay = passAn(ctx, 2048);
      return { inputs: [ax, ay], outputs: [ax, ay], ax, ay, bx: new Float32Array(2048), by: new Float32Array(2048), dispose() { ax.disconnect(); ay.disconnect(); } };
    },
    draw(n, g, W, H) {
      const a = n.audio; a.ax.getFloatTimeDomainData(a.bx); a.ay.getFloatTimeDomainData(a.by);
      g.fillStyle = `rgba(12,12,15,${1 - +n.pe.trail})`; g.fillRect(0, 0, W, H);
      g.strokeStyle = COL.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(W / 2 + 0.5, 0); g.lineTo(W / 2 + 0.5, H); g.moveTo(0, H / 2 + 0.5); g.lineTo(W, H / 2 + 0.5); g.stroke();
      const s = (Math.min(W, H) / 2 - 4) * +n.pe.zoom, cx = W / 2, cy = H / 2;
      g.strokeStyle = 'rgba(124,208,255,.85)'; g.lineWidth = 1.1; g.beginPath();
      for (let i = 0; i < a.bx.length; i++) { const x = cx + a.bx[i] * s, y = cy - a.by[i] * s; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    },
  };

  DEFS.pitch = {
    title: 'ตรวจจับความถี่และโน้ต (Pitch Detector)', cat: 'analyze', view: 'tuner', viewH: 34,
    desc: 'หาความถี่มูลฐานของเสียงที่เข้ามา ได้ชื่อโน้ตและค่าเพี้ยน (เซนต์) — ทำจูนเนอร์ตั้งสายกีตาร์ หรือเกมร้อง/ผิวปากให้ตรงคีย์',
    inputs: ['เข้า'], outputs: ['ผ่าน'], vouts: ['ความถี่ Hz', 'ชื่อโน้ต', 'เพี้ยน (เซนต์)', 'ความมั่นใจ (0–1)'], vtypes: ['num', 'str', 'int', 'num'],
    params: [{ key: 'th', label: 'ดังอย่างน้อย dB', kind: 'range', min: -80, max: -10, step: 1, def: -50, port: true }],
    create(ctx) {
      const an = passAn(ctx, 2048);
      return { inputs: [an], outputs: [an], an, buf: new Float32Array(2048), sr: ctx.sampleRate, dispose() { an.disconnect(); } };
    },
    compute(n) {
      if ((n._k = (n._k || 0) + 1) % 3 && n._pv) return n._pv;     // ตรวจทุก 3 เฟรม
      const a = n.audio; a.an.getFloatTimeDomainData(a.buf);
      const p = detectPitch(a.buf, a.sr, Math.pow(10, +n.pe.th / 20));
      if (!p) { n._pv = [n._pv ? n._pv[0] : 0, n._pv ? n._pv[1] : '', n._pv ? n._pv[2] : 0, 0]; return n._pv; }
      const m = hzMidi(p.f), r = Math.round(m);
      n._pv = [p.f, noteName(r), Math.round((m - r) * 100), +p.clarity.toFixed(3)];
      return n._pv;
    },
    draw(n, g, W, H) {
      clearView(g, W, H);
      const v = n.vout || [], ok = v[3] > 0, c = ok ? v[2] : 0, x = W / 2 + (c / 50) * (W / 2 - 10);
      g.fillStyle = '#17171c'; g.fillRect(8, H - 12, W - 16, 4);
      g.fillStyle = '#3fae6a'; g.fillRect(W / 2 - 6, H - 13, 12, 6);
      g.fillStyle = ok ? (Math.abs(c) <= 5 ? '#3fae6a' : Math.abs(c) <= 20 ? '#f0b44e' : '#f0584e') : '#44444c';
      g.fillRect(x - 1.5, H - 18, 3, 14);
      g.fillStyle = ok ? '#e7e7ec' : '#55555f'; g.font = '600 14px "JetBrains Mono", monospace';
      g.fillText(ok ? v[1] : '—', 6, 15);
      g.font = '9px ' + FONT; g.fillStyle = COL.txt; g.fillText(ok ? `${(+v[0]).toFixed(1)} Hz  ${c > 0 ? '+' : ''}${c} เซนต์` : 'รอเสียง…', 52, 14);
    },
  };

  DEFS.beat = {
    title: 'ตรวจจับจังหวะ (Beat / Onset)', cat: 'analyze',
    desc: 'ฟังเสียงที่เข้ามา ทำงานทุกครั้งที่พบจังหวะ (เสียงกระแทกขึ้นมาใหม่) และประมาณ BPM — เกมกดตามจังหวะ ไฟกะพริบตามเพลง',
    inputs: ['เข้า'], outputs: ['ผ่าน'], vouts: ['BPM', 'ความแรงจังหวะ'], exec: { in: false, outs: ['เมื่อพบจังหวะ'] },
    params: [
      { key: 'sens', label: 'ความไว', kind: 'range', min: 1, max: 4, step: 0.05, def: 1.6, port: true },
      { key: 'gap', label: 'ห่างอย่างน้อย (s)', kind: 'num', def: 0.18 },
    ],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = 0;
      return { inputs: [an], outputs: [an], an, cur: new Uint8Array(512), prev: new Uint8Array(512), hist: [], beats: [], dispose() { an.disconnect(); } };
    },
    poll(n, T) {
      const a = n.audio; a.prev.set(a.cur); a.an.getByteFrequencyData(a.cur);
      let flux = 0; for (let i = 2; i < 200; i++) { const d = a.cur[i] - a.prev[i]; if (d > 0) flux += d; }
      a.hist.push(flux); if (a.hist.length > 45) a.hist.shift();
      const mean = a.hist.reduce((s, x) => s + x, 0) / a.hist.length;
      const th = mean * +n.pe.sens + 60;
      if (flux > th && T - (n._lb || 0) > Math.max(0.05, +n.params.gap || 0.18)) {
        if (n._lb) { a.beats.push(T - n._lb); if (a.beats.length > 8) a.beats.shift(); }
        n._lb = T; n._got = (n._got || 0) + 1;
        const iv = a.beats.slice().sort((x, y) => x - y), med = iv.length ? iv[iv.length >> 1] : 0;
        n.vout = [med ? Math.round(60 / med) : 0, Math.round(flux - mean)];
        return 0;
      }
      return null;
    },
    readout(n) { return n._got ? `<b>${n.vout[0] || '—'} BPM</b> · พบ ${n._got} จังหวะ` : '<span class="na">รอเสียงที่มีจังหวะ…</span>'; },
  };

  DEFS.bands3 = {
    title: 'แยกย่านความถี่ 3 แบนด์', cat: 'analyze', view: 'bands', viewH: 40,
    desc: 'วัดความดังย่านทุ้ม กลาง แหลม (0–1) — นำไปคุมขนาดภาพ สี หรือเงื่อนไขในกราฟ',
    inputs: ['เข้า'], outputs: ['ผ่าน'], vouts: ['ทุ้ม (Bass)', 'กลาง (Mid)', 'แหลม (Treble)'],
    params: [
      { key: 'lo', label: 'ทุ้ม/กลาง แบ่งที่ Hz', kind: 'num', def: 250 },
      { key: 'hi', label: 'กลาง/แหลม แบ่งที่ Hz', kind: 'num', def: 4000 },
      { key: 'smooth', label: 'หน่วงค่า', kind: 'range', min: 0, max: 0.98, step: 0.01, def: 0.8 },
    ],
    create(ctx) {
      const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0; an.minDecibels = -100; an.maxDecibels = -20;
      return { inputs: [an], outputs: [an], an, buf: new Float32Array(1024), sr: ctx.sampleRate, dispose() { an.disconnect(); } };
    },
    compute(n) {
      const a = n.audio; a.an.getFloatFrequencyData(a.buf);
      const binHz = a.sr / 2048, lo = +n.pe.lo || 250, hi = +n.pe.hi || 4000, e = [0, 0, 0], c = [0, 0, 0];
      for (let i = 1; i < a.buf.length; i++) { const f = i * binHz, k = f < lo ? 0 : f < hi ? 1 : 2; e[k] += Math.pow(10, a.buf[i] / 10); c[k]++; }
      const k = +n.pe.smooth;
      n._b = (n._b || [0, 0, 0]).map((old, i) => { const db = 10 * Math.log10((e[i] / Math.max(1, c[i])) + 1e-12), v = clamp((db + 100) / 70, 0, 1); return old * k + v * (1 - k); });
      return n._b.slice();
    },
    draw(n, g, W, H) {
      clearView(g, W, H);
      const v = n.vout || [0, 0, 0], cols = ['#e8568c', '#e3b23c', '#7cd0ff'], lab = ['ทุ้ม', 'กลาง', 'แหลม'], bw = (W - 16) / 3;
      g.font = '8px ' + FONT;
      v.forEach((x, i) => { const h = x * (H - 12); g.fillStyle = cols[i]; g.fillRect(6 + i * (bw + 2), H - 10 - h, bw - 2, h); g.fillStyle = COL.txt; g.fillText(lab[i], 8 + i * (bw + 2), H - 2); });
    },
  };

  annotate({
    scope: { sub: 'ภาพของเสียง' },
    fft: { sub: 'ภาพของเสียง' },
    spectro: { sub: 'ภาพของเสียง' },
    xyscope: { sub: 'ภาพของเสียง' },
    level: { sub: 'วัดระดับ' },
    meter: { sub: 'วัดระดับ' },
    watch: { sub: 'วัดระดับ' },
    pitch: { sub: 'เสียง → ข้อมูล' },
    beat: { sub: 'เสียง → ข้อมูล' },
    bands3: { sub: 'เสียง → ข้อมูล' },
  });
})();
