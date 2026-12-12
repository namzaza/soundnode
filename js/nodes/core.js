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
    { id: 'flow', name: 'ลำดับงาน', icon: '▶', types: ['ev_start', 'ev_key', 'ev_keyup', 'ev_button', 'ev_cross', 'branch', 'multi', 'seq', 'loop', 'wait', 'flipflop', 'gate', 'cooldown', 'statemachine'] },
    { id: 'var', name: 'ตัวแปร', icon: '𝑥', types: ['getvar', 'setvar', 'addvar', 'ev_var', 'getlocal', 'setlocal'] },
    { id: 'list', name: 'รายการและข้อมูล', icon: '≣', types: ['list_make', 'list_get', 'list_find', 'list_has', 'list_len', 'list_insert', 'list_set', 'list_remove', 'list_clear', 'list_each', 'random2', 'table'] },
    { id: 'type', name: 'แปลงประเภทข้อมูล', icon: '⇄', types: ['convert', 'hzmidi', 'dbint', 'ts_format'] },
    { id: 'timer', name: 'ตัวจับเวลา', icon: '⏱', types: ['timer_start', 'ev_timer', 'timer_ctl', 'timer_state', 'ev_tick', 'wait', 'cooldown'] },
    { id: 'time', name: 'วันและเวลา', icon: '📅', types: ['ts_now', 'ts_split', 'ts_make', 'ts_format', 'duration', 'time'] },
    { id: 'signal', name: 'สัญญาณ', icon: '📡', types: ['signal', 'ev_signal'] },
    { id: 'device', name: 'อุปกรณ์', icon: '🔌', types: ['ev_device', 'dev_get', 'dev_send', 'compare', 'branch', 'multi', 'map', 'ev_key', 'ev_keyup', 'ev_midi'] },
    { id: 'board', name: 'บอร์ด', icon: '▥', types: ['ev_pin', 'pin_get', 'pin_out', 'pulse_in', 'brd_time', 'serial_print', 'ee_put', 'ee_get'] },
  { id: 'math', name: 'คำนวณ', icon: '∑', types: ['number', 'math', 'expr', 'compare', 'logic', 'select', 'convert', 'func', 'map', 'smooth', 'random', 'random2', 'lfo'] },
    { id: 'physics', name: 'ฟิสิกส์ของเสียง', icon: '〰', types: ['standing', 'sweep', 'wavelen', 'sos', 'dbint', 'hzmidi', 'doppler', 'reverb', 'modam', 'clip', 'spectro', 'xyscope', 'fft', 'scope'] },
    { id: 'ui', name: 'กลุ่มควบคุม UI', icon: '▣', types: ['ev_ui', 'ui_state', 'ui_libon', 'ui_liboff', 'ui_layout', 'ui_text'] },
    { id: 'game', name: 'แอปและเกม', icon: '🎮', types: ['ev_ui', 'ui_state', 'ui_libon', 'ui_liboff', 'ui_layout', 'ui_text', 'sfx', 'keyboard', 'ev_keyup', 'ev_audioend', 'ev_pitch', 'ev_midi', 'pitch', 'beat', 'bands3', 'flipflop', 'gate', 'cooldown', 'statemachine', 'random2', 'table', 'panner', 'adsr', 'comp'] },
    { id: 'text', name: 'ข้อความ', icon: '💬', types: ['print', 'printstr', 'speak', 'ts_format', 'table', 'note'] },
    { id: 'sound', name: 'เสียง', icon: '♪', types: ['osc', 'noise', 'sweep', 'standing', 'keyboard', 'sfx', 'file', 'mic', 'play', 'playfile', 'speak', 'recorder', 'gain', 'comp', 'clip', 'invert', 'delay', 'filter', 'reverb', 'adsr', 'modam', 'doppler', 'panner', 'aswitch', 'aswitchN', 'mix', 'level', 'scope', 'fft', 'spectro', 'xyscope', 'pitch', 'beat', 'bands3', 'meter', 'watch', 'speaker'] },
  ];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nowS = () => performance.now() / 1000;

  // หยุดกราฟอยู่ (เวลาเสียงไม่เดิน) → ตั้งค่าทันที ค่าไล่ตามเวลาจะไม่มีวันถึงและจอบนโหนดจะค้างค่าเก่า
  const ramp = (param, v, ctx, tc = 0.01) => {
    if (ctx.state === 'running') param.setTargetAtTime(v, ctx.currentTime, tc);
    else { param.cancelScheduledValues(0); param.value = v; }
  };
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
          // แอปที่ส่งออก (.html เดี่ยว): ไฟล์เสียงฝังมากับแอป
          try { const P = window.parent !== window && window.parent.SN_SHELL; if (P && P.audio) bytes = P.audio(name); } catch (e) {}
          if (bytes) { /* ใช้ไฟล์ที่ฝังมา */ }
          else if (LIB_RE.test(name)) {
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


  /* =====================================================================
   *  รายการ (list) — ตัวแปรที่เก็บได้หลายค่า เรียงตาม ID เริ่มจาก 0
   *  ช่อง “รายการ”: เลือกตัวแปรรายการในโหนด หรือต่อเส้น ◆ จาก “รับตัวแปรโหนดกราฟ” / “ประกอบรายการ”
   * ===================================================================== */
  const LIST = { key: 'list', label: 'รายการ', kind: 'listsel', def: '', port: true, anyval: true, type: 'list' };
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


  /* ---------------- สัญญาณ (ส่ง ↔ รับตามชื่อ) ---------------- */
  /* สัญญาณของโปรเจกต์: สร้างที่เมนู ☰ (ชื่อ + พารามิเตอร์ที่มีชื่อและประเภท) ใช้ร่วมกันทุกไฟล์ในโปรเจกต์
   * ส่งสัญญาณในไฟล์หนึ่ง → “เมื่อได้รับสัญญาณ” ชื่อเดียวกันในทุกไฟล์ที่เปิดอยู่ทำงาน */
  // ประเภทพารามิเตอร์ของสัญญาณ = ประเภทพอร์ต (ช่องรับ/ส่งของโหนดสัญญาณใช้ประเภทนี้)
  const SIG_TYPES = [['num', 'ทศนิยม'], ['int', 'จำนวนเต็ม'], ['bool', 'จริง/เท็จ'], ['str', 'สตริง'], ['file', 'ตำแหน่งไฟล์'],
    ['list_num', 'รายการทศนิยม'], ['list_int', 'รายการจำนวนเต็ม'], ['list_str', 'รายการสตริง'], ['list_file', 'รายการตำแหน่งไฟล์'], ['any', 'ค่าใดก็ได้']];
  const SIG_OLD = { text: 'str', list: 'list_num' };      // ชื่อประเภทรุ่นก่อน
  const sigType = (t) => (SIG_OLD[t] || (SIG_TYPES.some((x) => x[0] === t) ? t : 'any'));
  const SIG_MAX = 8;
  const sigTypeName = (t) => (SIG_TYPES.find((x) => x[0] === sigType(t)) || ['', 'ค่าใดก็ได้'])[1];
  const sigCoerce = (v, t) => (sigType(t) === 'any' ? (Array.isArray(v) ? v.slice() : val(v)) : toType(v, sigType(t)));
  window.SN_SIGTYPES = SIG_TYPES; window.SN_sigCoerce = sigCoerce; window.SN_sigType = sigType;
  // ป้ายช่องตามนิยามสัญญาณ เช่น “ความถี่ · ตัวเลข”
  const sigParamLabel = (n, d, env) => { const s = env && env.sigDef(n.params.name); const p = s && s.params[d.item]; return p ? `${p.name} · ${sigTypeName(p.type)}` : null; };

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

  /* =====================================================================
   *  ตัวจับเวลาแบบตั้งชื่อ — เดินตามลำดับวินาทีในรายการ วนซ้ำได้
   * ===================================================================== */
  const TIMER = { key: 'name', label: 'ชื่อตัวจับเวลา', kind: 'timersel', def: 'ตัวจับเวลา1' };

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

  const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const hzMidi = (f) => 69 + 12 * Math.log2(Math.max(1e-6, f) / 440);

  /* =====================================================================
   *  ประเภทข้อมูลของพอร์ต ◆ — ต่อได้เฉพาะประเภทเดียวกัน (ต่างประเภทใช้โหนด “แปลงประเภทข้อมูล”)
   *  any = ค่าใดก็ได้ (ช่องทั่วไป เช่น ค่าที่พิมพ์ลง Log) · list = รายการประเภทใดก็ได้
   * ===================================================================== */
  const TYPES = {
    num:       { name: 'ทศนิยม',              color: '#8fd14f' },
    int:       { name: 'จำนวนเต็ม',            color: '#2fd0c0' },
    bool:      { name: 'จริง/เท็จ',            color: '#ef5a6a' },
    str:       { name: 'สตริง',                color: '#f07ad8' },
    file:      { name: 'ตำแหน่งไฟล์',          color: '#f2b84b' },
    list_num:  { name: 'รายการทศนิยม',        color: '#8fd14f', list: 'num' },
    list_int:  { name: 'รายการจำนวนเต็ม',      color: '#2fd0c0', list: 'int' },
    list_str:  { name: 'รายการสตริง',          color: '#f07ad8', list: 'str' },
    list_file: { name: 'รายการตำแหน่งไฟล์',    color: '#f2b84b', list: 'file' },
    list:      { name: 'รายการ (ประเภทใดก็ได้)', color: '#c9c9d4', list: 'any' },
    any:       { name: 'ค่าใดก็ได้',            color: '#c9c9d4' },
  };
  const isList = (t) => !!(TYPES[t] && TYPES[t].list);
  // ต่อจากพอร์ตออกประเภท o เข้าช่องประเภท i ได้ไหม
  // ข้อยกเว้นเดียว: จำนวนเต็ม → ทศนิยม (ขยายได้โดยไม่เสียค่า) · ทศนิยม → จำนวนเต็ม ต้องแปลงเอง (ปัดเศษ)
  const WIDEN = { int: 'num', list_int: 'list_num' };
  const canFlow = (o, i) => !o || !i || o === i || i === 'any' || o === 'any' || WIDEN[o] === i || (i === 'list' && isList(o)) || (o === 'list' && isList(i));
  // ประเภทของช่องตามชนิดช่องกรอก (ถ้าไม่ได้ระบุ type เอง)
  const KIND_TYPE = { range: 'num', num: 'num', toggle: 'bool', text: 'str', area: 'str', file: 'file', anyval: 'any', listsel: 'list', wire: 'list', select: 'str', uisel: 'int' };
  const paramType = (d) => d.type || (d.anyval ? 'any' : KIND_TYPE[d.kind] || 'num');
  // แปลงค่าเป็นประเภทที่ต้องการ (ใช้ในโหนดแปลงประเภทข้อมูล และค่าที่พิมพ์เองในช่อง)
  function toType(v, t) {
    const T = TYPES[t];
    if (T && T.list) {
      const a = Array.isArray(v) ? v : v == null || v === '' ? [] : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : [v];
      return T.list === 'any' ? a.slice() : a.map((x) => toType(x, T.list));
    }
    if (t === 'str' || t === 'file') return Array.isArray(v) ? v.map((x) => toType(x, 'str')).join(', ') : typeof v === 'number' ? String(+v.toFixed(6)) : typeof v === 'boolean' ? (v ? 'จริง' : 'เท็จ') : String(v == null ? '' : v);
    if (Array.isArray(v)) v = v.length;
    if (t === 'bool') return v === true || (typeof v === 'number' ? v !== 0 : !!v && !/^(0|false|เท็จ|no)$/i.test(String(v).trim())) ? 1 : 0;
    if (t === 'num' || t === 'int') { const x = typeof v === 'number' ? v : typeof v === 'boolean' ? +v : parseFloat(v); const y = isFinite(x) ? x : 0; return t === 'int' ? Math.round(y) : y; }
    return v;
  }

  /* ติดป้ายให้โหนดที่นิยามไว้แล้ว: กลุ่มย่อยในคลังโหนด (sub) ประเภทจุดออก (vtypes) และประเภทช่อง (p: { key: { type } })
   * annotate({ loop: { sub: 'วนซ้ำ', vtypes: ['int'], p: { from: { type: 'int' } } } }) */
  function annotate(spec) {
    for (const [type, o] of Object.entries(spec)) {
      const d = DEFS[type]; if (!d) continue;
      const { p, ...rest } = o;
      Object.assign(d, rest);
      if (p) for (const [k, v] of Object.entries(p)) { const pd = d.params.find((x) => x.key === k); if (pd) Object.assign(pd, v); }
    }
  }
  // อ่านเสียงเป็นค่าตัวอย่าง (ช่องเดียว) จาก AnalyserNode — ใช้ร่วมกันในโหนดวิเคราะห์
  const monoBuf = (an, buf) => { an.getFloatTimeDomainData(buf); return buf; };
  const rmsOf = (buf) => { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); };

  /* ตรวจความถี่มูลฐานด้วยออโตคอร์รีเลชัน (แบบ McLeod อย่างง่าย) → { f, clarity } หรือ null ถ้าเบาเกิน/ไม่ชัด
   * ช่วงที่ตรวจได้ราว 50 – 2000 Hz */
  function detectPitch(buf, sr, minRms = 0.01) {
    const N = buf.length; if (rmsOf(buf) < minRms) return null;
    const maxLag = Math.min(N >> 1, Math.floor(sr / 50)), minLag = Math.max(2, Math.floor(sr / 2000));
    const nsdf = new Float32Array(maxLag + 1);
    for (let lag = minLag; lag <= maxLag; lag++) {
      let ac = 0, m = 0;
      for (let i = 0; i < N - lag; i++) { const a = buf[i], b = buf[i + lag]; ac += a * b; m += a * a + b * b; }
      nsdf[lag] = m ? (2 * ac) / m : 0;
    }
    // ยอดแรกที่สูงพอ (≥ 0.9 × ยอดสูงสุด) หลังจากค่าลงต่ำกว่า 0 ครั้งแรก
    let lag = minLag; while (lag < maxLag && nsdf[lag] > 0) lag++;
    let best = 0; for (let i = lag; i <= maxLag; i++) if (nsdf[i] > best) best = nsdf[i];
    if (best < 0.5) return null;
    let k = -1;
    for (let i = lag + 1; i < maxLag; i++) if (nsdf[i] >= 0.9 * best && nsdf[i] >= nsdf[i - 1] && nsdf[i] >= nsdf[i + 1]) { k = i; break; }
    if (k < 0) return null;
    const a = nsdf[k - 1], b = nsdf[k], c = nsdf[k + 1], d = a - 2 * b + c, off = d ? (0.5 * (a - c)) / d : 0;
    return { f: sr / (k + off), clarity: b };
  }
  // ชื่อโน้ต → เลข MIDI: “A4”, “C#5”, “Bb3”, “ลา4” · ตัวเลขล้วนถือเป็นความถี่ Hz
  const TH_NOTE = { 'โด': 'C', 'เร': 'D', 'มี': 'E', 'ฟา': 'F', 'ซอล': 'G', 'ลา': 'A', 'ที': 'B' };
  function parseNote(s) {
    s = String(s == null ? '' : s).trim(); if (!s) return null;
    if (isFinite(s)) return hzMidi(+s);
    for (const [th, en] of Object.entries(TH_NOTE)) if (s.startsWith(th)) { s = en + s.slice(th.length); break; }
    const m = /^([A-Ga-g])\s*([#♯b♭]?)\s*(-?\d+)?$/.exec(s); if (!m) return null;
    const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()];
    const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0;
    return (m[3] == null ? 4 : +m[3]) * 12 + 12 + base + acc;
  }
  const noteName = (midi) => { const r = Math.round(midi); return NOTE[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1); };

  /* MIDI จากคีย์บอร์ดดนตรีจริง (Web MIDI) — เปิดครั้งเดียวต่อไฟล์ แล้วส่งเป็นอีเวนต์ 'midi' ให้ทุกโหนดที่ฟังอยู่ */
  const midiHub = { env: null, state: 'off', users: 0 };
  function midiStart(env) {
    midiHub.env = env; midiHub.users++;
    if (midiHub.state !== 'off') return midiHub.state;
    if (!navigator.requestMIDIAccess) { midiHub.state = 'none'; return 'none'; }
    midiHub.state = 'asking';
    navigator.requestMIDIAccess().then((acc) => {
      midiHub.state = 'on';
      const hook = () => acc.inputs.forEach((inp) => { inp.onmidimessage = (e) => {
        const [st, a, b] = e.data, cmd = st & 0xf0;
        if (cmd !== 0x90 && cmd !== 0x80) return;
        const on = cmd === 0x90 && b > 0;
        if (midiHub.env && midiHub.users > 0) midiHub.env.emit('midi', { note: a, vel: b, on, ch: (st & 15) + 1 });
      }; });
      hook(); acc.onstatechange = hook;
    }).catch(() => { midiHub.state = 'denied'; });
    return midiHub.state;
  }
  const midiStop = () => { midiHub.users = Math.max(0, midiHub.users - 1); };

  window.SN_KIT = {
    DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView,
    AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams,
    SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER,
    NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop,
  };
  window.SN_CATS = CATS;
  window.SN_FAMS = FAMS;
  window.SN_TOPICS = TOPICS;
  window.SN_DEFS = DEFS;
  window.SN_TYPES = TYPES;
  window.SN_canFlow = canFlow;
  window.SN_paramType = paramType;
  window.SN_toType = toType;
  window.SN_fmtV = fmtV;
  window.SN_nice = nice;
})();
