/* SoundNode — บอร์ดที่คุมด้วยโหนด (ไม่ต้องเขียนโค้ดเอง)
 * ลงโปรแกรมกลาง (js/boardfw.js) ในบอร์ดครั้งเดียว แล้วกราฟสั่งขาของบอร์ดสดผ่านสาย USB หรือส่งกราฟไปเก็บให้บอร์ดรันเอง · แก้กราฟแล้วไม่ต้องลงใหม่
 *   ข้อความทีละบรรทัด: เว็บ → บอร์ด  ?  ·  x  ·  k  ·  m:D9=p  ·  f:D9  ·  w:D9=60
 *                        q:D7=D8,1,30 (ยิงขา D8 แล้ววัดพัลส์ที่ D7 รอไม่เกิน 30 ms)  ·  N  ·  n:3=12.5  ·  n:3=x
 *                        Gw:ขนาด,ค่าตรวจ  ·  Gd:ตำแหน่ง=เลขฐานสิบหก  ·  Ge จบ  ·  Gr รัน  ·  Gs หยุด  ·  Gx ลบ  ·  G? ถาม (กราฟที่บอร์ดรันเอง)
 *                     บอร์ด → เว็บ  hello:soundnode,3,uno  ·  D2:1  ·  A0:51.2  ·  e:D4=p  ·  idle:1  ·  p:D7=1234 (µs)  ·  n:3=12.5  ·  g:ขนาด,ค่าตรวจ,รันอยู่,ปัญหา  ·  gk:รับถึงไบต์ที่  ·  ge:ปัญหา
 *   โหมดขา: u = ปุ่มต่อ GND (กด = 1) · i = ดิจิทัลเข้า · a = แอนะล็อกเข้า 0–100
 *           o = เปิด/ปิด · p = ความแรง 0–100 · s = เซอร์โว 0–180 องศา · t = เสียง Hz
 *           r = รับพัลส์ · g = ยิงพัลส์ก่อนวัด
 * ไฟล์นี้โหลดทั้งหน้าหลัก (session, sim) และในกรอบกราฟ (ตรวจขา)
 */
(() => {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const BAUD = 115200, VER = 3;
  const SLOTS = 16;                                      // ช่องจำค่าแม้ปิดไฟ (ทศนิยมช่องละ 4 ไบต์)
  const ROOM = { uno: 952, esp32: 4096, other: 952 };   // ไบต์ที่เก็บกราฟได้ (Uno: EEPROM 1024 หักช่องจำค่าและหัวกราฟ)
  const VMVER = 1;                                       // รุ่นของชุดคำสั่งกราฟ (js/boardvm.js)
  const ERRS = { 1: 'กราฟวนไม่จบในรอบเดียว จึงหยุดงานนั้นไว้', 2: 'เส้นขาวหรือสูตรซ้อนกันลึกเกินไป', 3: 'งานที่รออยู่มากเกินไป บางงานจึงถูกข้าม', 4: 'ตั้งขาของบอร์ดไม่ได้', 5: 'ชุดคำสั่งในบอร์ดเสีย ให้ส่งใหม่' };
  const MODES = {
    u: { name: 'ปุ่ม / สวิตช์', in: true }, i: { name: 'ดิจิทัลเข้า', in: true }, a: { name: 'แอนะล็อกเข้า', in: true },
    o: { name: 'เปิด / ปิด' }, p: { name: 'ความแรง' }, s: { name: 'เซอร์โว' }, t: { name: 'เสียง' },
    r: { name: 'วัดพัลส์', in: true }, g: { name: 'ยิงพัลส์' },
  };
  const TYPES = { uno: 'Arduino Uno / Nano', esp32: 'ESP32', other: 'บอร์ดอื่น' };

  // “9”, “d9”, “GPIO9” → D9 · “a0” → A0 · อ่านไม่ออก = null
  function pinName(s) {
    const m = /^\s*(a|d|gpio|io)?\s*(\d{1,2})\s*$/i.exec(String(s ?? '')); if (!m) return null;
    return (m[1] && m[1].toLowerCase() === 'a' ? 'A' : 'D') + +m[2];
  }
  // ขาทั้งหมดที่ใช้โหมดนี้ได้ (บอร์ดที่ไม่รู้จัก = ให้บอร์ดตรวจเอง)
  const seq = (c, a, b) => Array.from({ length: b - a + 1 }, (_, i) => c + (a + i));
  const ESP_ALL = [2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33].map((n) => 'D' + n);
  function pinsFor(type, mode) {
    if (type === 'esp32') {
      if (mode === 'a') return [32, 33, 34, 35, 36, 39, 4, 13, 14, 25, 26, 27].map((n) => 'D' + n);
      return mode === 'i' || mode === 'r' ? [...ESP_ALL, 'D34', 'D35', 'D36', 'D39'] : ESP_ALL;
    }
    if (mode === 'a') return seq('A', 0, 5);
    if (mode === 'p') return [3, 5, 6, 9, 10, 11].map((n) => 'D' + n);
    return [...seq('D', 2, 13), ...seq('A', 0, 5)];
  }
  // เหตุผลที่ขานี้ใช้แบบนี้ไม่ได้ (null = ใช้ได้) · all = { ขา: โหมด } ทุกขาที่กราฟใช้
  function pinError(type, pin, mode, all = {}) {
    if (!pin) return 'ชื่อขาไม่ถูกต้อง — ใช้แบบ D9 หรือ A0';
    const n = +pin.slice(1), A = pin[0] === 'A', has = (m) => Object.values(all).includes(m);
    if (type === 'uno') {
      if (!A && n < 2) return `ขา ${pin} ใช้คุยกับคอมอยู่ ใช้ไม่ได้`;
      if (A ? n > 7 : n > 13) return `บอร์ดนี้ไม่มีขา ${pin}`;
      if (A && n > 5 && mode !== 'a') return `ขา ${pin} อ่านแอนะล็อกได้อย่างเดียว`;
      if (mode === 'a' && !A) return `ขา ${pin} อ่านแอนะล็อกไม่ได้ — ใช้ A0–A5`;
      if (mode === 'p') {
        if (A || ![3, 5, 6, 9, 10, 11].includes(n)) return `ขา ${pin} ปรับความแรงไม่ได้ — ใช้ D3 D5 D6 D9 D10 D11`;
        if ((n === 9 || n === 10) && has('s')) return `ขา ${pin} ปรับความแรงไม่ได้ขณะใช้เซอร์โว — ใช้ D3 D5 D6 D11`;
        if ((n === 3 || n === 11) && has('t')) return `ขา ${pin} ปรับความแรงไม่ได้ขณะใช้เสียง — ใช้ D5 D6 D9 D10`;
      }
      if (mode === 't' && Object.keys(all).filter((k) => all[k] === 't').length > 1) return 'บอร์ดนี้ส่งเสียงได้ทีละขาเดียว';
    }
    if (type === 'esp32') {
      if (A) return n > 7 ? `บอร์ดนี้ไม่มีขา ${pin}` : mode === 'a' ? null : `ขา ${pin} ใช้แบบแอนะล็อกเข้าเท่านั้น — ใช้ชื่อ D ตามเลข GPIO`;
      if (n === 1 || n === 3) return `ขา ${pin} ใช้คุยกับคอมอยู่ ใช้ไม่ได้`;
      if (n >= 6 && n <= 11) return `ขา ${pin} ต่อกับหน่วยความจำในบอร์ด ห้ามใช้`;
      if (n > 39 || n === 20 || n === 24 || (n >= 28 && n <= 31)) return `บอร์ดนี้ไม่มีขา ${pin}`;
      if (n >= 34 && !MODES[mode].in) return `ขา ${pin} เป็นขาเข้าอย่างเดียว`;
      if (n >= 34 && mode === 'u') return `ขา ${pin} ไม่มีตัวต้านทานในบอร์ด — เลือกแบบ “ดิจิทัล” แล้วต่อตัวต้านทานเอง`;
      if (mode === 'a' && ![0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 37, 38, 39].includes(n)) return `ขา ${pin} อ่านแอนะล็อกไม่ได้ — ใช้ D32–D39`;
      if ('pst'.includes(mode) && Object.values(all).filter((m) => 'pst'.includes(m)).length > 8) return 'ใช้ความแรง เซอร์โว และเสียงรวมกันได้ไม่เกิน 8 ขา';
    }
    return null;
  }
  const outVal = (mode, v) => { v = +v || 0; return mode === 'o' ? (v ? 1 : 0) : mode === 'p' ? +clamp(v, 0, 100).toFixed(1) : mode === 's' ? +clamp(v, 0, 180).toFixed(1) : v < 31 ? 0 : Math.round(Math.min(v, 20000)); };

  /* ---------- การคุยกับบอร์ดหนึ่งตัว (บอร์ดจริงและบอร์ดจำลองใช้ตัวเดียวกัน) ----------
   * io: write(บรรทัด) · onPin(ขา, ค่า) · onState() */
  function session(io) {
    let open = false, info = null, askN = 0, modes = {}, at = 0, graph = null, ack = null, text = [], boot = false;
    const can = () => !!info && info.ver >= 3;             // บอร์ดรันกราฟเองได้
    const vals = new Map(), outs = new Map(), dirty = new Set(), fresh = new Set(), errs = new Map(), mem = new Map(), waits = new Map();
    const pulseEnd = (p, us) => { const w = waits.get(p); if (!w) return; waits.delete(p); clearTimeout(w.t); w.cbs.forEach((f) => f(us)); };
    const active = () => Object.keys(modes).length > 0;
    const isIn = (p) => !!modes[p] && !!MODES[modes[p]].in;
    const flush = () => { if (!info || !dirty.size) return; at = performance.now(); const L = [...dirty]; dirty.clear(); L.forEach((p) => { if (outs.has(p)) io.write(`w:${p}=${outs.get(p)}`); }); };
    function setup() {                                   // บอร์ดเพิ่งเปิด/รีเซ็ต → ตั้งขาใหม่ทั้งหมด
      errs.clear(); if (active() || !can()) io.write('x');   // ไม่ได้คุมสด → ปล่อยให้บอร์ดรันกราฟของตัวเองต่อ
      for (const p in modes) io.write(`m:${p}=${modes[p]}`);
      [...outs.keys()].forEach((p) => dirty.add(p)); flush();
    }
    return {
      opened() { open = true; info = null; graph = null; askN = 0; io.write('?'); },
      closed() { open = false; info = null; graph = null; if (ack) ack(null); errs.clear(); mem.clear(); [...waits.keys()].forEach((p) => pulseEnd(p, 0)); },
      line(s) {
        s = String(s).trim(); let m;
        if ((m = /^hello:soundnode,(\d+),(\w+)/.exec(s))) { info = { ver: +m[1], type: TYPES[m[2]] ? m[2] : 'other' }; setup(); if (info.ver >= 2) { mem.clear(); io.write('N'); } graph = null; text = []; boot = can() && !active(); if (can()) io.write('G?'); io.onState(); return; }
        if (!info) return;
        if ((m = /^g:(\d+),(\d+),([01]),(\d+)$/.exec(s))) { graph = { len: +m[1], crc: +m[2], run: m[3] === '1', err: +m[4] }; boot = false; if (ack) ack(graph); return; }
        if ((m = /^gk:(\w+)$/.exec(s))) { if (ack) ack(m[1]); return; }
        if ((m = /^ge:(\d+)$/.exec(s))) { if (graph) graph.err = +m[1]; return; }
        if (boot || (graph && graph.run)) { if (s) { text.push(s.slice(0, 160)); if (text.length > 30) text.shift(); } return; }   // ข้อความที่กราฟในบอร์ดพิมพ์
        if (/^idle:/.test(s)) { if (active()) setup(); return; }
        if ((m = /^e:([AD]\d+)=(\w)$/.exec(s))) { if (modes[m[1]] === m[2]) errs.set(m[1], `บอร์ดนี้ใช้ขา ${m[1]} แบบ “${(MODES[m[2]] || {}).name}” ไม่ได้`); return; }
        if ((m = /^p:([AD]\d+)=(\d+)$/.exec(s))) { if (modes[m[1]] === 'r') vals.set(m[1], +m[2]); pulseEnd(m[1], +m[2]); return; }
        if ((m = /^n:(\d+)=(-?[\d.]+)$/.exec(s))) { if (+m[1] < SLOTS) mem.set(+m[1], +m[2]); return; }
        if (!(m = /^([AD]\d+):(-?[\d.]+)$/.exec(s)) || !isIn(m[1])) return;
        const p = m[1], v = +m[2], old = vals.get(p), first = fresh.delete(p);
        vals.set(p, v);
        if (!first && old === v) return;
        if (first && !v && modes[p] !== 'a') return;      // ปุ่มที่ไม่ได้กดตอนเริ่ม ≠ เหตุการณ์
        io.onPin(p, v);
      },
      // ขาที่กราฟใช้ตอนนี้ { ขา: โหมด } — ส่งเฉพาะที่เปลี่ยน
      use(next) {
        if (graph && graph.run) { io.write('Gs'); graph.run = false; }   // คุมสดแทน → พักกราฟในบอร์ด
        for (const p in modes) if (next[p] !== modes[p]) { outs.delete(p); dirty.delete(p); errs.delete(p); vals.delete(p); if (info && !next[p]) io.write('f:' + p); }
        const old = modes; modes = { ...next };
        for (const p in modes) if (old[p] !== modes[p]) { if (isIn(p)) fresh.add(p); if (info) io.write(`m:${p}=${modes[p]}`); }
      },
      out(p, v) {
        if (!modes[p] || isIn(p)) return; v = outVal(modes[p], v); if (outs.get(p) === v) return;
        outs.set(p, v); dirty.add(p); if (performance.now() - at > 30) flush();
      },
      off() { outs.clear(); dirty.clear(); if (info && active()) io.write('x'); },      // กำลังจะตัดการเชื่อมต่อ: ปิดขาออก แต่จำโหมดไว้ตั้งให้ใหม่ตอนต่อกลับ
      stop() { const was = active(); modes = {}; outs.clear(); dirty.clear(); fresh.clear(); errs.clear(); waits.forEach((w) => clearTimeout(w.t)); waits.clear(); if (info && was) io.write('x'); },
      // วัดความยาวพัลส์ที่ขา p (µs, 0 = หมดเวลา) · o = { trig: ขายิงก่อนวัด, lvl: 1/0, to: ms } · คืน false = วัดไม่ได้ตอนนี้
      pulse(p, o, cb) {
        if (!info || modes[p] !== 'r') return false;
        const w = waits.get(p); if (w) { w.cbs.push(cb); return true; }
        const to = clamp(Math.round(+o.to) || 30, 1, 200);
        waits.set(p, { cbs: [cb], t: setTimeout(() => pulseEnd(p, 0), to + 600) });
        io.write(`q:${p}=${o.trig && modes[o.trig] === 'g' ? o.trig : '-'},${o.lvl ? 1 : 0},${to}`); return true;
      },
      // ช่องจำค่าแม้ปิดไฟ · v = null → ลืมค่า
      remember(i, v) {
        if (!info || !(i >= 0 && i < SLOTS)) return false;
        if (v == null) { if (mem.delete(i)) io.write(`n:${i}=x`); return true; }
        v = +Math.fround(clamp(+v || 0, -1e9, 1e9)).toFixed(4); if (mem.get(i) === v) return true;
        mem.set(i, v); io.write(`n:${i}=${v}`); return true;
      },
      mem: () => mem,
      /* ---------- กราฟที่เก็บในบอร์ด ---------- */
      graph: () => graph, can, text: () => text,
      // ส่งกราฟลงบอร์ด ตรวจ แล้วให้บอร์ดเริ่มรัน → null = สำเร็จ · ข้อความ = เหตุผลที่ไม่สำเร็จ
      async upload(bytes, crc, prog) {
        if (!can()) return 'โปรแกรมในบอร์ดเป็นรุ่นเก่า ต้องลงโปรแกรมในบอร์ดใหม่ก่อน';
        if (ack) return 'กำลังส่งอยู่'; if (active()) return 'หยุดกราฟก่อนส่งลงบอร์ด';
        const ask = (s, ok, tries = 4) => new Promise((done) => {
          let t = 0, over = false; const end = (v) => { if (over) return; over = true; clearTimeout(t); ack = null; done(v); };
          const go = () => { if (over) return; if (!tries--) return end(null); t = setTimeout(go, 2000); io.write(s); };   // บอร์ดจำลองตอบทันที → ตั้งเวลาก่อนส่ง
          ack = (v) => { if (v === null || ok(v)) end(v); }; go();
        });
        const num = (v) => typeof v === 'string', info2 = (v) => typeof v === 'object', hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
        graph = null; const a = await ask(`Gw:${bytes.length},${crc}`, num);
        if (a === 'x') return 'กราฟใหญ่เกินหน่วยความจำของบอร์ด';
        for (let at = a === null ? -1 : +a, same = 0; at !== bytes.length;) {
          if (!(at >= 0)) return 'บอร์ดไม่ตอบ ลองเสียบสายใหม่แล้วส่งอีกครั้ง';
          if (prog) prog(at / bytes.length);
          const r = await ask(`Gd:${at}=${hex(bytes.subarray(at, at + 16))}`, num), n = r === null ? -1 : +r; same = n === at ? same + 1 : 0; at = same > 5 ? -1 : n;
        }
        const g = await ask('Ge', info2); if (!g) return 'บอร์ดไม่ตอบ ลองเสียบสายใหม่แล้วส่งอีกครั้ง'; if (g.len !== bytes.length || g.crc !== crc) return 'ข้อมูลในบอร์ดไม่ตรงกับที่ส่ง ลองส่งอีกครั้ง';
        text = []; boot = true; const r = await ask('Gr', info2); boot = false; if (r && r.err) return ERRS[r.err] || 'บอร์ดรันกราฟไม่ได้'; return r && r.run ? null : 'ส่งแล้ว แต่บอร์ดยังไม่เริ่มรัน';
      },
      graphDo(k) { if (can() && !ack && !active()) { if (k === 'r') { text = []; boot = true; } io.write('G' + k); } },     // r = รัน · s = หยุด · x = ลบ
      flush,
      beat() { if (!open) return false; if (!info) { if (askN++ < 600) io.write('?'); return askN > 6; } if (active()) io.write('k'); return false; },   // true = ถามหลายครั้งแล้วบอร์ดไม่ตอบ
      get info() { return info; }, err: (p) => errs.get(p) || null, val: (p) => (vals.has(p) ? vals.get(p) : null), outv: (p) => (outs.has(p) ? outs.get(p) : null), modes: () => ({ ...modes }),
    };
  }

  /* ---------- บอร์ดจำลอง: ตอบข้อความเหมือนโปรแกรมในบอร์ดจริง ---------- */
  function sim(type, reply, store) {                     // store = { get(), set(o) } เก็บช่องจำค่า (ค่าอยู่ต่อแม้ปิดหน้า)
    const ee = { ...((store && store.get()) || {}) };
    const pos = new Map(), modes = new Map(), out = new Map();   // pos = ตำแหน่งปุ่ม/ตัวหมุนที่ผู้ใช้ตั้ง (อยู่ต่อแม้หยุด)
    let vm = null, vp = [], tick = 0, gw = null, gerr = 0;             // กราฟที่เก็บในบอร์ดจำลอง (ee.G) รันด้วย js/boardvm.js
    const unhex = (h) => Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16)), img = () => (ee.G ? unhex(ee.G) : null), keep = () => { if (store) store.set(ee); };
    const inVal = (p, m) => (m === 'a' ? +(+pos.get(p) || 0).toFixed(1) : pos.get(p) ? 1 : 0), used = (us, to) => (us > 0 && us <= to * 1000 ? us : 0), echo = (p, to) => used(Math.round((+pos.get(p) || 0) * 58), to);
    const vmStop = () => { if (vm) { clearInterval(tick); vm = null; modes.clear(); out.clear(); } };
    function vmStart() {
      vmStop(); modes.clear(); out.clear(); gerr = 0; const g = img(), X = window.SN_BOARDVM; if (!g || !X) return; { const L = X.pinsOf(g), all = Object.fromEntries(L.map((x) => [x.p, x.mode])); if (L.some((x) => pinError(type, x.p, x.mode, all))) { gerr = 4; return; } }
      vm = X.VM(g, {
        now: () => performance.now(), read: (i) => (vp[i].mode === 'r' ? 0 : inVal(vp[i].p, vp[i].mode)), write: (i, v) => out.set(vp[i].p, outVal(vp[i].mode, isNaN(v) ? 0 : v)),
        print: (s) => reply(s), signal() {}, eeGet: (i) => (ee[i] === undefined ? null : ee[i]), eePut(i, v) { if (!isNaN(v) && ee[i] !== v) { ee[i] = v; keep(); reply(`n:${i}=${+v.toFixed(4)}`); } },
        pulse: (i, t, l, ms) => echo(vp[i].p, ms), error(c) { gerr = c; reply('ge:' + c); },
      });
      vp = vm.pins; vp.forEach((x, i) => { modes.set(x.p, x.mode); if (!MODES[x.mode].in) out.set(x.p, 0); else if (x.mode !== 'r') { const v = inVal(x.p, x.mode); if (v || x.mode === 'a') vm.pin(i, v); } });
      vm.start(); tick = setInterval(() => vm && vm.frame(), 10);
    }
    function graphCmd(s) {
      const X = window.SN_BOARDVM, k = s[1]; let m;
      if ((m = /^Gw:(\d+),(\d+)$/.exec(s))) { vmStop(); if (+m[1] > ROOM[type]) return reply('gk:x'); delete ee.G; keep(); gw = { len: +m[1], crc: +m[2], hex: '' }; return reply('gk:0'); }
      if ((m = /^Gd:(\d+)=([0-9a-f]+)$/.exec(s)) && gw) { if (+m[1] === gw.hex.length / 2) gw.hex += m[2]; return reply('gk:' + gw.hex.length / 2); }
      if (k === 'e' && gw && X && gw.hex.length === gw.len * 2 && X.crc16(unhex(gw.hex)) === gw.crc) { ee.G = gw.hex; gw = null; keep(); }
      if (k === 'r') vmStart(); if (k === 's') vmStop(); if (k === 'x') { vmStop(); delete ee.G; keep(); }
      const g = img(); reply(`g:${g ? g.length : 0},${g && X ? X.crc16(g) : 0},${vm ? 1 : 0},${gerr}`);
    }
    const say = (p) => reply(`${p}:${modes.get(p) === 'a' ? (+pos.get(p) || 0).toFixed(1) : pos.get(p) ? 1 : 0}`);
    return {
      type, halt: vmStop,
      write(s) {
        let m;
        if (s === '?') reply(`hello:soundnode,${VER},${type}`);
        else if (s[0] === 'G') graphCmd(s);
        else if (s === 'x') { vmStop(); modes.clear(); out.clear(); }
        else if ((m = /^m:(\w+)=(\w)$/.exec(s))) {
          vmStop(); if (pinError(type, m[1], m[2], Object.fromEntries(modes))) { reply(`e:${m[1]}=${m[2]}`); return; }
          modes.set(m[1], m[2]); if (m[2] === 'r') return; if (MODES[m[2]].in) say(m[1]); else out.set(m[1], 0);
        } else if (vm && /^[fwq]:/.test(s)) return;
        else if ((m = /^f:(\w+)$/.exec(s))) { modes.delete(m[1]); out.delete(m[1]); }
        else if ((m = /^w:(\w+)=([\d.]+)$/.exec(s)) && out.has(m[1])) out.set(m[1], +m[2]);
        else if (s === 'N') { for (const i in ee) if (i !== 'G') reply(`n:${i}=${ee[i]}`); }
        else if ((m = /^n:(\d+)=(x|-?[\d.]+)$/.exec(s))) { if (m[2] === 'x') delete ee[m[1]]; else ee[m[1]] = +m[2]; keep(); }
        else if ((m = /^q:(\w+)=([\w-]+),([01]),(\d+)$/.exec(s)) && modes.get(m[1]) === 'r') {   // ตำแหน่ง = ระยะ (cm) · เสียงไปกลับ 58 µs ต่อ cm
          const us = echo(m[1], +m[4]); setTimeout(() => reply(`p:${m[1]}=${us}`), us ? us / 1000 : +m[4]);
        }
      },
      set(p, v) {
        const was = pos.get(p); pos.set(p, v); if (vm) { const i = vp.findIndex((x) => x.p === p); if (i >= 0 && was !== v && vp[i].mode !== 'r' && MODES[vp[i].mode].in) vm.pin(i, inVal(p, vp[i].mode)); return; }
        if (modes.has(p) && modes.get(p) !== 'r' && MODES[modes.get(p)].in) say(p); },
      pos: (p) => +pos.get(p) || 0, out: (p) => (out.has(p) ? out.get(p) : 0),
    };
  }

  window.SN_BOARD = { BAUD, VER, VMVER, SLOTS, ROOM, MODES, TYPES, ERRS, pinName, pinsFor, pinError, outVal, session, sim };
})();
