/* SoundNode — นิยามโหนดทั้งหมด
 * โหนดเสียง: create() สร้างกราฟ Web Audio จริง
 * โหนดค่าตัวเลข: compute() คำนวณทุกเฟรม แล้วส่งค่าไปตามเส้นบาง (พอร์ตรูปเพชร)
 * พารามิเตอร์ที่มี port จะมีพอร์ตรูปเพชรให้ต่อค่าตัวเลขเข้ามาควบคุมได้
 */
(() => {
  'use strict';

  // ไอคอนหัวโหนด (12×12)
  const I = (d, fill) => `<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="${d}" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"'}/></svg>`;
  const ICON = {
    event: I('M7 1 L2.5 7 H6 L5 11 L9.5 5 H6 Z', true),
    flow: I('M2 6 H5 M5 6 L8 2.5 H10.5 M5 6 L8 9.5 H10.5 M9 1 L10.6 2.5 L9 4 M9 8 L10.6 9.5 L9 11'),
    action: I('M2 2.5 H10 M2 6 H7 M2 9.5 H5 M8.5 8 L10.5 10 M10.5 8 L8.5 10'),
    query: I('M5 2 A3 3 0 1 1 5 8 A3 3 0 1 1 5 2 M7.3 7.3 L10.5 10.5'),
    calc: I('M2 2 H10 V10 H2 Z M2 6 H10 M6 2 V10'),
    source: I('M1 6 C2.5 1.5 4 1.5 5.5 6 S8.5 10.5 11 6'),
    process: I('M2 3 H10 M2 9 H10 M4.5 1.5 V4.5 M7.5 7.5 V10.5'),
    mix: I('M9.5 2 H2.5 L6 6 L2.5 10 H9.5'),
    analyze: I('M1.5 10.5 H10.5 M3 8 V6 M6 8 V3 M9 8 V5'),
    output: I('M2 4.5 H4 L7 2 V10 L4 7.5 H2 Z M9 4 C10 5 10 7 9 8'),
    note: I('M2 2 H10 V8 L7.5 10.5 H2 Z M7.5 10.5 V8 H10'),
  };

  /* fam: logic = ลอจิกกราฟ (มีเส้นดำเนินการสีขาว) · audio = สัญญาณเสียง
   * ink = สีตัวอักษรบนหัวโหนด */
  const CATS = {
    event:   { fam: 'logic', name: 'จุดเชื่อมอีเวนต์',     th: 'จุดเริ่มการทำงาน',          color: '#e8568c', ink: '#fff' },
    flow:    { fam: 'logic', name: 'จุดควบคุมการไหล',     th: 'สองสาขา / หลายสาขา',      color: '#ff8a4c', ink: '#fff' },
    action:  { fam: 'logic', name: 'จุดเชื่อมดำเนินการ',   th: 'ทำงานตามลำดับเส้นขาว',      color: '#a6d34a', ink: '#141a08' },
    query:   { fam: 'logic', name: 'ค้นหาจุดเชื่อม',       th: 'รับค่าตัวแปร / ค้นหาค่า',    color: '#5563dc', ink: '#fff' },
    calc:    { fam: 'logic', name: 'จุดเชื่อมการคำนวณ',   th: 'คำนวณ เปรียบเทียบ แปลงค่า',  color: '#1f86c4', ink: '#fff' },
    source:  { fam: 'audio', name: 'แหล่งเสียง',          th: 'กำเนิดคลื่นเสียง',          color: '#35c2a2', ink: '#07211b' },
    process: { fam: 'audio', name: 'ประมวลผลเสียง',       th: 'ปรับแต่งสัญญาณเสียง',       color: '#a385f2', ink: '#fff' },
    mix:     { fam: 'audio', name: 'รวมคลื่น',            th: 'ซ้อนทับคลื่น',               color: '#e3b23c', ink: '#1e1606' },
    analyze: { fam: 'audio', name: 'วิเคราะห์',            th: 'มองเห็นเสียง',               color: '#8ea3bb', ink: '#10151b' },
    output:  { fam: 'audio', name: 'เอาต์พุต',             th: 'ส่งเสียงออก',                color: '#dcdaf4', ink: '#16151f' },
    note:    { fam: 'other', name: 'ความคิดเห็น',          th: 'กล่องข้อความ',               color: '#5d5d69', ink: '#fff' },
  };
  Object.entries(CATS).forEach(([k, c]) => { c.icon = ICON[k]; });
  // วิธีใช้ของแต่ละกลุ่ม (แสดงในการ์ด ? ของโหนด)
  const USE = {
    event: 'เป็นจุดเริ่มของเส้นขาว ▶ ไม่มีจุดเข้า เมื่อเหตุการณ์เกิดขึ้นจะส่งงานออกทาง ▶ ด้านขวา — ลากไปต่อกับโหนดควบคุมการไหล (ส้ม) หรือโหนดดำเนินการ (เขียว)',
    flow: 'รับงานทาง ▶ ด้านซ้ายบน แล้วเลือกว่าจะส่งงานต่อทางไหน ต่อค่าเงื่อนไขหรือตัวแปรควบคุมด้วยเส้นบาง ◆ จากโหนดคำนวณ (ฟ้า) หรือค้นหา (น้ำเงินอมม่วง)',
    action: 'ทำงานเฉพาะเมื่อเส้นขาว ▶ มาถึง โดยดึงค่าล่าสุดจากช่อง ◆ ก่อนทำงาน แล้วส่งงานต่อทาง ▶ ด้านขวาเพื่อทำขั้นถัดไป',
    query: 'ไม่มีเส้นขาว — คอยให้ค่าตลอดเวลา ลากจุด ◆ ด้านขวาไปยังช่องของโหนดที่ต้องใช้ค่านี้',
    calc: 'ไม่มีเส้นขาว — คำนวณใหม่ทุกเฟรม และคำนวณซ้ำทันทีเมื่อโหนดดำเนินการขอค่า ต่อค่าเข้าที่ ◆ ซ้าย แล้วนำผลลัพธ์ ◆ ขวาไปใช้',
    source: 'สร้างสัญญาณเสียง ลากจุด ● ด้านขวาไปยังโหนดประมวลผล วิเคราะห์ หรือลำโพง',
    process: 'รับเสียงทาง ● ซ้าย ปรับแต่ง แล้วส่งออกทาง ● ขวา พารามิเตอร์ที่มี ◆ ควบคุมด้วยค่าตัวเลขจากโหนดอื่นได้',
    mix: 'รวมเสียงหลายเส้นเข้าด้วยกันตามหลักการซ้อนทับ y = Σ xᵢ',
    analyze: 'ต่อคั่นกลางเส้นเสียงเพื่อดูรูปคลื่น สเปกตรัม หรือความดัง เสียงยังผ่านไปต่อได้ทาง ● ขวา',
    output: 'ต่อเสียงเข้าทาง ● ซ้ายเพื่อฟัง เสียงผ่านตัวจำกัดเสียงเพื่อถนอมหูเสมอ',
    note: 'พิมพ์คำอธิบายไว้ในกราฟ ไม่มีผลต่อการทำงาน',
  };
  Object.entries(CATS).forEach(([k, c]) => { c.use = USE[k]; });
  const FAMS = { logic: 'ลอจิกกราฟ · เส้นดำเนินการ', audio: 'สัญญาณเสียง', other: 'อื่น ๆ' };
  // หมวดย่อยตามเรื่อง (แท็บในแผงโหนด) — โหนดหนึ่งอยู่ได้หลายหมวด · โหนดใหม่ที่ไม่อยู่ในหมวดใดยังเห็นในแท็บ “ทั้งหมด”
  const TOPICS = [
    { id: 'all', name: 'ทั้งหมด', icon: '☰' },
    { id: 'flow', name: 'ลำดับงาน', icon: '▶', types: ['ev_start', 'ev_key', 'ev_button', 'ev_cross', 'branch', 'multi', 'seq', 'loop', 'wait'] },
    { id: 'var', name: 'ตัวแปร', icon: '𝑥', types: ['getvar', 'setvar', 'addvar', 'ev_var', 'getlocal', 'setlocal'] },
    { id: 'list', name: 'รายการ', icon: '≣', types: ['list_make', 'list_get', 'list_find', 'list_has', 'list_len', 'list_insert', 'list_set', 'list_remove', 'list_clear', 'list_each'] },
    { id: 'timer', name: 'ตัวจับเวลา', icon: '⏱', types: ['timer_start', 'ev_timer', 'timer_ctl', 'timer_state', 'ev_tick', 'wait'] },
    { id: 'time', name: 'วันและเวลา', icon: '📅', types: ['ts_now', 'ts_split', 'ts_make', 'ts_format', 'duration', 'time'] },
    { id: 'signal', name: 'สัญญาณ', icon: '📡', types: ['signal', 'ev_signal'] },
    { id: 'math', name: 'คำนวณ', icon: '∑', types: ['number', 'math', 'expr', 'compare', 'logic', 'select', 'convert', 'func', 'map', 'random', 'wavelen', 'lfo'] },
    { id: 'text', name: 'ข้อความ', icon: '💬', types: ['print', 'printstr', 'speak', 'ts_format', 'note'] },
    { id: 'sound', name: 'เสียง', icon: '♪', types: ['osc', 'noise', 'file', 'mic', 'play', 'playfile', 'speak', 'recorder', 'gain', 'invert', 'delay', 'filter', 'aswitch', 'aswitchN', 'mix', 'level', 'scope', 'fft', 'meter', 'watch', 'speaker'] },
  ];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nowS = () => performance.now() / 1000;

  const ramp = (param, v, ctx, tc = 0.01) => param.setTargetAtTime(v, ctx.currentTime, tc);
  const FONT = '"IBM Plex Sans Thai", "JetBrains Mono", monospace';

  const fmtV = (v) => {
    if (Array.isArray(v)) return nice(v);
    if (typeof v === 'string') { if (v.trim() === '' || !isFinite(v)) return v.length > 22 ? v.slice(0, 21) + '…' : v; v = +v; }
    if (v == null || !isFinite(v)) return '—';
    const a = Math.abs(v);
    return a >= 1000 ? v.toFixed(1) : a >= 10 ? v.toFixed(2) : v.toFixed(3);
  };
  const fmtHz = (f) => (f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 0 : 1) + 'k' : Math.round(f) + '');

  /* ---------- รูปคลื่นที่คุมเฟสได้ (อนุกรมฟูริเยร์ → PeriodicWave) ----------
   * x(t) = Σ bₙ sin(n(ωt + φ)) = Σ bₙ cos(nφ) sin(nωt) + bₙ sin(nφ) cos(nωt)
   */
  function buildWave(ctx, type, phaseDeg) {
    const N = type === 'sine' ? 2 : 96;
    const real = new Float32Array(N), imag = new Float32Array(N);
    const phi = (phaseDeg * Math.PI) / 180;
    for (let n = 1; n < N; n++) {
      let b = 0;
      if (type === 'sine') b = n === 1 ? 1 : 0;
      else if (type === 'square') b = n % 2 ? 4 / (Math.PI * n) : 0;
      else if (type === 'sawtooth') b = ((2 / Math.PI) * (n % 2 ? 1 : -1)) / n;
      else if (type === 'triangle') b = n % 2 ? ((8 / (Math.PI * Math.PI)) * (((n - 1) / 2) % 2 ? -1 : 1)) / (n * n) : 0;
      real[n] = b * Math.sin(n * phi);
      imag[n] = b * Math.cos(n * phi);
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: true });
  }

  const noiseCache = {};
  function noiseBuffer(ctx, color) {
    const key = color + ctx.sampleRate;
    if (noiseCache[key]) return noiseCache[key];
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0, peak = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      let v = w;
      if (color === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;    b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;    b5 = -0.7616 * b5 - w * 0.016898;
        v = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926;
      } else if (color === 'brown') {
        last = (last + 0.02 * w) / 1.02; v = last;
      }
      d[i] = v; peak = Math.max(peak, Math.abs(v));
    }
    const g = 0.9 / (peak || 1);
    for (let i = 0; i < len; i++) d[i] *= g;
    return (noiseCache[key] = buf);
  }

  const COL = { bg: '#0c0c0f', grid: '#1b1b21', axis: '#2a2a32', txt: '#6d6d78', trace: '#7cd0ff' };
  const clearView = (g, W, H) => { g.fillStyle = COL.bg; g.fillRect(0, 0, W, H); };

  const DEFS = {};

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

  /* ---------- คลังไฟล์เสียง: เก็บไฟล์ใน IndexedDB เพื่อให้เปิดแอปใหม่แล้วยังอยู่ ---------- */
  const AudioStore = (() => {
    const mem = new Map();           // name → AudioBuffer
    const pending = new Map();       // กันโหลดไฟล์เดียวกันซ้ำพร้อมกันหลายโหนด
    const LIB_RE = /^audio\//;
    let dbp = null, libBlocked = false;
    const db = () => dbp || (dbp = new Promise((res) => {
      try {
        const r = indexedDB.open('soundnode.audio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      } catch (e) { res(null); }
    }));
    const tx = (mode, fn) => db().then((d) => d && new Promise((res) => {
      try { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q && q.result); t.onerror = () => res(null); } catch (e) { res(null); }
    }));
    return {
      async put(ctx, name, bytes) {
        const buf = await ctx.decodeAudioData(bytes.slice(0));
        mem.set(name, buf);
        if (bytes.byteLength < 60e6) tx('readwrite', (s) => s.put(bytes, name));
        return buf;
      },
      async get(ctx, name) {
        if (mem.has(name)) return mem.get(name);
        if (pending.has(name)) return pending.get(name);
        const job = (async () => {
          let bytes = null;
          if (LIB_RE.test(name)) {
            // ไฟล์ในโฟลเดอร์ audio/ ของโปรเจกต์ (ต้องเปิดผ่านเซิร์ฟเวอร์ เช่น localhost)
            try { const r = await fetch(encodeURI(name)); if (r.ok) bytes = await r.arrayBuffer(); } catch (e) { libBlocked = location.protocol === 'file:'; }
          } else bytes = await tx('readonly', (s) => s.get(name));
          if (!bytes) return null;
          try { const buf = await ctx.decodeAudioData(bytes.slice(0)); mem.set(name, buf); return buf; } catch (e) { return null; }
        })();
        pending.set(name, job);
        const b = await job; pending.delete(name); return b;
      },
      get libBlocked() { return libBlocked; },
    };
  })();
  window.SN_AUDIO = AudioStore;
  // ไฟล์เสียงที่มากับโปรเจกต์ (โฟลเดอร์ audio/) — เพิ่มไฟล์ใหม่ได้ที่นี่
  window.SN_LIBRARY = [
    ['audio/Skyward Citadel.mp3', 'Skyward Citadel'],
    ['audio/Moored in Dreams.mp3', 'Moored in Dreams'],
    ['audio/Duckle Em Down.mp3', 'Duckle Em Down'],
    // เสียงประกาศสถานีรถไฟฟ้า (สังเคราะห์ด้วยเสียงอ่านของ Windows: ไทย + อังกฤษ)
    ['audio/station/01-siam.wav', 'ประกาศ: สถานีต่อไป สยาม'],
    ['audio/station/02-chidlom.wav', 'ประกาศ: สถานีต่อไป ชิดลม'],
    ['audio/station/03-phloenchit.wav', 'ประกาศ: สถานีต่อไป เพลินจิต'],
    ['audio/station/04-nana.wav', 'ประกาศ: สถานีต่อไป นานา'],
    ['audio/station/05-asok.wav', 'ประกาศ: สถานีต่อไป อโศก'],
    ['audio/station/terminal.wav', 'ประกาศ: สถานีปลายทาง'],
  ];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const fmtT = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };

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
        s.onended = () => { if (src !== s) return; src = null; offset = 0; s.disconnect(); ended = true; };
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
      let stream = null, src = null, dead = false;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        env.toast('เบราว์เซอร์นี้ใช้ไมโครโฟนไม่ได้ (ต้องเปิดผ่าน localhost หรือ https)');
      } else {
        navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
          .then((s) => {
            if (dead) { s.getTracks().forEach((t) => t.stop()); return; }
            stream = s; src = ctx.createMediaStreamSource(s); src.connect(out);
            env.toast('🎙 ไมโครโฟนพร้อมใช้งาน');
          })
          .catch((e) => env.toast('เปิดไมโครโฟนไม่ได้: ' + e.message));
      }
      return {
        inputs: [], outputs: [out],
        set(k, v) { if (k === 'gain') ramp(out.gain, v, ctx); },
        dispose() { dead = true; if (stream) stream.getTracks().forEach((t) => t.stop()); if (src) src.disconnect(); out.disconnect(); },
      };
    },
  };

  /* =====================================================================
   *  ลอจิกกราฟ
   *  เส้นดำเนินการ (exec, เส้นขาวหนา ▶) บอก “ลำดับการทำงาน”:
   *    อีเวนต์ → ควบคุมการไหล → ดำเนินการ
   *  exec: { in: มีจุดเข้า ▶ ไหม, outs: ป้ายของจุดออก ▶ }
   *  run(n, env) → หมายเลขจุดออกที่ไปต่อ | [หลายจุดตามลำดับ] | null (หยุดตรงนี้)
   *  โหนดค้นหา / คำนวณไม่มีเส้นขาว: ถูกคำนวณทุกเฟรม และถูก “ดึงค่าใหม่” ทันทีที่โหนดดำเนินการต้องใช้
   * ===================================================================== */
  function nice(v) {
    if (Array.isArray(v)) return '[' + v.slice(0, 10).map(nice).join(', ') + (v.length > 10 ? `, … (${v.length} ค่า)` : '') + ']';
    if (typeof v === 'string' && (v.trim() === '' || !isFinite(v))) return v.trim() === '' ? '“”' : v;   // ข้อความ เช่น ชื่อไฟล์
    return v == null || !isFinite(v) ? '—' : Number.isInteger(+v) ? String(+v) : fmtV(+v);
  }
  const notYet = '<span class="na">ยังไม่ทำงาน</span>';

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
    params: [{ key: 'name', label: 'ตัวแปร', kind: 'varselect', def: '', any: true }],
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
    desc: 'เลือกทางตามค่าของตัวแปรควบคุม (switch) เพิ่มสาขาได้',
    inputs: [], outputs: [], exec: { in: true, outs: ['ค่าเริ่มต้น'] }, cases: true, rebuildOn: ['mode'],
    params: [
      { key: 'x', label: 'ตัวแปรควบคุม', kind: 'num', def: 1, port: true },
      { key: 'mode', label: 'เทียบแบบ', kind: 'select', def: 'eq', options: [['eq', 'เท่ากับค่า'], ['lt', 'น้อยกว่าค่า (ช่วง)']] },
      { key: 'cases', label: '', kind: 'cases', def: [1, 2] },
    ],
    run(n) {
      const x = +n.pe.x, cs = n.params.cases || [];
      const i = n.params.mode === 'lt' ? cs.findIndex((c) => x < c) : cs.findIndex((c) => Math.abs(c - x) < 1e-9);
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

  /* ---------------- จุดเชื่อมดำเนินการ (สีเขียว) ---------------- */
  DEFS.setvar = {
    title: 'ตั้งค่าตัวแปรโหนดกราฟ', cat: 'action',
    desc: 'เขียนค่าลงตัวแปรกราฟ เมื่อเส้นดำเนินการมาถึง',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'ชื่อตัวแปร', kind: 'varselect', def: '' },
      { key: 'value', label: 'ค่าตัวแปร', kind: 'num', def: 0, port: true, anyval: true },
      { key: 'fire', label: 'ทำให้เกิดอีเวนต์', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่'] },
    ],
    run(n, env) { n._last = env.setVar(n.pe.name, Array.isArray(n.pe.value) ? n.pe.value : +n.pe.value, !!n.pe.fire); return 0; },
    readout(n) { return n._last == null ? notYet : `<b>${esc(n.pe.name)}</b> ← ${nice(n._last)}`; },
  };

  DEFS.addvar = {
    title: 'เพิ่มค่าตัวแปร', cat: 'action',
    desc: 'บวกค่าเข้าตัวแปรกราฟ เช่น ตัวนับจำนวนครั้ง',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      { key: 'name', label: 'ชื่อตัวแปร', kind: 'varselect', def: '' },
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

  /* ---------------- ค้นหาจุดเชื่อม (สีน้ำเงินอมม่วง) ---------------- */
  DEFS.getvar = {
    title: 'รับตัวแปรโหนดกราฟ', cat: 'query',
    desc: 'อ่านค่าตัวแปรกราฟ (แผงซ้าย)',
    inputs: [], outputs: [], vouts: ['ค่าตัวแปร'],
    params: [{ key: 'name', label: 'ชื่อตัวแปร', kind: 'varselect', def: '' }],
    compute(n, t, env) { const v = env.vars().find((x) => x.name === n.pe.name); return [v ? (Array.isArray(v.value) ? v.value : +v.value) : null]; },
    readout(n) { return `<b>${esc(n.pe.name) || '—'}</b> = ${nice(n.vout[0])}`; },
  };

  DEFS.getlocal = {
    title: 'รับตัวแปรเฉพาะที่', cat: 'query',
    desc: 'อ่านตัวแปรเฉพาะที่โดยไม่ต้องลากเส้น',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [{ key: 'name', label: 'ชื่อ', kind: 'localselect', def: 'x' }],
    compute(n, t, env) { return [env.locals.has(n.pe.name) ? env.locals.get(n.pe.name) : null]; },
    readout(n) { return n.vout[0] == null ? `<b>${esc(n.pe.name)}</b> ยังไม่ถูกตั้งค่า` : `<b>${esc(n.pe.name)}</b> = ${nice(n.vout[0])}`; },
  };

  DEFS.random = {
    title: 'รับจำนวนเต็มแบบสุ่ม', cat: 'query',
    desc: 'สุ่มจำนวนเต็มใหม่ทุกครั้งที่โหนดดำเนินการขอค่า',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'lo', label: 'ขั้นต่ำ', kind: 'num', def: 1, port: true },
      { key: 'hi', label: 'ขีดจำกัด', kind: 'num', def: 10, port: true },
    ],
    compute(n, t, env) {
      if (env.pulling || n._v == null) {
        const a = Math.ceil(Math.min(+n.pe.lo, +n.pe.hi)), b = Math.floor(Math.max(+n.pe.lo, +n.pe.hi));
        n._v = a + Math.floor(Math.random() * (b - a + 1));
      }
      return [n._v];
    },
    readout(n) { return `<b>ล่าสุด</b> ${nice(n.vout[0])}`; },
  };

  DEFS.time = {
    title: 'รับเวลา', cat: 'query',
    desc: 'เวลาที่ผ่านไปตั้งแต่เปิดหน้า (วินาที)',
    inputs: [], outputs: [], vouts: ['วินาที'],
    params: [],
    compute() { return [nowS()]; },
    readout(n) { return `<b>t</b> = ${n.vout[0].toFixed(1)} s`; },
  };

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

  const CMP = {
    eq: ['A = B (เท่ากันหรือไม่)', (a, b) => Math.abs(a - b) < 1e-9], ne: ['A ≠ B', (a, b) => Math.abs(a - b) >= 1e-9],
    gt: ['A > B', (a, b) => a > b], lt: ['A < B', (a, b) => a < b], ge: ['A ≥ B', (a, b) => a >= b], le: ['A ≤ B', (a, b) => a <= b],
  };
  DEFS.compare = {
    title: 'เปรียบเทียบ', cat: 'calc',
    desc: 'เทียบ A กับ B ได้ จริง (1) หรือ เท็จ (0) — ใช้ต่อเข้า “สองสาขา”',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'a', label: 'ป้อนค่า 1', kind: 'num', def: 0, port: true },
      { key: 'op', label: 'เงื่อนไข', kind: 'select', def: 'eq', options: Object.entries(CMP).map(([k, v]) => [k, v[0]]) },
      { key: 'b', label: 'ป้อนค่า 2', kind: 'num', def: 0, port: true },
    ],
    compute(n) { return [(CMP[n.pe.op] || CMP.eq)[1](+n.pe.a, +n.pe.b) ? 1 : 0]; },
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

  const CONV = {
    int: ['จำนวนเต็ม (ปัดเศษ)', Math.round], floor: ['จำนวนเต็ม (ปัดลง)', Math.floor],
    bool: ['จริง / เท็จ (1 / 0)', (x) => (x !== 0 ? 1 : 0)], pct: ['เปอร์เซ็นต์ (×100)', (x) => x * 100],
    db: ['dB → เท่า', (x) => Math.pow(10, x / 20)], lin: ['เท่า → dB', (x) => 20 * Math.log10(Math.max(1e-9, Math.abs(x)))],
  };
  DEFS.convert = {
    title: 'การแปลงประเภทข้อมูล', cat: 'calc',
    desc: 'แปลงค่าเป็นจำนวนเต็ม จริง/เท็จ เปอร์เซ็นต์ หรือ dB',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'x', label: 'ป้อนค่า', kind: 'num', def: 0, port: true },
      { key: 'to', label: 'แปลงเป็น', kind: 'select', def: 'int', options: Object.entries(CONV).map(([k, v]) => [k, v[0]]) },
    ],
    compute(n) { return [(CONV[n.pe.to] || CONV.int)[1](+n.pe.x)]; },
    readout(n) { return `<b>=</b> ${fmtV(n.vout[0])}`; },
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

  /* =====================================================================
   *  รายการ (list) — ตัวแปรที่เก็บได้หลายค่า เรียงตาม ID เริ่มจาก 0
   *  ช่อง “รายการ”: เลือกตัวแปรรายการในโหนด หรือต่อเส้น ◆ จาก “รับตัวแปรโหนดกราฟ” / “ประกอบรายการ”
   * ===================================================================== */
  const LIST = { key: 'list', label: 'รายการ', kind: 'listsel', def: '', port: true, anyval: true };
  const ID = (v) => Math.round(+v || 0);
  // ค่าในรายการเป็นได้ทั้งตัวเลขและข้อความ (เช่น ชื่อไฟล์เสียง): ข้อความที่เป็นตัวเลข → ตัวเลข
  const isNumText = (v) => typeof v === 'string' && v.trim() !== '' && isFinite(v);
  const val = (v) => (typeof v === 'number' ? v : isNumText(v) ? +v : Array.isArray(v) ? v.length : v == null ? 0 : typeof v === 'boolean' ? +v : String(v));
  const same = (a, b) => { a = val(a); b = val(b); return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : String(a) === String(b); };
  const findIdx = (a, v) => a.findIndex((x) => same(x, v));
  const VALUE = (label = 'ค่า') => ({ key: 'value', label, kind: 'anyval', def: 0, port: true, anyval: true });
  const outOf = (i, a) => (a.length ? `ID ${i} อยู่นอกรายการ (มี ID 0–${a.length - 1})` : `รายการว่าง ไม่มี ID ${i}`);
  const lname = (n) => (Array.isArray(n.pe.list) ? 'รายการ' : n.pe.list || 'รายการ');
  // fn คืนข้อความ = ทำไม่ได้ (แจ้งใน Log), ไม่คืนค่า = สำเร็จ
  function listDo(n, env, fn, ok) {
    const r = env.listEdit(n.pe.list, fn);
    n._temp = false;
    if (!r) { n._err = 'ยังไม่ได้เลือกตัวแปรรายการ'; n._last = null; }
    else if (typeof r.res === 'string') { n._err = r.res; n._last = null; }
    else { n._err = null; n._last = ok(r.arr); n._len = r.arr.length; n._temp = r.temp; }
    if (n._err) env.log(`${n.title}: ${n._err}`, 'warn', n);
    return 0;
  }
  const listRO = (n) => (n._err ? `<span class="na">${esc(n._err)}</span>` : n._last == null ? notYet
    : `${n._last} · ยาว ${n._len}${n._temp ? ' <span class="na">(รายการชั่วคราว ไม่ถูกเก็บ)</span>' : ''}`);
  const itemParams = (prefix, count, label, extra) => Array.from({ length: count }, (_, i) => ({ key: prefix + i, label: label(i), kind: 'num', def: 0, port: true, item: i, ...extra }));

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

  DEFS.list_get = {
    title: 'รับค่าที่สอดคล้องกับรายการ', cat: 'query',
    desc: 'อ่านค่าที่ตำแหน่ง ID (เริ่มจาก 0)',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [LIST, { key: 'index', label: 'ID (เริ่มจาก 0)', kind: 'num', def: 0, port: true }],
    compute(n, t, env) {
      const a = env.listOf(n.pe.list), i = ID(n.pe.index);
      n._a = a; n._i = i;
      return [a && i >= 0 && i < a.length ? a[i] : null];
    },
    readout(n) { return !n._a ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : n.vout[0] == null ? `<span class="na">${esc(outOf(n._i, n._a))}</span>` : `<b>ID ${n._i}</b> = ${nice(n.vout[0])}`; },
  };

  DEFS.list_find = {
    title: 'ค้นหาและส่งคืนรายการ ID', cat: 'query',
    desc: 'หาทุก ID ที่มีค่านี้ ส่งคืนเป็นรายการ ID (ไม่พบ = รายการว่าง) พร้อม ID แรกที่พบ (ไม่พบ = −1)',
    inputs: [], outputs: [], vouts: ['รายการ ID', 'ID แรก'],
    params: [LIST, VALUE()],
    compute(n, t, env) {
      const a = env.listOf(n.pe.list); if (!a) return [null, null];
      const ids = []; a.forEach((x, i) => { if (same(x, n.pe.value)) ids.push(i); });
      if (n._ids && n._ids.length === ids.length && n._ids.every((x, i) => x === ids[i])) return [n._ids, ids.length ? ids[0] : -1];   // ผลเดิม → รายการเดิม
      n._ids = ids;
      return [ids, ids.length ? ids[0] : -1];
    },
    readout(n) {
      const ids = n.vout[0];
      return ids == null ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : !ids.length ? `ไม่พบ ${esc(nice(n.pe.value))} → <b>[ ]</b> · ID แรก −1` : `พบที่ <b>ID ${nice(ids)}</b> · ID แรก ${ids[0]}`;
    },
  };

  DEFS.list_has = {
    title: 'รายการนี้มีค่าหรือไม่', cat: 'query',
    desc: 'ตรวจว่ามีค่านี้ในรายการไหม ได้ 1 (มี) หรือ 0 (ไม่มี)',
    inputs: [], outputs: [], vouts: ['มีค่า'],
    params: [LIST, VALUE()],
    compute(n, t, env) { const a = env.listOf(n.pe.list); return [a ? (findIdx(a, n.pe.value) >= 0 ? 1 : 0) : null]; },
    readout(n) { return n.vout[0] == null ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : n.vout[0] ? `<b class="yes">มี</b> ${nice(n.pe.value)}` : `<b class="no">ไม่มี</b> ${nice(n.pe.value)}`; },
  };

  DEFS.list_len = {
    title: 'รับความยาวรายการ', cat: 'query',
    desc: 'จำนวนค่าในรายการ (ID สุดท้าย = ความยาว − 1)',
    inputs: [], outputs: [], vouts: ['ความยาว'],
    params: [LIST],
    compute(n, t, env) { const a = env.listOf(n.pe.list); return [a ? a.length : null]; },
    readout(n) { return n.vout[0] == null ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : `<b>ยาว</b> ${n.vout[0]} ค่า`; },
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
    create(ctx, p) {
      const out = ctx.createGain(); out.gain.value = p.amp;
      let cur = null, dead = false;
      const stop = () => { if (!cur) return; const s = cur; cur = null; s.onended = null; try { s.stop(); } catch (e) {} s.disconnect(); };
      return {
        inputs: [], outputs: [out],
        // โหลดล่วงหน้าเมื่อชื่อไฟล์เปลี่ยน (เช่น สถานีถัดไป) → ตอนเล่นจริงไม่ต้องรอ
        set(k, v) { if (k === 'amp') ramp(out.gain, v, ctx); else if (k === 'file' && v) AudioStore.get(ctx, String(v)); },
        play(name, done) {
          AudioStore.get(ctx, name).then((buf) => {
            if (dead) return;
            if (!buf) { done(null); return; }
            if (p.cut) stop();
            const s = ctx.createBufferSource(); s.buffer = buf; s.connect(out); s.start();
            s.onended = () => { s.disconnect(); if (cur === s) cur = null; };
            cur = s; done(buf.duration, s);
          });
        },
        isCur: (s) => cur === s,
        playing: () => !!cur,
        stop,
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
    create(ctx) {
      let mine = 0;
      return {
        inputs: [], outputs: [],
        running: () => ctx.state === 'running',
        add() { mine++; }, done() { mine = Math.max(0, mine - 1); },
        speaking: () => mine > 0,
        dispose() { if (mine && TTS) TTS.cancel(); },
      };
    },
    run(n, env) {
      const x = n.pe.x, xs = Array.isArray(x) ? x.join(', ') : typeof x === 'number' ? String(+x.toFixed(4)) : String(x == null ? '' : x);
      const text = String(n.pe.text).replace(/\{x\}/g, xs).trim();
      n._text = text;
      if (!TTS) { n._err = 'เบราว์เซอร์นี้ไม่มีเสียงอ่าน'; env.log(`${n.title}: ${n._err}`, 'warn', n); return 0; }
      if (!text) return 0;
      if (!n.audio.running()) { n._err = 'ปิดเสียงอยู่ — กด ▶ เริ่มเสียง'; return 0; }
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
        if (secs < 0.05) { env.toast('ยังไม่มีเสียงเข้า — ต่อไมโครโฟนเข้า ● เสียงเข้า แล้วเปิดเสียง'); R.chunks = [[], []]; return; }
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
        recStop: finish,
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
        if (!i.running) env.toast('เปิดเสียงก่อน (▶ เริ่มเสียง) จึงจะบันทึกได้');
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

  /* ---------------- สัญญาณ (ส่ง ↔ รับตามชื่อ) ---------------- */
  /* สัญญาณของโปรเจกต์: สร้างที่แผงซ้าย (ชื่อ + พารามิเตอร์ที่มีชื่อและประเภท) ใช้ร่วมกันทุกไฟล์ในโปรเจกต์
   * ส่งสัญญาณในไฟล์หนึ่ง → “เมื่อได้รับสัญญาณ” ชื่อเดียวกันในทุกไฟล์ที่เปิดอยู่ทำงาน */
  const SIG_TYPES = [['num', 'ตัวเลข'], ['int', 'จำนวนเต็ม'], ['bool', 'จริง/เท็จ'], ['text', 'ข้อความ'], ['list', 'รายการ'], ['any', 'ค่าใดก็ได้']];
  const SIG_MAX = 8;
  const sigTypeName = (t) => (SIG_TYPES.find((x) => x[0] === t) || ['', 'ค่าใดก็ได้'])[1];
  function sigCoerce(v, t) {
    if (t === 'list') return Array.isArray(v) ? v.slice() : v == null || v === '' ? [] : [val(v)];
    if (t === 'text') return Array.isArray(v) ? v.join(', ') : typeof v === 'number' ? String(+v.toFixed(6)) : String(v == null ? '' : v);
    if (Array.isArray(v)) v = v.length;
    if (t === 'bool') return v === true || (typeof v === 'number' ? v !== 0 : !!v && v !== '0' && v !== 'false') ? 1 : 0;
    if (t === 'num' || t === 'int') { const x = typeof v === 'number' ? v : parseFloat(v); const y = isFinite(x) ? x : 0; return t === 'int' ? Math.round(y) : y; }
    return val(v);
  }
  window.SN_SIGTYPES = SIG_TYPES; window.SN_sigCoerce = sigCoerce;
  // ป้ายช่องตามนิยามสัญญาณ เช่น “ความถี่ · ตัวเลข”
  const sigParamLabel = (n, d, env) => { const s = env && env.sigDef(n.params.name); const p = s && s.params[d.item]; return p ? `${p.name} · ${sigTypeName(p.type)}` : null; };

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
      if (!s) { n._err = n.pe.name ? `ไม่มีสัญญาณ “${n.pe.name}” ในโปรเจกต์` : 'ยังไม่ได้เลือกสัญญาณ'; env.log(`${n.title}: ${n._err} — สร้างที่แผงซ้าย “สัญญาณของโปรเจกต์”`, 'warn', n); return 0; }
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

  /* =====================================================================
   *  ประทับเวลา (timestamp) — จำนวนวินาทีนับจาก 1 ม.ค. 1970 00:00 UTC
   *  แสดงผลตามเวลาประเทศไทย UTC+7 เสมอ
   * ===================================================================== */
  const TZ = 7 * 3600;
  const TH_MONTH = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const TH_DAY = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const p2 = (x) => String(x).padStart(2, '0');
  const tsParts = (ts) => {
    const d = new Date((Math.floor(+ts || 0) + TZ) * 1000);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay() };
  };
  const tsText = (ts, fmt) => {
    const t = tsParts(ts), be = t.y + 543, time = `${p2(t.h)}:${p2(t.mi)}:${p2(t.s)}`;
    if (fmt === 'date') return `${t.d}/${t.mo}/${be}`;
    if (fmt === 'time') return time;
    if (fmt === 'hm') return `${p2(t.h)}:${p2(t.mi)} น.`;
    if (fmt === 'full') return `วัน${TH_DAY[t.wd]}ที่ ${t.d} ${TH_MONTH[t.mo - 1]} ${be} เวลา ${time}`;
    if (fmt === 'iso') return `${t.y}-${p2(t.mo)}-${p2(t.d)}T${time}+07:00`;
    return `${t.d}/${t.mo}/${be} ${time}`;
  };
  const durParts = (sec) => {
    const neg = sec < 0; let s = Math.floor(Math.abs(+sec || 0));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    return { neg, d, h, m, s };
  };

  DEFS.ts_now = {
    title: 'รับประทับเวลาปัจจุบัน (UTC+7)', cat: 'query',
    desc: 'ประทับเวลาตอนนี้ = วินาทีนับจาก 1 ม.ค. 1970 (Unix) แสดงตามเวลาประเทศไทย',
    inputs: [], outputs: [], vouts: ['ประทับเวลา'],
    params: [{ key: 'whole', label: 'ปัดเป็นวินาทีเต็ม', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่ (มีทศนิยม)'] }],
    compute(n) { const t = Date.now() / 1000; return [n.pe.whole ? Math.floor(t) : t]; },
    readout(n) { return `<b>${esc(tsText(n.vout[0]))}</b><br><span class="na">${Math.floor(n.vout[0])}</span>`; },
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

  /* =====================================================================
   *  ตัวจับเวลาแบบตั้งชื่อ — เดินตามลำดับวินาทีในรายการ วนซ้ำได้
   * ===================================================================== */
  const TIMER = { key: 'name', label: 'ชื่อตัวจับเวลา', kind: 'timersel', def: 'ตัวจับเวลา1' };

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

  DEFS.ev_timer = {
    title: 'เมื่อตัวจับเวลาเกิดผล', cat: 'event',
    desc: 'ทำงานทุกครั้งที่ช่วงเวลาในลำดับของตัวจับเวลาชื่อนี้ครบ',
    inputs: [], outputs: [], vouts: ['ลำดับ', 'ค่าวนซ้ำปัจจุบัน', 'วินาทีของลำดับนี้'], exec: { in: false, outs: ['เกิดผล', 'จบลำดับ (ไม่วนซ้ำ)'] },
    params: [TIMER],
    readout(n) { return n._got ? `<b>เกิดผล</b> ${n._got} ครั้ง · ลำดับ ${n.vout[0]} · รอบที่ ${n.vout[1]}` : '<span class="na">รอตัวจับเวลา</span>'; },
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

  DEFS.timer_state = {
    title: 'รับสถานะตัวจับเวลา', cat: 'query',
    desc: 'ดูว่าตัวจับเวลากำลังทำงานไหม อยู่ลำดับไหน รอบที่เท่าไร เหลืออีกกี่วินาที',
    inputs: [], outputs: [], vouts: ['ทำงานอยู่ (1/0)', 'ลำดับถัดไป', 'ค่าวนซ้ำปัจจุบัน', 'เหลือ (วินาที)'],
    params: [TIMER],
    compute(n, t, env) {
      const s = env.timerInfo(String(n.pe.name));
      return s ? [s.paused ? 0 : 1, s.i, s.round, Math.max(0, s.left)] : [0, -1, 0, 0];
    },
    readout(n) { return n.vout[1] < 0 ? '<span class="na">ไม่ได้ทำงาน</span>' : `${n.vout[0] ? '▶' : '❚❚'} ลำดับ ${n.vout[1]} · รอบ ${n.vout[2]} · <b>เหลือ ${n.vout[3].toFixed(1)} s</b>`; },
  };

  /* ---------------- ความคิดเห็น ---------------- */
  DEFS.note = {
    title: 'ความคิดเห็น', cat: 'note',
    desc: 'กล่องข้อความอธิบายกราฟ',
    inputs: [], outputs: [],
    params: [{ key: 'text', label: '', kind: 'area', def: 'พิมพ์คำอธิบายตรงนี้…' }],
  };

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

  // บันทึกยอดความถี่ลง Log เมื่อยอดเปลี่ยน (เกินครึ่งเสียง) และนิ่งพอ — ไม่บันทึกทุกเฟรม
  const NOTE = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const noteOf = (f) => {
    const m = 69 + 12 * Math.log2(f / 440), r = Math.round(m), c = Math.round((m - r) * 100);
    return { key: r, name: NOTE[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1), cents: c };
  };
  function logPeak(n, peak) {
    const now = performance.now(), key = peak ? noteOf(peak.f).key : 'quiet';
    if (key !== n._pk) { n._pk = key; n._pt = now; return; }                 // เพิ่งเปลี่ยน → รอให้นิ่งก่อน
    const held = now - n._pt;
    if (!peak) {
      if (held > 250) n._pLogged = 'quiet';                                  // เงียบสั้น ๆ → โน้ตถัดไปบันทึกใหม่ได้แม้เป็นโน้ตเดิม
      if (n._pAny && !n._qLogged && held > 2000) { n._qLogged = true; n.audio.log('เงียบ — ไม่พบยอดความถี่ที่ชัดเจน', 'info', n); }
      return;
    }
    if (key === n._pLogged || held < 250 || now - (n._pLt || 0) < 1000) return;
    n._pLogged = key; n._pAny = true; n._qLogged = false; n._pLt = now;
    const nt = noteOf(peak.f), f = peak.f < 1000 ? peak.f.toFixed(1) + ' Hz' : (peak.f / 1000).toFixed(3) + ' kHz';
    n.audio.log(`ยอดความถี่ ${f} ≈ โน้ต ${nt.name} (${nt.cents >= 0 ? '+' : ''}${nt.cents} เซนต์) · ${peak.db.toFixed(0)} dB`, 'info', n);
  }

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

  /* ---------- วิธีใช้แบบละเอียด (การ์ด ? บนหัวโหนด) ---------- */
  const HELP = {
    file: ['กด “เลือกไฟล์…” หรือลากไฟล์เสียงจากเครื่องมาวางบนพื้นที่กราฟ (mp3, wav, ogg, m4a, flac)', 'ต่อ ● ออก ไปยังลำโพง สเปกตรัม หรือตัวกรอง เพื่อฟังและวิเคราะห์เสียงจริง', 'คลิกที่แถบความคืบหน้าเพื่อเลื่อนตำแหน่ง · ◆ ตำแหน่ง/ความยาว ใช้เป็นค่าตัวเลขได้', 'ไฟล์ถูกเก็บไว้ในเบราว์เซอร์เครื่องนี้ เปิดแอปใหม่ก็ยังอยู่ (ไฟล์ .json ที่บันทึกเก็บแค่ชื่อไฟล์)'],
    osc: ['ปรับความถี่ (เสียงสูง-ต่ำ) แอมพลิจูด (ความดัง) และเฟส (จุดเริ่มของคลื่น)', 'ต่อ ● ออก ไปยังลำโพงเพื่อฟัง หรือออสซิลโลสโคปเพื่อดูรูปคลื่น', 'ตัวอย่าง: สองตัวที่ความถี่ต่างกัน 3 Hz รวมกัน → ได้ยินบีตส์ 3 ครั้งต่อวินาที'],
    fft: ['ต่อคั่นเส้นเสียง ภาพแสดงว่าเสียงประกอบด้วยความถี่อะไรบ้าง (แกนนอน = ความถี่, แกนตั้ง = ความแรง dB)', 'เส้นประสีเหลือง = ยอดความถี่ที่แรงที่สุด', '“บันทึกยอด = ลง Log” → เมื่อยอดเปลี่ยนไปเกินครึ่งเสียงและนิ่งพอ จะบันทึกความถี่และชื่อโน้ต (เช่น 440 Hz ≈ A4) ลงแท็บบันทึก', 'ภาพเดียวกันแสดงขนาดใหญ่ใน “จอภาพสด” ของแท็บบันทึกด้วย'],
    invert: ['คูณสัญญาณด้วย −1 รูปคลื่นจะกลับหัว', 'รวมกับคลื่นเดิมใน Σ รวมคลื่น → หักล้างกันจนเงียบ (หลักการหูฟังตัดเสียงรบกวน)'],
    filter: ['ผ่านต่ำ: ตัดเสียงแหลมที่สูงกว่าความถี่ตัด · ผ่านสูง: ตัดเสียงทุ้ม', 'ตัดแถบ (notch): ตัดเฉพาะความถี่ใกล้ความถี่ตัด', 'ค่า Q สูง = ช่วงที่ตัดแคบและคมขึ้น'],
    level: ['ต่อคั่นเส้นเสียง แล้วใช้ ◆ dB หรือ RMS เป็นค่าความดัง', 'หน่วงค่ามาก = ค่านิ่งขึ้นแต่ตอบสนองช้าลง'],
    ev_tick: ['ทำงานซ้ำทุก ๆ กี่วินาทีตามที่ตั้ง เหมาะสำหรับตรวจค่าเป็นระยะ', 'ค่า ◆ “ครั้งที่” นับจำนวนครั้งที่ทำงาน'],
    ev_var: ['เลือกตัวแปรที่ต้องการเฝ้าดู (หรือ “ทุกตัวแปร”)', 'ทำงานทุกครั้งที่ค่าเปลี่ยน ไม่ว่าจะเปลี่ยนจากแผงซ้ายหรือจากโหนดตั้งค่า', 'ใช้ ◆ ค่าก่อน/หลังเปลี่ยน เพื่อดูว่าเปลี่ยนจากอะไรเป็นอะไร'],
    ev_button: ['กดปุ่มบนโหนดเพื่อส่งงานออกทาง ▶', 'เหมาะสำหรับสาธิตในห้องเรียน เช่น กดแล้วเล่นโน้ต'],
    ev_key: ['พิมพ์ตัวอักษรของแป้นที่ต้องการ เช่น n', 'เมื่อกดแป้นนั้น (ขณะไม่ได้พิมพ์ในช่องข้อความ) จะส่งงานออกทาง ▶ และแป้นนั้นจะไม่ทำคีย์ลัดเดิม'],
    ev_cross: ['ต่อค่าที่ต้องการเฝ้าดูเข้า ◆ ค่า และตั้งเกณฑ์', 'ข้ามขึ้น → ทาง “ขึ้นเกินเกณฑ์”, ข้ามลง → ทาง “ลงต่ำกว่าเกณฑ์”', 'ช่วงกันสั่นป้องกันไม่ให้ทำงานรัว ๆ เมื่อค่าแกว่งอยู่ใกล้เกณฑ์'],
    branch: ['เส้นขาว ▶ เข้าทางซ้ายบน', 'ต่อค่าเข้า ◆ “เงื่อนไข” เช่น จากโหนดเปรียบเทียบ (ค่า ≠ 0 คือจริง)', 'จริง → ส่งงานออกทาง “ใช่” · เท็จ → ทาง “ไม่”', 'ตัวอย่าง: ถ้าเสียงดังเกิน −15 dB ให้ลดเสียง'],
    multi: ['ต่อค่าที่ต้องการแยกเข้า ◆ “ตัวแปรควบคุม”', 'เท่ากับค่า: ไปสาขาที่ค่าตรงกันพอดี (เหมาะกับจำนวนเต็ม)', 'น้อยกว่าค่า: ไปสาขาแรกที่ x < ค่าของสาขา (ใช้แบ่งช่วง)', 'ไม่ตรงสาขาใด → ทาง “ค่าเริ่มต้น” · กด + เพิ่มสาขา / − ลบสาขา'],
    seq: ['ส่งงานออกครบทั้ง 3 ทาง เรียงจากขั้นที่ 1 ไป 3', 'ใช้เมื่ออยากให้ทำหลายเรื่องต่อกันจากอีเวนต์เดียว'],
    loop: ['ทำทาง “แต่ละรอบ” ซ้ำตั้งแต่ค่าเริ่มที่ถึงค่าถึง', 'ใช้ ◆ “รอบที่” เป็นค่าในแต่ละรอบ แล้วจึงไปทาง “เสร็จสิ้น”'],
    wait: ['รอตามจำนวนวินาที แล้วจึงส่งงานออกทาง “ทำต่อ”', 'ระหว่างรอ อีเวนต์อื่นยังทำงานได้ตามปกติ'],
    setvar: ['เลือกชื่อตัวแปร (สร้างที่แผงซ้ายก่อน)', 'ต่อค่าใหม่เข้า ◆ “ค่าตัวแปร” หรือพิมพ์เอง', '“ทำให้เกิดอีเวนต์ = ใช่” → อีเวนต์ “เมื่อตัวแปร…เปลี่ยนแปลง” จะทำงานด้วย'],
    addvar: ['บวก “เพิ่มทีละ” เข้าตัวแปรทุกครั้งที่เส้นขาวมาถึง', 'ใส่ค่าลบเพื่อลดค่า เช่น นับถอยหลัง'],
    setlocal: ['ตั้งชื่อตัวแปรเอง แล้วอ่านด้วยโหนด “รับตัวแปรเฉพาะที่” ชื่อเดียวกัน', 'ค่าอยู่เฉพาะระหว่างทำงาน ไม่ถูกบันทึกลงไฟล์'],
    print: ['แสดงข้อความแจ้งเตือนกลางจอ และบันทึกลง Log ด้วย', 'เปิด “แสดงค่าด้วย” เพื่อต่อท้ายข้อความด้วยค่าตัวเลข'],
    printstr: ['พิมพ์ข้อความลงบันทึก (Log) ที่แผงขวา แท็บ “บันทึก”', 'ใส่ {x} หรือ {y} ในข้อความเพื่อแทรกค่า เช่น “ความดัง = {x} dB”', 'เลือกระดับ ข้อมูล / คำเตือน / ข้อผิดพลาด เพื่อแยกสีในบันทึก', 'ข้อความซ้ำติดกันจะรวมเป็นบรรทัดเดียวพร้อมตัวนับ ×N'],
    play: ['เล่นเสียงสั้น ๆ หนึ่งครั้งเมื่อเส้นขาวมาถึง', 'ต่อ ● เสียงออก ไปยังลำโพง (ผ่าน Σ ได้ถ้ามีหลายตัว)'],
    getvar: ['เลือกตัวแปรกราฟ แล้วลาก ◆ ค่าตัวแปร ไปยังช่องที่ต้องการ', 'ค่าอัปเดตทันทีเมื่อตัวแปรเปลี่ยน'],
    getlocal: ['เลือกชื่อที่ถูกสร้างด้วย “ตั้งค่าตัวแปรเฉพาะที่”', 'ถ้ายังไม่ถูกตั้งค่า จะไม่ส่งค่าออก (โหนดปลายทางจางลง)'],
    random: ['ให้จำนวนเต็มสุ่มระหว่างขั้นต่ำถึงขีดจำกัด (รวมทั้งสองค่า)', 'สุ่มใหม่ทุกครั้งที่โหนดดำเนินการขอค่า'],
    compare: ['เทียบป้อนค่า 1 กับป้อนค่า 2 ได้ 1 (จริง) หรือ 0 (เท็จ)', 'มักต่อผลลัพธ์เข้า “เงื่อนไข” ของโหนดสองสาขา'],
    expr: ['พิมพ์สูตรโดยใช้ a, b, c และเวลา t เช่น 440 + 3*a^2', 'ใช้ฟังก์ชันได้ เช่น sin, cos, sqrt, abs, log, min, max'],
    convert: ['แปลงค่าให้อยู่ในรูปที่ต้องการ เช่น ปัดเป็นจำนวนเต็มก่อนเข้าหลายสาขา'],
    list_insert: ['สร้างตัวแปรชนิด “รายการ” ที่แผงซ้ายก่อน (⚙ → ชนิด = รายการ) แล้วเลือกในช่อง “รายการ” หรือต่อเส้น ◆ จาก “รับตัวแปรโหนดกราฟ”', 'ID เริ่มจาก 0 · ค่าเดิมตั้งแต่ ID นั้นเลื่อนไปทีละช่อง', 'ID −1 หรือเกินความยาว = ต่อท้ายรายการ', 'รายการเปลี่ยน → อีเวนต์ “เมื่อตัวแปร…เปลี่ยนแปลง” ทำงานด้วย'],
    list_set: ['เลือกรายการ ใส่ ID (เริ่มจาก 0) และค่าใหม่', 'เขียนทับค่าเดิมที่ ID นั้น ความยาวรายการไม่เปลี่ยน', 'ID ที่ไม่มีในรายการ → ไม่ทำอะไร และเตือนในบันทึก (Log)'],
    list_remove: ['ลบตาม ID: ลบค่าที่ตำแหน่งนั้น · ลบตามค่า: ลบค่าแรกที่ตรงกัน', 'ค่าที่อยู่ถัดไปเลื่อนขึ้นมาแทน รายการสั้นลง 1', 'หาไม่พบหรือ ID เกิน → เตือนในบันทึก (Log)'],
    list_clear: ['ลบทุกค่า เหลือรายการว่าง (ความยาว 0)', 'ตัวแปรรายการยังอยู่ เพิ่มค่าใหม่ได้ด้วย “แทรกค่าลงในรายการ”'],
    list_each: ['ทำทาง “แต่ละรอบ” ครั้งละหนึ่งค่า เรียงจาก ID 0 จนถึงตัวสุดท้าย', 'ใช้ ◆ “ค่า” และ ◆ “ID” ของรอบนั้นกับโหนดในทาง “แต่ละรอบ”', 'วนครบแล้วจึงไปทาง “เสร็จสิ้น” · ทุกรอบเกิดในทันทีเดียว (ถ้าต่อเล่นโน้ต จะได้คอร์ด)'],
    list_get: ['เลือกรายการ แล้วใส่ ID (เริ่มจาก 0)', 'ID ที่ไม่มีในรายการ → ไม่ส่งค่าออก (โหนดปลายทางจางลง)', 'ตัวอย่าง: ต่อ ID จากตัวแปรนับ เพื่อเล่นโน้ตในรายการทีละตัว'],
    list_find: ['◆ รายการ ID = ทุก ID ที่มีค่านี้ (เป็นชนิดรายการ) ไม่พบ = รายการว่าง [ ]', 'ต่อ ◆ รายการ ID เข้า “รับค่าที่สอดคล้องกับรายการ” แล้วใส่ ID 0 → ได้ ID แรกที่พบ', 'หรือใช้ ◆ ID แรก ได้ทันที (ไม่พบ = −1)', '“ค่า” เป็นตัวเลขหรือข้อความก็ได้ เช่น ชื่อสถานี'],
    ts_now: ['ให้ประทับเวลาปัจจุบัน = จำนวนวินาทีนับจาก 1 ม.ค. 1970 00:00 UTC (Unix timestamp)', 'ต่อเข้า “แปลงประทับเวลาเป็นวันที่และเวลา” หรือ “…เป็นข้อความ” เพื่อดูเป็นเวลาไทย (UTC+7)', 'ลบกันได้: ประทับเวลา B − A = จำนวนวินาทีระหว่างสองเหตุการณ์'],
    ts_split: ['ต่อประทับเวลาเข้า ◆ แล้วได้ ปี เดือน วัน ชั่วโมง นาที วินาที ตามเวลาประเทศไทย', 'วันในสัปดาห์: 0 = อาทิตย์ … 6 = เสาร์ · มีปี พ.ศ. ให้ด้วย', 'ตัวอย่าง: เทียบ “ชั่วโมง” กับ 8 เพื่อทำออดเข้าเรียน'],
    ts_make: ['ใส่ ปี เดือน วัน ชั่วโมง นาที วินาที (เวลาไทย) ได้ประทับเวลา', 'ปีมากกว่า 2400 ถือเป็น พ.ศ. (ลบ 543 ให้อัตโนมัติ)', 'ใส่ค่าเกินได้ เช่น เดือน 13 = มกราคมปีถัดไป · ใช้คำนวณนับถอยหลังถึงวันสำคัญ'],
    ts_format: ['เลือกรูปแบบ แล้วนำ ◆ ข้อความ ไปใส่ {x} ของ “พิมพ์สตริง”', 'รูปแบบเต็มเป็นภาษาไทย ปี พ.ศ. เช่น วันพฤหัสบดีที่ 11 ธันวาคม 2569'],
    duration: ['ต่อจำนวนวินาที เช่น ประทับเวลาเป้าหมาย − ประทับเวลาปัจจุบัน', 'ได้ วัน ชั่วโมง นาที วินาที และข้อความ “12 วัน 03:04:05” · ค่าลบ = เลยมาแล้ว'],
    timer_start: ['ตั้งชื่อตัวจับเวลา แล้วต่อเส้น ◆ ลำดับ จาก “ประกอบรายการ” หรือ “รับตัวแปรโหนดกราฟ” (ตัวแปรรายการ) เท่านั้น — รับเฉพาะรายการตัวเลขวินาที', 'จับเวลาครั้งเดียว: ใช้ “ประกอบรายการ” ค่าเดียว เช่น [5]','ช่วงแรกครบ (10 s) → เกิดผลลำดับ 0, อีก 3 s → ลำดับ 1, อีก 8 s → ลำดับ 2', 'วนซ้ำ = ครบลำดับแล้วเริ่มลำดับ 0 ใหม่ (ค่าวนซ้ำปัจจุบัน +1) · เริ่มชื่อเดิมซ้ำ = เริ่มนับใหม่'],
    ev_timer: ['เลือกชื่อตัวจับเวลาที่ตั้งไว้ใน “เริ่มตัวจับเวลา”', '◆ ลำดับ = ช่วงที่เพิ่งครบ (เริ่มจาก 0) · ◆ ค่าวนซ้ำปัจจุบัน = รอบที่ (เริ่มจาก 1)', 'ต่อ ◆ ลำดับ เข้า “หลายสาขา” เพื่อทำงานต่างกันในแต่ละช่วง', 'ไม่วนซ้ำ: เมื่อครบช่วงสุดท้ายจะไปทาง “จบลำดับ” ด้วย'],
    timer_ctl: ['หยุดถาวร: ลบตัวจับเวลา (เริ่มใหม่ด้วย “เริ่มตัวจับเวลา”)', 'หยุดชั่วคราว / ทำต่อ: เวลาที่เหลือถูกเก็บไว้ · สลับ: ใช้ปุ่มเดียวกดหยุด–ทำต่อ'],
    timer_state: ['ดูได้ตลอดเวลา: ทำงานอยู่ไหม ลำดับถัดไป รอบที่เท่าไร และเหลืออีกกี่วินาที', 'ใช้ ◆ เหลือ (วินาที) ทำตัวเลขนับถอยหลังบนจอ'],
    speak: ['พิมพ์ข้อความ ใส่ {x} เพื่อแทนด้วยค่าที่ต่อเข้ามา (ตัวเลข ข้อความ หรือรายการ)', 'เลือกภาษา → ใช้เสียงอ่านภาษานั้นที่มีในเครื่อง (เสียงธรรมชาติก่อน) · เบราว์เซอร์ Edge มีเสียงอ่านภาษาไทยให้', 'อ่านจบแล้วไปทาง “เมื่ออ่านจบ” · เสียงอ่านออกลำโพงของเครื่องโดยตรง ไม่ผ่านโหนดลำโพง/การอัดเสียง'],
    recorder: ['ต่อเสียงเข้า ● (เช่น ไมโครโฟน หรือเสียงในกราฟ) — เสียงผ่านไปช่อง “ผ่าน” ได้ตามปกติ', 'คำสั่ง เริ่ม / หยุด / สลับ · ครบ “บันทึกนานสุด” แล้วหยุดและเก็บไฟล์ให้เอง', 'เก็บเสร็จ → ทาง “เมื่อบันทึกเสร็จ” และ ◆ ชื่อไฟล์ ต่อเข้า “เล่นไฟล์เสียง” เพื่อเล่นกลับได้ทันที', 'ไฟล์อยู่ในเครื่องนี้ (เปิดแอปใหม่ยังอยู่) · กด ⬇ ดาวน์โหลด WAV เพื่อเก็บออกมา'],
    playfile: ['เลือกไฟล์ในโหนด หรือต่อเส้น ◆ ชื่อไฟล์จาก “รับค่าที่สอดคล้องกับรายการ” (รายการชื่อไฟล์เสียง)', 'เส้นขาวมาถึง → เล่นหนึ่งครั้ง · ทาง “ทำต่อทันที” ไปต่อเลย · ทาง “เมื่อเล่นจบ” ไปต่อเมื่อเสียงจบ', 'ต่อ ● เสียงออก ไปยังลำโพง (ผ่าน Σ ได้)', 'ไฟล์ใน audio/ ต้องเปิดผ่าน localhost'],
    list_has: ['ได้ 1 ถ้ามีค่านี้ในรายการ ไม่มีได้ 0', 'ต่อเข้า “เงื่อนไข” ของสองสาขาได้ทันที เช่น ถ้ายังไม่มีโน้ตนี้ ค่อยแทรก'],
    list_len: ['ให้จำนวนค่าในรายการ', 'ID สุดท้าย = ความยาว − 1 · ใช้ร่วมกับ % เพื่อวนกลับไป ID 0'],
    list_make: ['พิมพ์ค่าหรือต่อเส้น ◆ เข้าแต่ละช่อง (ช่องแรก = ID 0)', 'กด + เพิ่มค่า / − ลบค่า (สูงสุด 16 ค่า)', 'นำ ◆ รายการ ไปใช้กับโหนดรายการอื่น หรือ “ตั้งค่าตัวแปรโหนดกราฟ” เพื่อเก็บลงตัวแปรรายการ'],
    signal: ['สร้างสัญญาณที่แผงซ้าย “สัญญาณของโปรเจกต์”: ตั้งชื่อ แล้วเพิ่มพารามิเตอร์ (ชื่อ + ประเภท) สูงสุด 8 ตัว', 'เลือกสัญญาณในโหนดนี้ → ช่องพารามิเตอร์ขึ้นตามนิยามให้เอง ค่าที่ส่งถูกแปลงตามประเภท', 'ทุกโหนด “เมื่อได้รับสัญญาณ” ชื่อเดียวกัน ในทุกไฟล์ที่เปิดอยู่ในโปรเจกต์ จะทำงาน — ไม่ต้องลากเส้นข้ามกราฟ'],
    ev_signal: ['เลือกสัญญาณของโปรเจกต์ → จุด ◆ ออกขึ้นตามชื่อพารามิเตอร์ของสัญญาณนั้น', 'รับได้จากไฟล์ใดก็ได้ในโปรเจกต์ที่เปิดอยู่ (แท็บที่ยังไม่เปิดไม่ได้รับ)', 'ช่วยแยกงานเป็นส่วน ๆ หรือแยกเป็นหลายไฟล์ เหมือนเรียกฟังก์ชัน'],
  };
  Object.entries(HELP).forEach(([k, v]) => { if (DEFS[k]) DEFS[k].help = v; });

  window.SN_CATS = CATS;
  window.SN_FAMS = FAMS;
  window.SN_TOPICS = TOPICS;
  window.SN_DEFS = DEFS;
  window.SN_fmtV = fmtV;
  window.SN_nice = nice;
})();
