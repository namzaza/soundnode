/* SoundNode — แหล่งเสียง (สีเขียวมิ้นต์)
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* =====================================================================
   *  แหล่งเสียง
   * ===================================================================== */
  DEFS.osc = {
    title: 'ตัวกำเนิดคลื่น', cat: 'source', osc: true,
    desc: 'สร้างคลื่นไซน์ สี่เหลี่ยม ฟันเลื่อย สามเหลี่ยม',
    inputs: [], outputs: ['ออก'],
    params: [
      { key: 'wave', label: 'รูปคลื่น', kind: 'select', def: 'sine',
        options: [['sine', 'ไซน์'], ['square', 'สี่เหลี่ยม'], ['sawtooth', 'ฟันเลื่อย'], ['triangle', 'สามเหลี่ยม']] },
      { key: 'freq', label: 'ความถี่ Hz', kind: 'range', min: 20, max: 5000, log: true, step: 0.1, def: 440, port: true },
      { key: 'amp', label: 'แอมพลิจูด', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.5, port: true },
      { key: 'phase', label: 'เฟส °', kind: 'range', min: 0, max: 360, step: 1, def: 0, port: true },
    ],
    create(ctx, p) {
      const out = ctx.createGain(); out.gain.value = p.amp;
      let osc = null;
      return {
        inputs: [], outputs: [out],
        start(t) {
          if (osc) { const o = osc; try { o.stop(t); } catch (e) {} setTimeout(() => o.disconnect(), 400); }
          osc = ctx.createOscillator();
          osc.setPeriodicWave(buildWave(ctx, p.wave, p.phase));
          osc.frequency.value = p.freq;
          osc.connect(out); osc.start(t);
        },
        set(k, v) {
          if (k === 'amp') ramp(out.gain, v, ctx);
          else if (!osc) return;
          else if (k === 'freq') ramp(osc.frequency, v, ctx, 0.005);
          else if (k === 'wave' || k === 'phase') osc.setPeriodicWave(buildWave(ctx, p.wave, p.phase));
        },
        dispose() { if (osc) { try { osc.stop(); } catch (e) {} osc.disconnect(); } out.disconnect(); },
      };
    },
  };

  DEFS.noise = {
    title: 'สัญญาณรบกวน', cat: 'source',
    desc: 'เสียงซ่าแบบขาว ชมพู น้ำตาล',
    inputs: [], outputs: ['ออก'],
    params: [
      { key: 'color', label: 'ชนิด', kind: 'select', def: 'white',
        options: [['white', 'ขาว (ทุกความถี่เท่ากัน)'], ['pink', 'ชมพู (นุ่มขึ้น)'], ['brown', 'น้ำตาล (ทุ้มหนัก)']] },
      { key: 'amp', label: 'แอมพลิจูด', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.3, port: true },
    ],
    create(ctx, p) {
      const out = ctx.createGain(); out.gain.value = p.amp;
      let src = null;
      const make = () => {
        if (src) { try { src.stop(); } catch (e) {} src.disconnect(); }
        src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, p.color); src.loop = true;
        src.connect(out); src.start();
      };
      make();
      return {
        inputs: [], outputs: [out],
        set(k, v) { if (k === 'amp') ramp(out.gain, v, ctx); if (k === 'color') make(); },
        dispose() { try { src.stop(); } catch (e) {} src.disconnect(); out.disconnect(); },
      };
    },
  };


  DEFS.file = {
    title: 'ไฟล์เสียง', cat: 'source',
    desc: 'เปิดไฟล์เสียง (mp3, wav, ogg, m4a, flac) แล้วส่งเข้ากราฟ — หรือลากไฟล์มาวางบนพื้นที่กราฟ',
    inputs: [], outputs: ['ออก'], vouts: ['ตำแหน่ง s', 'ความยาว s'],
    params: [
      { key: 'file', label: 'ไฟล์', kind: 'file', def: '' },
      { key: 'play', label: 'เล่น', kind: 'toggle', def: true, port: true, labels: ['กำลังเล่น', 'หยุดชั่วคราว'] },
      { key: 'loop', label: 'วนซ้ำ', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่'] },
      { key: 'rate', label: 'ความเร็ว ×', kind: 'range', min: 0.25, max: 4, log: true, step: 0.01, def: 1, port: true },
      { key: 'amp', label: 'แอมพลิจูด', kind: 'range', min: 0, max: 1.5, step: 0.01, def: 0.8, port: true },
      { key: 'restart', label: 'ตำแหน่ง', kind: 'button', text: '⏮ เริ่มต้นใหม่', act: 'restart' },
    ],
    create(ctx, p, env) {
      const out = ctx.createGain(); out.gain.value = p.amp;
      let buf = null, src = null, offset = 0, t0 = 0, rate = p.rate, status = 'empty', dead = false, ended = false;
      const dur = () => (buf ? buf.duration : 0);
      const pos = () => {
        if (!src) return offset;
        const x = offset + (ctx.currentTime - t0) * rate, d = dur();
        return p.loop ? x % d : Math.min(x, d);
      };
      const halt = () => {
        if (!src) return;
        offset = pos(); const s = src; src = null; s.onended = null;
        try { s.stop(); } catch (e) {} s.disconnect();
      };
      const go = () => {
        if (!buf || src || !p.play) return;
        if (offset >= dur() - 0.01) offset = 0;
        const s = ctx.createBufferSource(); s.buffer = buf; s.loop = !!p.loop; s.playbackRate.value = rate;
        s.connect(out); s.start(0, offset); t0 = ctx.currentTime; src = s;
        s.onended = () => { if (src !== s) return; src = null; offset = 0; s.disconnect(); ended = true; env.emit('audioend', { name: p.file }); };
      };
      const load = (name) => {
        halt(); buf = null; offset = 0;
        if (!name) { status = 'empty'; return; }
        status = 'loading';
        AudioStore.get(ctx, name).then((b) => {
          if (dead || p.file !== name) return;
          buf = b; status = b ? 'ok' : 'missing'; go();
        });
      };
      const this_ = {};
      Object.assign(this_, {
        inputs: [], outputs: [out],
        info: () => ({ buf, pos: pos(), dur: dur(), playing: !!src, status }),
        takeEnded() { const e = ended; ended = false; return e; },
        set(k, v) {
          if (k === 'amp') ramp(out.gain, v, ctx);
          else if (k === 'file') load(v);
          else if (k === 'play') { if (v) go(); else halt(); }
          else if (k === 'loop') { if (src) src.loop = !!v; }
          else if (k === 'rate') { if (src) { offset = pos(); t0 = ctx.currentTime; src.playbackRate.setTargetAtTime(v, ctx.currentTime, 0.01); } rate = v; }
        },
        seek(sec) { const was = !!src; halt(); offset = clamp(sec, 0, Math.max(0, dur() - 0.01)); if (was) go(); },
        restart() { this_.seek(0); if (!src) go(); },
        runReset() { this_.seek(0); ended = false; },          // หยุดกราฟ → รันครั้งหน้าเริ่มเพลงจากต้น
        dispose() { dead = true; halt(); out.disconnect(); },
      });
      load(p.file);
      return this_;
    },
    compute(n) {
      // เล่นจบ (ไม่วนซ้ำ) → ปุ่มเล่นกลับเป็น “หยุดชั่วคราว”
      if (n.audio.takeEnded() && !n.driven.has('play')) { n.params.play = false; n.pe.play = false; n.ctl.play && n.ctl.play(false); }
      const i = n.audio.info(); return [i.pos, i.dur];
    },
    readout(n) {
      const i = n.audio.info();
      if (i.status === 'empty') return '<span class="na">ยังไม่ได้เลือกไฟล์</span>';
      if (i.status === 'loading') return '<span class="na">กำลังโหลด…</span>';
      if (i.status === 'missing') return AudioStore.libBlocked
        ? '<span class="na">เปิดผ่าน localhost เพื่อใช้ไฟล์ในโปรเจกต์</span>'
        : '<span class="na">ไม่พบไฟล์ในเครื่องนี้ — เลือกไฟล์ใหม่</span>';
      const f = i.dur ? (i.pos / i.dur) * 100 : 0;
      return `<span class="seek" title="คลิกเพื่อเลื่อนตำแหน่ง"><i style="width:${f.toFixed(1)}%"></i></span> ${i.playing ? '▶' : '❚❚'} ${fmtT(i.pos)} <b>/</b> ${fmtT(i.dur)}`;
    },
    seekable: true,
  };

  DEFS.mic = {
    title: 'ไมโครโฟน', cat: 'source',
    desc: 'รับเสียงจริงจากไมโครโฟน',
    inputs: [], outputs: ['ออก'],
    params: [{ key: 'gain', label: 'อัตราขยาย', kind: 'range', min: 0, max: 4, step: 0.01, def: 1, port: true }],
    create(ctx, p, env) {
      const out = ctx.createGain(); out.gain.value = p.gain;
      let stream = null, src = null, dead = false, asking = false, told = false;
      const close = () => { if (src) src.disconnect(); if (stream) stream.getTracks().forEach((t) => t.stop()); src = stream = null; };
      // ขอไมค์เฉพาะตอนรัน · หยุด = คืนไมค์ทันที (ไฟไมค์ของเบราว์เซอร์ดับ)
      const sync = () => {
        if (dead || ctx.state !== 'running') { close(); return; }
        if (stream || asking) return;
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          if (!told) env.toast('เบราว์เซอร์นี้ใช้ไมโครโฟนไม่ได้ (ต้องเปิดผ่าน localhost หรือ https)');
          told = true; return;
        }
        asking = true;
        navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
          .then((s) => {
            asking = false;
            if (dead || ctx.state !== 'running') { s.getTracks().forEach((t) => t.stop()); return; }
            stream = s; src = ctx.createMediaStreamSource(s); src.connect(out);
            if (!told) env.toast('🎙 ไมโครโฟนพร้อมใช้งาน');
            told = true;
          })
          .catch((e) => { asking = false; env.toast('เปิดไมโครโฟนไม่ได้: ' + e.message); });
      };
      ctx.addEventListener('statechange', sync); sync();
      return {
        inputs: [], outputs: [out],
        set(k, v) { if (k === 'gain') ramp(out.gain, v, ctx); },
        dispose() { dead = true; ctx.removeEventListener('statechange', sync); close(); out.disconnect(); },
      };
    },
  };

  /* =====================================================================
   *  แหล่งเสียงสำหรับแล็บฟิสิกส์ และเสียงสำเร็จรูปสำหรับแอป/เกม
   * ===================================================================== */
  // ท่อ/เชือก: ความถี่สั่นพ้องลำดับที่ n
  const MEDIA = [['open', 'ท่อปลายเปิดทั้งสองข้าง'], ['closed', 'ท่อปลายปิดหนึ่งข้าง'], ['string', 'เชือกตรึงสองปลาย']];
  const swSpeed = (p) => (p.medium === 'string' ? Math.max(1, +p.vs || 200) : 331 + 0.6 * (+p.T || 0));
  const swOrder = (p) => Math.max(1, Math.round(+p.n || 1));
  const swFreq = (p) => { const v = swSpeed(p), L = Math.max(0.01, +p.L || 1), k = swOrder(p); return p.medium === 'closed' ? ((2 * k - 1) * v) / (4 * L) : (k * v) / (2 * L); };
  // ขนาดการกระจัดตามตำแหน่ง u = x/L (0 = ปลายซ้าย)
  const swShape = (p, u) => { const k = swOrder(p); return p.medium === 'open' ? Math.cos(k * Math.PI * u) : p.medium === 'closed' ? Math.sin(((2 * k - 1) * Math.PI * u) / 2) : Math.sin(k * Math.PI * u); };
  DEFS.standing = {
    title: 'ท่อสั่นพ้อง / เส้นเชือก (คลื่นนิ่ง)', cat: 'source', view: 'standing', viewH: 74,
    desc: 'จำลองการสั่นพ้องในท่อและเชือก แสดงตำแหน่งบัพ (N) และปฏิบัพ (A) พร้อมเสียงที่ความถี่สั่นพ้อง',
    inputs: [], outputs: ['ออก'], vouts: ['ความถี่สั่นพ้อง Hz', 'ความยาวคลื่น λ (m)'],
    params: [
      { key: 'medium', label: 'ตัวกลาง', kind: 'select', def: 'open', options: MEDIA },
      { key: 'L', label: 'ความยาว L (m)', kind: 'range', min: 0.1, max: 3, step: 0.01, def: 0.5, port: true },
      { key: 'n', label: 'ลำดับ n', kind: 'range', min: 1, max: 8, step: 1, def: 1, port: true, type: 'int' },
      { key: 'T', label: 'อุณหภูมิ °C (ท่อ)', kind: 'range', min: -20, max: 50, step: 0.5, def: 25, port: true },
      { key: 'vs', label: 'อัตราเร็วบนเชือก m/s', kind: 'num', def: 200, port: true },
      { key: 'amp', label: 'แอมพลิจูด', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.3, port: true },
    ],
    create(ctx, p) {
      const out = ctx.createGain(); out.gain.value = p.amp;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = swFreq(p); o.connect(out); o.start();
      return {
        inputs: [], outputs: [out],
        set(k, v) { if (k === 'amp') ramp(out.gain, v, ctx); else ramp(o.frequency, swFreq(p), ctx, 0.01); },
        dispose() { try { o.stop(); } catch (e) {} o.disconnect(); out.disconnect(); },
      };
    },
    compute(n) { const f = swFreq(n.pe); return [f, swSpeed(n.pe) / f]; },
    draw(n, g, W, H, ctx) {
      const p = n.pe, x0 = 10, x1 = W - 10, mid = H / 2 - 4, A = H * 0.3, ph = Math.cos(2 * Math.PI * 1.2 * ctx.currentTime);
      clearView(g, W, H);
      // ตัวท่อ / เชือก
      g.strokeStyle = '#3a3a44'; g.lineWidth = 1;
      if (p.medium !== 'string') { g.strokeRect(x0, mid - A - 4, x1 - x0, 2 * A + 8); if (p.medium === 'closed') { g.fillStyle = '#9a9aa8'; g.fillRect(x0 - 3, mid - A - 4, 4, 2 * A + 8); } }
      else { g.fillStyle = '#9a9aa8'; g.fillRect(x0 - 3, mid - A - 4, 3, 2 * A + 8); g.fillRect(x1, mid - A - 4, 3, 2 * A + 8); }
      // ซองคลื่นนิ่ง (เส้นจาง) + รูปคลื่นขณะนี้
      const curve = (amp, style, lw) => { g.strokeStyle = style; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80, x = x0 + u * (x1 - x0), y = mid - amp * A * swShape(p, u); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); };
      curve(1, 'rgba(53,194,162,.25)', 1); curve(-1, 'rgba(53,194,162,.25)', 1); curve(ph, '#35c2a2', 1.6);
      // บัพ (N) และปฏิบัพ (A)
      g.font = '8px ' + FONT;
      for (let i = 0; i <= 200; i++) {
        const u = i / 200, s = swShape(p, u), s0 = swShape(p, (i - 1) / 200), s1 = swShape(p, (i + 1) / 200), x = x0 + u * (x1 - x0);
        if (Math.abs(s) < 0.02 && (i === 0 || Math.abs(s0) > Math.abs(s))) { g.fillStyle = '#f0584e'; g.beginPath(); g.arc(x, mid, 2.2, 0, 7); g.fill(); g.fillText('N', x - 2.5, H - 3); }
        else if (Math.abs(s) > 0.995 && Math.abs(s) >= Math.abs(s0) && Math.abs(s) >= Math.abs(s1)) { g.fillStyle = '#c8e04c'; g.fillText('A', x - 2.5, H - 3); }
      }
      if (n.readout && (n._rt = (n._rt || 0) + 1) % 6 === 0) n.readout.innerHTML = `<b>f${swOrder(p) > 1 ? swOrder(p) : '₁'}</b> = ${fmtV(swFreq(p))} Hz <b>·</b> λ = ${fmtV(swSpeed(p) / swFreq(p))} m<br><span class="na">v = ${fmtV(swSpeed(p))} m/s${p.medium === 'closed' ? ' · ท่อปิดมีแต่ฮาร์มอนิกคี่' : ''}</span>`;
    },
  };

  DEFS.sweep = {
    title: 'กวาดความถี่ (Frequency Sweep)', cat: 'source',
    desc: 'ไล่ความถี่จากต่ำไปสูงตามเวลา — ทดสอบช่วงการได้ยินของหู หรือดูการตอบสนองของตัวกรองบนกราฟ',
    inputs: [], outputs: ['ออก'], vouts: ['ความถี่ปัจจุบัน Hz', 'ความคืบหน้า (0–1)'], exec: { in: true, outs: ['ทำต่อทันที', 'เมื่อกวาดเสร็จ'] },
    params: [
      { key: 'f0', label: 'เริ่ม Hz', kind: 'num', def: 20, port: true },
      { key: 'f1', label: 'จบ Hz', kind: 'num', def: 20000, port: true },
      { key: 'dur', label: 'เวลา (วินาที)', kind: 'num', def: 10, port: true },
      { key: 'curve', label: 'การไล่', kind: 'select', def: 'log', options: [['log', 'ลอการิทึม (เท่ากันทุกอ็อกเทฟ)'], ['lin', 'เชิงเส้น']] },
      { key: 'wave', label: 'รูปคลื่น', kind: 'select', def: 'sine', options: [['sine', 'ไซน์'], ['triangle', 'สามเหลี่ยม'], ['square', 'สี่เหลี่ยม'], ['sawtooth', 'ฟันเลื่อย']] },
      { key: 'amp', label: 'แอมพลิจูด', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.3, port: true },
      { key: 'stop', label: '', kind: 'button', text: '■ หยุดกวาด', act: 'halt' },
    ],
    create(ctx, p) {
      const out = ctx.createGain(); out.gain.value = 0;
      const S = { o: null, t0: 0, dur: 0, f0: 0, f1: 0, log: true, on: false };
      const halt = () => { if (!S.o) return; const o = S.o; S.o = null; S.on = false; out.gain.setTargetAtTime(0, ctx.currentTime, 0.01); setTimeout(() => { try { o.stop(); } catch (e) {} o.disconnect(); }, 100); };
      return {
        inputs: [], outputs: [out], S,
        go() {
          halt();
          const t = ctx.currentTime + 0.02, f0 = Math.max(1, +p.f0 || 20), f1 = Math.max(1, +p.f1 || 20000), d = Math.max(0.05, +p.dur || 1);
          const o = ctx.createOscillator(); o.type = p.wave; o.frequency.setValueAtTime(f0, t);
          if (p.curve === 'lin') o.frequency.linearRampToValueAtTime(f1, t + d); else o.frequency.exponentialRampToValueAtTime(f1, t + d);
          o.connect(out); o.start(t); o.stop(t + d + 0.05);
          out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(p.amp, t + 0.02); out.gain.setValueAtTime(p.amp, t + d - 0.03); out.gain.linearRampToValueAtTime(0, t + d);
          Object.assign(S, { o, t0: t, dur: d, f0, f1, log: p.curve !== 'lin', on: true });
          o.onended = () => { if (S.o === o) { S.o = null; S.on = false; } o.disconnect(); };
          return d;
        },
        halt, runReset: halt,
        set(k, v) { if (k === 'amp' && S.on) out.gain.setTargetAtTime(v, ctx.currentTime, 0.01); },
        now() { if (!S.on) return null; const u = clamp((ctx.currentTime - S.t0) / S.dur, 0, 1); return [S.log ? S.f0 * Math.pow(S.f1 / S.f0, u) : S.f0 + (S.f1 - S.f0) * u, u]; },
        dispose() { halt(); out.disconnect(); },
      };
    },
    run(n, env) { const d = n.audio.go(); n._runs = (n._runs || 0) + 1; const S = n.audio.S, o = S.o; env.later(d, n, 1, () => S.o === o); return 0; },
    compute(n) { const v = n.audio.now(); return v || [n.vout[0] || 0, n.vout[1] || 0]; },
    readout(n) { const v = n.audio.now(); return v ? `<b>${fmtHz(v[0])} Hz</b> <span class="seek"><i style="width:${(v[1] * 100).toFixed(1)}%"></i></span>` : n._runs ? '■ กวาดเสร็จแล้ว' : notYet; },
  };

  /* ---------- เปียโนย่อส่วน: คลิกแป้นบนโหนด / แป้นพิมพ์คอม (A W S E D F T G Y H U J K) / คีย์บอร์ด MIDI ---------- */
  const KB_KEYS = 'awsedftgyhujk';   // C … C (13 แป้น)
  const KB_W = [0, 2, 4, 5, 7, 9, 11], KB_B = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];   // [ครึ่งเสียง, หลังแป้นขาวที่]
  function kbHit(n, x, y, W, H) {
    const oct = 2, wN = 7 * oct + 1, ww = W / wN, base = 12 * (Math.round(+n.pe.oct || 4) + 1);
    if (y < H * 0.6) for (let o = 0; o < oct; o++) for (const [s, wi] of KB_B) { const bx = (o * 7 + wi + 1) * ww - ww * 0.3; if (x >= bx && x <= bx + ww * 0.6) return base + o * 12 + s; }
    const wi = clamp(Math.floor(x / ww), 0, wN - 1);
    return base + Math.floor(wi / 7) * 12 + KB_W[wi % 7];
  }
  DEFS.keyboard = {
    title: 'เปียโนย่อส่วน (Mini Keyboard)', cat: 'source', view: 'keys', viewH: 54,
    desc: 'คลิกแป้นบนโหนด กดแป้นพิมพ์คอม หรือคีย์บอร์ด MIDI เพื่อเล่นโน้ต — ใช้ทดสอบเสียง หรือเป็นแป้นควบคุมในแอปดนตรี',
    inputs: [], outputs: ['เสียงออก'], vouts: ['ความถี่ Hz', 'ชื่อโน้ต', 'เลข MIDI', 'ความแรง (0–1)'], vtypes: ['num', 'str', 'int', 'num'],
    exec: { in: false, outs: ['เมื่อกดแป้น', 'เมื่อปล่อยแป้น'] },
    params: [
      { key: 'oct', label: 'อ็อกเทฟ', kind: 'range', min: 1, max: 6, step: 1, def: 4, port: true, type: 'int' },
      { key: 'wave', label: 'เสียงในตัว', kind: 'select', def: 'triangle', options: [['triangle', 'สามเหลี่ยม'], ['sine', 'ไซน์'], ['square', 'สี่เหลี่ยม'], ['sawtooth', 'ฟันเลื่อย'], ['off', 'ไม่เล่นเสียง (ส่งแต่ค่า)']] },
      { key: 'amp', label: 'ความดัง', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.4, port: true },
      { key: 'pc', label: 'แป้นพิมพ์คอม', kind: 'toggle', def: true, labels: ['A–K เล่นได้', 'ไม่ใช้'] },
      { key: 'midi', label: 'รับ MIDI', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่'] },
    ],
    create(ctx, p, env) {
      const out = ctx.createGain(); out.gain.value = 1;
      const voices = new Map();
      midiStart(env);
      return {
        inputs: [], outputs: [out], down: new Set(),
        on(m, vel = 1) {
          if (p.wave === 'off') return;
          this.off(m, true);
          const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
          o.type = p.wave; o.frequency.value = midiHz(m);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p.amp * vel, t + 0.01); g.gain.setTargetAtTime(p.amp * vel * 0.6, t + 0.01, 0.3);
          o.connect(g); g.connect(out); o.start(t);
          voices.set(m, { o, g });
        },
        off(m, now) {
          const v = voices.get(m); if (!v) return; voices.delete(m);
          const t = ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, now ? 0.005 : 0.08);
          v.o.stop(t + (now ? 0.05 : 0.6)); v.o.onended = () => { v.o.disconnect(); v.g.disconnect(); };
        },
        runReset() { this.down.clear(); for (const m of [...voices.keys()]) this.off(m, true); },
        dispose() { midiStop(); for (const m of [...voices.keys()]) this.off(m, true); out.disconnect(); },
      };
    },
    // กด/ปล่อยแป้น (จากทุกช่องทาง) → เสียงในตัว + ค่า ◆ + เส้นดำเนินการ
    press(n, m, vel, env) { n.audio.down.add(m); n.audio.on(m, vel); n.vout = [midiHz(m), noteName(m), m, vel]; n._got = (n._got || 0) + 1; env.fireNow(n, 0); },
    release(n, m, env) { if (!n.audio.down.delete(m)) return; n.audio.off(m); env.fireNow(n, 1); },
    onView(n, x, y, phase, env) {
      const d = DEFS.keyboard;
      if (phase === 'down') { const m = kbHit(n, x, y, n.view.W, n.view.H); n._ptr = m; d.press(n, m, 1, env); }
      else if (n._ptr != null) { d.release(n, n._ptr, env); n._ptr = null; }
    },
    grabKey: (n, k) => !!n.params.pc && KB_KEYS.includes(k),
    on: ['keydown', 'keyup', 'midi'],
    handle(n, data, env, kind) {
      const d = DEFS.keyboard;
      if (kind === 'midi') { if (!n.params.midi) return null; if (data.on) d.press(n, data.note, data.vel / 127, env); else d.release(n, data.note, env); return null; }
      if (!n.params.pc) return null;
      const i = KB_KEYS.indexOf(data); if (i < 0) return null;
      const m = 12 * (Math.round(+n.pe.oct || 4) + 1) + i;
      if (kind === 'keydown') d.press(n, m, 1, env); else d.release(n, m, env);
      return null;
    },
    draw(n, g, W, H) {
      const oct = 2, wN = 7 * oct + 1, ww = W / wN, base = 12 * (Math.round(+n.pe.oct || 4) + 1), down = n.audio.down;
      g.fillStyle = '#0c0c0f'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < wN; i++) {
        const m = base + Math.floor(i / 7) * 12 + KB_W[i % 7];
        g.fillStyle = down.has(m) ? '#35c2a2' : '#e9e9ef'; g.fillRect(i * ww + 0.5, 0, ww - 1, H - 1);
        if (i % 7 === 0) { g.fillStyle = '#55555f'; g.font = '7px ' + FONT; g.fillText('C' + (Math.round(+n.pe.oct || 4) + Math.floor(i / 7)), i * ww + 2, H - 4); }
      }
      for (let o = 0; o < oct; o++) for (const [s, wi] of KB_B) {
        const m = base + o * 12 + s, bx = (o * 7 + wi + 1) * ww - ww * 0.3;
        g.fillStyle = down.has(m) ? '#35c2a2' : '#1d1d22'; g.fillRect(bx, 0, ww * 0.6, H * 0.6);
      }
    },
    readout(n) { return n._got ? `<b>${esc(n.vout[1])}</b> · ${fmtV(n.vout[0])} Hz · MIDI ${n.vout[2]}` : '<span class="na">คลิกแป้น หรือกด A W S E D F …</span>'; },
  };

  /* ---------- เสียงเอฟเฟกต์เกม: สังเคราะห์สด ไม่ต้องใช้ไฟล์ .wav/.mp3 ---------- */
  const SFX = [['coin', 'เหรียญ'], ['jump', 'กระโดด'], ['explosion', 'ระเบิด'], ['beep', 'บี๊บ'], ['laser', 'เลเซอร์'], ['powerup', 'เพิ่มพลัง'], ['hit', 'โดนชน'], ['win', 'ชนะด่าน'], ['lose', 'แพ้']];
  function playSfx(ctx, out, kind, k, amp) {
    const t = ctx.currentTime + 0.005;
    const tone = (type, f, t0, d, a = 1, f2, curve) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
      o.frequency.setValueAtTime(f * k, t0);
      if (f2) (curve === 'lin' ? o.frequency.linearRampToValueAtTime(f2 * k, t0 + d) : o.frequency.exponentialRampToValueAtTime(f2 * k, t0 + d));
      g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(amp * a, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, t0 + d);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + d + 0.02); o.onended = () => { o.disconnect(); g.disconnect(); };
    };
    const noise = (t0, d, f0, f1, a = 1, type = 'lowpass') => {
      const s = ctx.createBufferSource(), bq = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuffer(ctx, 'white'); bq.type = type; bq.frequency.setValueAtTime(f0, t0); bq.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + d);
      g.gain.setValueAtTime(amp * a, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + d);
      s.connect(bq); bq.connect(g); g.connect(out); s.start(t0, Math.random() * 2); s.stop(t0 + d + 0.02); s.onended = () => { s.disconnect(); bq.disconnect(); g.disconnect(); };
    };
    if (kind === 'coin') { tone('square', 988, t, 0.08, 0.5); tone('square', 1319, t + 0.07, 0.35, 0.5); }
    else if (kind === 'jump') tone('square', 260, t, 0.22, 0.45, 720, 'exp');
    else if (kind === 'explosion') { noise(t, 1.1, 2400, 60, 1.2); tone('sine', 90, t, 0.6, 0.8, 35); }
    else if (kind === 'beep') tone('sine', 880, t, 0.18, 0.8);
    else if (kind === 'laser') tone('sawtooth', 1600, t, 0.25, 0.4, 180);
    else if (kind === 'powerup') [523, 659, 784, 1047, 1319].forEach((f, i) => tone('square', f, t + i * 0.06, 0.12, 0.35));
    else if (kind === 'hit') { noise(t, 0.15, 3000, 400, 0.9, 'bandpass'); tone('square', 160, t, 0.15, 0.5, 60); }
    else if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, t + i * 0.12, i === 3 ? 0.7 : 0.18, 0.7));
    else if (kind === 'lose') [392, 370, 349, 330].forEach((f, i) => tone('triangle', f, t + i * 0.2, i === 3 ? 0.8 : 0.22, 0.7, i === 3 ? 300 : 0));
  }
  DEFS.sfx = {
    title: 'เสียงเอฟเฟกต์เกม (SFX Synth)', cat: 'source',
    desc: 'สร้างเสียงเอฟเฟกต์สำเร็จรูป (เหรียญ กระโดด ระเบิด บี๊บ …) ได้ทันทีเมื่อเส้นดำเนินการมาถึง ไม่ต้องหาไฟล์เสียง',
    inputs: [], outputs: ['เสียงออก'], exec: { in: true, outs: [''] },
    params: [
      { key: 'kind', label: 'รูปแบบเสียง', kind: 'select', def: 'coin', options: SFX },
      { key: 'pitch', label: 'ระดับเสียง ×', kind: 'range', min: 0.5, max: 2, log: true, step: 0.01, def: 1, port: true },
      { key: 'amp', label: 'ความดัง', kind: 'range', min: 0, max: 1, step: 0.01, def: 0.6, port: true },
      { key: 'test', label: '', kind: 'button', text: '▶ ฟังตัวอย่าง', act: 'test' },
    ],
    create(ctx, p) {
      const out = ctx.createGain();
      return { inputs: [], outputs: [out], play() { playSfx(ctx, out, p.kind, +p.pitch || 1, +p.amp); }, test() { this.play(); }, dispose() { out.disconnect(); } };
    },
    run(n) { n.audio.play(); n._last = n.pe.kind; n._cnt = (n._cnt || 0) + 1; return 0; },
    readout(n) { return n._last == null ? notYet : `<b>เล่น</b> ${esc((SFX.find((s) => s[0] === n._last) || ['', n._last])[1])} · ${n._cnt} ครั้ง`; },
  };

  annotate({
    osc: { sub: 'กำเนิดคลื่น' },
    noise: { sub: 'กำเนิดคลื่น' },
    sweep: { sub: 'กำเนิดคลื่น' },
    standing: { sub: 'ฟิสิกส์ของเสียง' },
    file: { sub: 'ไฟล์และไมโครโฟน' },
    mic: { sub: 'ไฟล์และไมโครโฟน' },
    keyboard: { sub: 'ดนตรีและเกม' },
    sfx: { sub: 'ดนตรีและเกม' },
  });
})();
