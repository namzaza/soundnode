/* SoundNode — ระบบอุปกรณ์กลาง (ทำงานที่หน้าหลัก: แอปหลัก และแอปที่ส่งออก)
 * อุปกรณ์ทุกชนิดส่งข้อมูลรูปเดียวกัน: (อุปกรณ์, ชื่อสัญญาณ, ค่า) → โหนดใน js/nodes/device.js
 *   pointer = เมาส์/นิ้ว · tilt = การเอียงเครื่อง (มีให้เสมอ ลบไม่ได้ เปิดเซนเซอร์เฉพาะเมื่อมีโหนดใช้)
 *   board = บอร์ดที่ลงโปรแกรมกลางของ SoundNode แล้ว คุมขาด้วยไฟล์ “ควบคุมบอร์ด” (js/board.js)
 *   usb = บอร์ดผ่านสาย USB (Web Serial) · mqtt = อุปกรณ์ออนไลน์ (MQTT 3.1.1 ผ่าน WebSocket)
 * นิยามอุปกรณ์เก็บในโปรเจกต์ · รหัสผ่านและ “เคยกดเชื่อมต่อ” เก็บในเครื่องนี้เท่านั้น (ผูกกับที่อยู่ตัวกลาง)
 */
(() => {
  'use strict';
  const LOCAL = 'soundnode.devlocal';
  const BROKERS = [['wss://broker.hivemq.com:8884/mqtt', 'HiveMQ (สาธารณะ)'], ['wss://broker.emqx.io:8084/mqtt', 'EMQX (สาธารณะ)']];
  const BAUDS = [9600, 19200, 38400, 57600, 115200, 230400];
  const KINDS = { pointer: 'เมาส์ / นิ้ว', tilt: 'การเอียงเครื่อง', board: 'บอร์ดที่คุมด้วยโหนด', usb: 'บอร์ดผ่านสาย USB', mqtt: 'อุปกรณ์ออนไลน์ (MQTT)' };
  const BD = window.SN_BOARD;
  const SIGS = { pointer: ['X', 'Y', 'กด'], tilt: ['ซ้ายขวา', 'หน้าหลัง', 'ทิศ', 'แรงเขย่า', 'เขย่า'] };
  const BUILTIN = [{ id: 'mouse', name: 'เมาส์ / นิ้ว', kind: 'pointer' }, { id: 'tilt', name: 'การเอียงเครื่อง', kind: 'tilt' }];
  const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const cleanTopic = (t) => String(t || '').replace(/[#+\u0000]/g, '').replace(/\/{2,}/g, '/').replace(/^\/|\/$/g, '').trim().slice(0, 120);

  function norm(d) {
    if (!d || !d.id || !['usb', 'mqtt', 'board'].includes(d.kind)) return null;
    const o = { id: String(d.id).slice(0, 40), name: String(d.name || KINDS[d.kind]).trim().slice(0, 40) || KINDS[d.kind], kind: d.kind };
    if (d.kind === 'board') o.baud = BD.BAUD;
    else if (d.kind === 'usb') o.baud = BAUDS.includes(+d.baud) ? +d.baud : 9600;
    else { o.url = String(d.url || BROKERS[0][0]).trim().replace(/\/\/[^/@]*@/, '//').slice(0, 200); o.topic = cleanTopic(d.topic) || 'soundnode/' + rid(8); if (d.auth) o.auth = true; }
    return o;
  }
  // ข้อความที่อุปกรณ์ส่งมา → ค่า: ตัวเลข หรือข้อความ
  const toVal = (s) => { s = String(s).trim().slice(0, 500); return s !== '' && isFinite(s) ? +s : s; };
  const jsonObj = (s) => { if (s[0] !== '{') return null; try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } };
  const flat = (o, base) => Object.entries(o).slice(0, 40).map(([k, v]) => [(base ? base + '/' : '') + k, typeof v === 'number' ? v : typeof v === 'boolean' ? +v : toVal(v && typeof v === 'object' ? JSON.stringify(v) : v == null ? '' : v)]);
  /* หนึ่งบรรทัดจากบอร์ด → [[สัญญาณ, ค่า]]: “28.5” = ค่าอย่างเดียว · “ปุ่ม” = สัญญาณเปล่า · “อุณหภูมิ:28.5” = ทั้งคู่ · {"a":1} = หลายค่า */
  function parseLine(line) {
    const s = String(line).trim(); if (!s) return [];
    const j = jsonObj(s); if (j) return flat(j);
    if (isFinite(s)) return [['', +s]];
    const m = /^([^:=]{1,60})[:=](.*)$/.exec(s);
    return m ? [[m[1].trim(), toVal(m[2])]] : [[s.slice(0, 60), '']];
  }

  /* ---------- MQTT 3.1.1 ขนาดเล็ก (QoS 0) ---------- */
  function mqtt(o) {
    const enc = new TextEncoder(), dec = new TextDecoder();
    const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    const pkt = (h, body) => { const L = []; let n = body.length; do { let b = n % 128; n = Math.floor(n / 128); if (n) b |= 128; L.push(b); } while (n); return new Uint8Array([h, ...L, ...body]); };
    let ws, buf = new Uint8Array(0), ping = 0, seen = Date.now(), ready = false, done = false;
    const end = (why, fatal) => { if (done) return; done = true; clearInterval(ping); clearTimeout(wait); ready = false; try { ws && ws.close(); } catch (e) {} o.onEnd(why, fatal); };
    const wait = setTimeout(() => end('ตัวกลางไม่ตอบ'), 12000);
    try { ws = new WebSocket(o.url, 'mqtt'); } catch (e) { setTimeout(() => end('ที่อยู่ตัวกลางไม่ถูกต้อง', true), 0); return { send: () => false, close: () => { done = true; clearTimeout(wait); } }; }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      const f = 2 | (o.user ? 128 : 0) | (o.user && o.pass ? 64 : 0);
      ws.send(pkt(0x10, [...str('MQTT'), 4, f, 0, 40, ...str('sn-' + rid(12)), ...(o.user ? str(o.user) : []), ...(o.user && o.pass ? str(o.pass) : [])]));
    };
    ws.onmessage = (e) => {
      if (done || typeof e.data === 'string') return;
      seen = Date.now();
      const a = new Uint8Array(buf.length + e.data.byteLength); a.set(buf); a.set(new Uint8Array(e.data), buf.length); buf = a;
      while (buf.length > 1) {
        let n = 0, m = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; n += (b & 127) * m; m *= 128; } while (b & 128 && i < 5);
        if (buf.length < i + n) { if (n > 262144) end('ข้อความใหญ่เกินไป'); return; }
        const h = buf[0], p = buf.slice(i, i + n); buf = buf.slice(i + n);
        const t = h >> 4;
        if (t === 2) {
          if (p[1]) { end(p[1] === 4 || p[1] === 5 ? 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' : 'ตัวกลางไม่รับการเชื่อมต่อ (รหัส ' + p[1] + ')', true); return; }
          ws.send(pkt(0x82, [0, 1, ...str(o.topic), 0, ...str(o.topic + '/#'), 0]));
        } else if (t === 9) {
          if (p[2] === 128 && p[3] === 128) { end('ไม่มีสิทธิ์ใช้หัวข้อนี้', true); return; }
          clearTimeout(wait); ready = true; o.onReady();
        } else if (t === 3) {
          const L = (p[0] << 8) | p[1], q = (h >> 1) & 3;
          o.onMsg(dec.decode(p.slice(2, 2 + L)), dec.decode(p.slice(2 + L + (q ? 2 : 0))));
          if (done) return;
        }
      }
    };
    ws.onclose = () => end('การเชื่อมต่อหลุด'); ws.onerror = () => {};
    ping = setInterval(() => { if (Date.now() - seen > 60000) end('การเชื่อมต่อเงียบไป'); else if (ready) ws.send(new Uint8Array([0xc0, 0])); }, 20000);
    return {
      send(topic, text) { if (!ready || ws.readyState !== 1 || ws.bufferedAmount > 262144) return false; ws.send(pkt(0x30, [...str(topic), ...enc.encode(text)])); return true; },
      close() { done = true; clearInterval(ping); clearTimeout(wait); try { if (ws.readyState === 1) ws.send(new Uint8Array([0xe0, 0])); ws.close(); } catch (e) {} },
    };
  }

  /* opt: onSignal({ id, name, kind, sig, val }) · onPin(รหัสไฟล์, ขา, ค่า) · onChange() (นิยามเปลี่ยน → บันทึก) · onStatus() · player */
  function create(opt) {
    let defs = [];
    const R = new Map();                               // id → สถานะขณะทำงาน (ไม่บันทึก)
    const rt = (id) => { let r = R.get(id); if (!r) R.set(id, r = { st: 'off', msg: '', vals: new Map(), last: null, cnt: 0, sent: 0, want: false, gen: 0, tries: 0, need: 0, echo: new Map() }); return r; };
    const all = () => [...BUILTIN, ...defs];
    const byId = (id) => all().find((d) => d.id === id);
    const find = (ref) => (ref == null || ref === '' ? null : byId(String(ref)) || all().find((d) => d.name === String(ref)) || null);   // รหัส หรือชื่ออุปกรณ์ (จากเส้นสตริง)
    const status = (id, st, msg) => { const r = rt(id); if (r.st === st && r.msg === (msg || '')) return; r.st = st; r.msg = msg || ''; if (opt.onStatus) opt.onStatus(); };

    /* ---------- ข้อมูลเฉพาะเครื่องนี้ ---------- */
    let local = {}; try { local = JSON.parse(localStorage.getItem(LOCAL) || '{}') || {}; } catch (e) {}
    const lkey = (d) => d.id + '|' + (d.kind === 'mqtt' ? d.url : 'usb');   // ที่อยู่ตัวกลางเปลี่ยน = ไม่ใช้รหัสเดิม (กันไฟล์ของคนอื่นหลอกเอารหัส)
    const loc = (d) => local[lkey(d)] || {};
    const saveLoc = () => { if (!opt.player) try { localStorage.setItem(LOCAL, JSON.stringify(local)); } catch (e) {} };
    function setLoc(d, o) { local[lkey(d)] = { ...loc(d), ...o }; saveLoc(); }

    function put(d, sig, val) {
      const r = rt(d.id), now = performance.now();
      r.vals.delete(sig); r.vals.set(sig, { v: val, t: now }); if (r.vals.size > 200) r.vals.delete(r.vals.keys().next().value);
      r.last = { sig, val, t: now }; r.cnt++;
      opt.onSignal({ id: d.id, name: d.name, kind: d.kind, sig, val });
    }

    /* ---------- เมาส์ / นิ้ว และการเอียง: ฟังเฉพาะเมื่อมีโหนดใช้ (need) ---------- */
    const wins = new Set(), dirty = new Map();          // dirty = ค่าต่อเนื่องที่รอส่ง (ไม่เกิน ~30 ครั้ง/วินาที)
    const active = (id) => performance.now() - rt(id).need < 3000 && rt(id).need > 0;
    const soon = (id, sig, v) => { const k = id + '|' + sig, c = rt(id).vals.get(sig); if (c && c.v === v) { dirty.delete(k); return; } dirty.set(k, [id, sig, v]); };
    const flush = () => { if (!dirty.size) return; const L = [...dirty.values()]; dirty.clear(); L.forEach(([id, sig, v]) => put(byId(id), sig, v)); };
    setInterval(flush, 33);
    function pos(e, w) {
      let x = e.clientX, y = e.clientY;
      try { if (w !== window && w.frameElement) { const b = w.frameElement.getBoundingClientRect(); x += b.left; y += b.top; } } catch (err) {}
      soon('mouse', 'X', +clamp((x / innerWidth) * 100, 0, 100).toFixed(1)); soon('mouse', 'Y', +clamp((1 - y / innerHeight) * 100, 0, 100).toFixed(1));
    }
    const press = (v) => { const c = rt('mouse').vals.get('กด'); if (c && c.v === v) return; flush(); put(BUILTIN[0], 'กด', v); };
    function watch(w) {                                 // ฟังในทุกกรอบ (อีเวนต์เมาส์ไม่ทะลุกรอบ)
      if (!w || wins.has(w)) return; wins.add(w);
      const o = { capture: true, passive: true };
      w.addEventListener('pointermove', (e) => { if (active('mouse')) pos(e, w); }, o);
      w.addEventListener('pointerdown', (e) => { if (active('mouse')) { pos(e, w); press(1); } }, o);
      ['pointerup', 'pointercancel'].forEach((t) => w.addEventListener(t, () => { if (rt('mouse').vals.has('กด')) press(0); }, o));
      w.addEventListener('blur', () => { const c = rt('mouse').vals.get('กด'); if (c && c.v) press(0); });
      w.addEventListener('click', () => { if (active('tilt')) allowTilt(w); }, o);
      w.addEventListener('pagehide', () => wins.delete(w));
    }
    let tiltOn = false, tiltAsk = '', shakeAt = 0, tiltSince = 0;
    const onOri = (e) => {
      if (e.beta == null && e.gamma == null) return;     // คอมบางเครื่องส่งค่าว่างมา = ไม่มีเซนเซอร์
      status('tilt', 'on'); soon('tilt', 'ซ้ายขวา', +(+e.gamma || 0).toFixed(1)); soon('tilt', 'หน้าหลัง', +(+e.beta || 0).toFixed(1)); if (e.alpha != null) soon('tilt', 'ทิศ', +(+e.alpha).toFixed(0));
    };
    const onMot = (e) => {
      const a = e.acceleration; if (!a || a.x == null) return;
      const g = +Math.hypot(a.x, a.y, a.z).toFixed(1); soon('tilt', 'แรงเขย่า', g);
      if (g > 14 && performance.now() - shakeAt > 500) { shakeAt = performance.now(); put(BUILTIN[1], 'เขย่า', g); }
    };
    function allowTilt(w) {                             // iPhone/iPad ต้องขออนุญาตหลังผู้ใช้แตะจอ
      const E = (w || window).DeviceOrientationEvent, M = (w || window).DeviceMotionEvent;
      if (!E || !E.requestPermission || tiltAsk === 'granted' || tiltAsk === 'wait') return Promise.resolve();
      tiltAsk = 'wait'; if (M && M.requestPermission) M.requestPermission().catch(() => {});
      return E.requestPermission().then((r) => { tiltAsk = r; if (r === 'granted') { tiltOff(); tick(); } else status('tilt', 'error', 'ยังไม่ได้อนุญาตให้อ่านการเอียง'); }).catch(() => { tiltAsk = ''; });
    }
    function tiltOff() { removeEventListener('deviceorientation', onOri); removeEventListener('devicemotion', onMot); tiltOn = false; }
    function tick() {
      const on = active('tilt');
      if (on && !tiltOn) { addEventListener('deviceorientation', onOri); addEventListener('devicemotion', onMot); tiltOn = true; tiltSince = performance.now(); }
      if (!on && tiltOn) { tiltOff(); rt('tilt').vals.clear(); status('tilt', 'off'); }   // ไม่มีโหนดใช้ → ปิดเซนเซอร์ ประหยัดแบต
      if (tiltOn && rt('tilt').st !== 'on' && performance.now() - tiltSince > 2500) {
        const ask = window.DeviceOrientationEvent && window.DeviceOrientationEvent.requestPermission && tiltAsk !== 'granted';
        status('tilt', 'error', !window.isSecureContext ? 'ต้องเปิดผ่าน https จึงอ่านการเอียงได้' : ask ? 'แตะจอหนึ่งครั้งเพื่ออนุญาตให้อ่านการเอียง' : 'เครื่องนี้ไม่มีเซนเซอร์การเอียง');
      }
      status('mouse', active('mouse') ? 'on' : 'off');
    }
    setInterval(tick, 500);
    watch(window);

    /* ---------- บอร์ดผ่าน USB (Web Serial) ---------- */
    const usbTaken = new Set();
    const encLine = new TextEncoder();
    function writeLine(r, s) {
      const line = encLine.encode(s + '\n');
      r.q = (r.q || Promise.resolve()).then(async () => { if (!r.port || !r.port.writable) return; const w = r.port.writable.getWriter(); try { await w.write(line); } finally { w.releaseLock(); } }).catch(() => {});
    }
    /* ---------- บอร์ดที่คุมด้วยโหนด: หนึ่งบอร์ด = หนึ่งที่นั่ง (ไฟล์ที่รันอยู่เป็นเจ้าของได้ทีละไฟล์) ---------- */
    const seats = new Map();                           // รหัสอุปกรณ์ หรือ 'sim@ไฟล์' → { ses, owner, sim }
    function seat(id, write) {
      let s = seats.get(id); if (s) return s;
      s = { owner: null, sim: null };
      s.ses = BD.session({
        write,
        onPin(p, v) { if (!s.sim) { const r = rt(id); r.vals.set(p, { v, t: performance.now() }); r.cnt++; } if (s.owner && opt.onPin) opt.onPin(s.owner, p, v); },
        onState() { if (!s.sim) status(id, 'on', 'เชื่อมต่อแล้ว · ' + BD.TYPES[s.ses.info.type] + (s.ses.info.ver < BD.VER ? ' · โปรแกรมในบอร์ดเป็นรุ่นเก่า ควรลงใหม่' : '')); },
      });
      seats.set(id, s); return s;
    }
    const realSeat = (id) => seat(id, (l) => writeLine(rt(id), l));
    function simSeat(doc, type) {
      const id = 'sim@' + doc, s0 = seats.get(id); if (s0 && s0.sim.type === type) return s0;
      if (s0) { s0.sim.halt(); seats.delete(id); }
      const s = seat(id, (l) => s.sim.write(l)); const K = 'soundnode.ee.' + doc; s.sim = BD.sim(type, (l) => s.ses.line(l), { get() { try { return JSON.parse(localStorage.getItem(K)); } catch (e) { return null; } }, set(o) { try { localStorage.setItem(K, JSON.stringify(o)); } catch (e) {} } }); s.ses.opened(); return s;
    }
    const boards = () => [...seats].filter(([, s]) => !s.sim);
    setInterval(() => { for (const s of seats.values()) s.ses.flush(); }, 33);
    const NOFW = 'ยังไม่พบโปรแกรม SoundNode ในบอร์ดนี้ — ตัดการเชื่อมต่อแล้วลงโปรแกรมก่อน';
    // สัญญาณชีพ: ใช้ตัวจับเวลาใน Worker เพราะแท็บที่ซ่อนอยู่ถูกเบราว์เซอร์หน่วงเวลา
    let beating = false;
    function startBeat() {
      if (beating) return; beating = true;
      const beat = () => boards().forEach(([id, s]) => { if (s.ses.beat() && rt(id).st === 'wait') { rt(id).nofw = true; status(id, 'wait', NOFW); } });
      try { const u = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = beat; w.onerror = () => setInterval(beat, 1000); } catch (e) { setInterval(beat, 1000); }
    }
    addEventListener('pagehide', () => boards().forEach(([, s]) => s.ses.off()));
    /* ที่จับบอร์ดของไฟล์ doc · cfg = { dev: 'sim' | รหัสอุปกรณ์, sim: 'uno' | 'esp32' } */
    function pins(doc, cfg) {
      const isSim = !cfg.dev || cfg.dev === 'sim', d = isSim ? null : byId(cfg.dev), ok = isSim || !!(d && d.kind === 'board');
      const s = !ok ? null : isSim ? simSeat(doc, cfg.sim === 'esp32' ? 'esp32' : 'uno') : realSeat(d.id);
      const mine = () => !!s && s.owner === doc;
      return {
        sim: s && s.sim, id: isSim ? 'sim' : cfg.dev, name: isSim ? 'บอร์ดจำลอง' : d ? d.name : '',
        type: () => (s && s.ses.info ? s.ses.info.type : 'other'),
        state: () => (!ok ? { st: 'error', msg: 'ไม่พบบอร์ดที่เลือกไว้ — เลือกใหม่ที่แผงขวา' } : isSim ? { st: 'on', msg: 'พร้อมใช้' } : { st: rt(d.id).st, msg: rt(d.id).msg, nofw: rt(d.id).nofw }),
        owner: () => (s ? s.owner : null),
        use(modes) { if (!s || (s.owner && s.owner !== doc)) return false; s.owner = doc; s.ses.use(modes); return true; },
        out(p, v) { if (mine()) s.ses.out(p, v); },
        stop() { if (mine()) { s.ses.stop(); s.owner = null; } },
        pulse: (p, o, cb) => mine() && s.ses.pulse(p, o, cb), remember: (i, v) => mine() && s.ses.remember(i, v),
        mem: () => (s ? s.ses.mem() : new Map()), forget: (i) => { if (s && (!s.owner || mine())) s.ses.remember(i, null); },
        // กราฟที่เก็บในบอร์ดให้รันเอง · upload → Promise(null = สำเร็จ | เหตุผล)
        graph: () => (s ? s.ses.graph() : null), canStore: () => !!s && s.ses.can(), text: () => (s ? s.ses.text() : []),
        upload: async (b, crc, prog) => (!s || !s.ses.info ? 'ยังไม่ได้เชื่อมต่อบอร์ด' : s.owner ? 'บอร์ดกำลังถูกคุมสดอยู่ กดหยุดก่อน' : s.ses.upload(b, crc, prog)), graphDo(k) { if (s && !s.owner) s.ses.graphDo(k); },
        val: (p) => (mine() ? s.ses.val(p) : null), outv: (p) => (mine() ? s.ses.outv(p) : null), err: (p) => (mine() ? s.ses.err(p) : null),
      };
    }
    // ปิดไฟล์ หรือเปลี่ยนไปใช้บอร์ดอื่น → คืนทุกบอร์ดที่ไฟล์นี้ถืออยู่ (ปิดขาออก) ยกเว้น keep
    function pinsFree(doc, keep) { for (const [id, s] of seats) { if (s.owner === doc && id !== keep) { s.ses.stop(); s.owner = null; } if (s.sim && id === 'sim@' + doc && id !== keep) { s.sim.halt(); s.ses.opened(); } } }
    async function usbOpen(d, port, r, gen) {
      await port.open({ baudRate: d.baud });
      if (gen !== r.gen) { port.close().catch(() => {}); return; }
      usbTaken.add(port); r.port = port; r.tries = 0; r.nofw = false;
      const bs = d.kind === 'board' ? realSeat(d.id) : null;
      const inf = port.getInfo ? port.getInfo() : {}; setLoc(d, { on: true, vid: inf.usbVendorId, pid: inf.usbProductId });
      if (bs) { status(d.id, 'wait', 'กำลังตรวจโปรแกรมในบอร์ด…'); bs.ses.opened(); startBeat(); } else status(d.id, 'on');
      const dec = new TextDecoder(); let text = '', why = '';
      try {
        r.reader = port.readable.getReader();
        for (;;) {
          const { value, done } = await r.reader.read(); if (done) break;
          text += dec.decode(value, { stream: true });
          const L = text.split(/\r\n|\n|\r/); text = L.pop().slice(-2000);
          const cur = byId(d.id); if (!cur) break;
          if (bs) { if (gen === r.gen) L.forEach((line) => bs.ses.line(line)); } else L.forEach((line) => parseLine(line).forEach(([s, v]) => put(cur, s, v)));
        }
      } catch (e) { why = /framing|parity|break|overrun/i.test(e && e.name || '') ? 'อ่านข้อมูลไม่ได้ — ตรวจความเร็ว (baud) ให้ตรงกับบอร์ด' : 'สาย USB หลุด'; }
      try { r.reader.releaseLock(); } catch (e) {}
      if (bs) { await Promise.race([r.q, new Promise((f) => setTimeout(f, 400))]).catch(() => {}); if (r.port === port) bs.ses.closed(); }   // รอให้คำสั่งปิดขาออกไปถึงบอร์ดก่อนปิดพอร์ต
      try { await port.close(); } catch (e) {}
      usbTaken.delete(port); if (r.port === port) r.port = r.reader = null;
      if (gen === r.gen) status(d.id, 'error', why || 'บอร์ดหยุดส่งข้อมูล');
    }
    async function usbConnect(d, ask) {
      const r = rt(d.id), S = navigator.serial, gen = r.gen;
      if (!S) { status(d.id, 'error', window.isSecureContext ? 'เบราว์เซอร์นี้ต่อบอร์ด USB ไม่ได้ — ใช้ Chrome หรือ Edge บนคอมพิวเตอร์' : 'ต้องเปิดผ่าน https หรือ localhost'); return false; }
      let port = null;
      try {
        if (ask) port = await S.requestPort();
        else { const l = loc(d), P = (await S.getPorts()).filter((p) => !usbTaken.has(p)); port = P.find((p) => { const i = p.getInfo(); return i.usbVendorId === l.vid && i.usbProductId === l.pid; }) || null; }
      } catch (e) { if (gen === r.gen) status(d.id, 'off', e && e.name === 'NotFoundError' ? 'ยังไม่ได้เลือกบอร์ด' : 'กดปุ่ม “เชื่อมต่อ” เพื่อเลือกบอร์ด'); return false; }
      if (gen !== r.gen) return false;
      if (!port) { status(d.id, 'off', 'ยังไม่พบบอร์ดที่เคยเชื่อมต่อ'); return false; }
      status(d.id, 'wait', 'กำลังเปิดพอร์ต…');
      usbOpen(d, port, r, gen).catch(() => { if (gen === r.gen) status(d.id, 'error', 'เปิดพอร์ตไม่ได้ — ปิด Serial Monitor หรือโปรแกรมอื่นที่ใช้บอร์ดอยู่'); });
      return true;
    }
    if (navigator.serial && navigator.serial.addEventListener) navigator.serial.addEventListener('connect', () => setTimeout(() => defs.forEach((d) => { if ((d.kind === 'usb' || d.kind === 'board') && rt(d.id).want && !rt(d.id).port) usbConnect(d, false); }), 400));

    /* ---------- อุปกรณ์ออนไลน์ (MQTT) ---------- */
    function netConnect(d) {
      const r = rt(d.id), gen = r.gen, l = loc(d);
      if (!/^wss?:\/\/.+/i.test(d.url)) { status(d.id, 'error', 'ที่อยู่ตัวกลางต้องขึ้นต้นด้วย wss:// หรือ ws://'); return; }
      if (location.protocol === 'https:' && /^ws:/i.test(d.url)) { status(d.id, 'error', 'เปิดเว็บแบบ https อยู่ ต้องใช้ที่อยู่แบบ wss://'); return; }
      if (d.auth && !l.user) { status(d.id, 'error', 'ต้องใส่ชื่อผู้ใช้และรหัสผ่านของตัวกลาง'); return; }
      status(d.id, 'wait', r.tries ? 'กำลังเชื่อมต่อใหม่…' : 'กำลังเชื่อมต่อ…');
      r.net = mqtt({
        url: d.url, topic: d.topic, user: d.auth ? l.user : '', pass: d.auth ? l.pass : '',
        onReady() { if (gen !== r.gen) return; r.tries = 0; status(d.id, 'on'); },
        onMsg(topic, text) {
          if (gen !== r.gen) return;
          const k = topic + '\n' + text, e = r.echo.get(k);        // ข้อความที่เครื่องนี้ส่งเอง ตัวกลางส่งกลับมา → ไม่นับ
          if (e && e.n && Date.now() - e.t < 8000) { if (--e.n === 0) r.echo.delete(k); return; }
          const cur = byId(d.id), sig = topic === d.topic ? '' : topic.slice(d.topic.length + 1), j = jsonObj(text.trim());
          if (cur) (j ? flat(j, sig) : [[sig, toVal(text)]]).forEach(([s, v]) => put(cur, s, v));
        },
        onEnd(why, fatal) {
          if (gen !== r.gen) return; r.net = null;
          if (fatal) { status(d.id, 'error', why); return; }
          const s = [1, 2, 5, 10, 20][Math.min(r.tries++, 4)]; status(d.id, 'wait', `${why} — ลองใหม่ใน ${s} วินาที`);
          r.timer = setTimeout(() => { if (gen === r.gen) netConnect(byId(d.id) || d); }, s * 1000);
        },
      });
    }

    function drop(id) {
      const r = rt(id); if (seats.has(id)) seats.get(id).ses.off();
      r.gen++; clearTimeout(r.timer); r.echo.clear(); r.nofw = false;
      if (r.net) { r.net.close(); r.net = null; }
      if (r.reader) { try { r.reader.cancel().catch(() => {}); } catch (e) {} }
    }
    // เชื่อมต่อ (ask = ผู้ใช้กดปุ่ม → ให้เลือกบอร์ดได้)
    function connect(id, ask = true) {
      const d = byId(id); if (!d) return;
      if (d.kind === 'tilt') { rt(id).need = performance.now(); return allowTilt(); }
      if (d.kind === 'pointer') return;
      drop(id); const r = rt(id); r.want = true; r.tries = 0;
      if (d.kind === 'mqtt') { setLoc(d, { on: true }); netConnect(d); return; }
      return usbConnect(d, ask);
    }
    function disconnect(id) { const d = byId(id), r = rt(id); r.want = false; drop(id); if (d && defs.includes(d)) setLoc(d, { on: false }); status(id, 'off'); }

    // ส่งสัญญาณออก → null = สำเร็จ · ข้อความ = เหตุผลที่ส่งไม่ได้
    function send(ref, sig, val) {
      const d = find(ref); if (!d) return 'ไม่พบอุปกรณ์';
      const r = rt(d.id); sig = String(sig ?? '').trim();
      if (Array.isArray(val)) val = val.join(',');
      const v = typeof val === 'number' ? String(+val.toFixed(4)) : typeof val === 'boolean' ? String(+val) : String(val ?? '').replace(/[\r\n]+/g, ' ');
      if (d.kind === 'pointer' || d.kind === 'tilt') {
        if (sig && sig !== 'สั่น') return 'เครื่องนี้รับได้เฉพาะสัญญาณ “สั่น”';
        if (!navigator.vibrate) return 'เครื่องนี้สั่งสั่นไม่ได้';
        navigator.vibrate(clamp(Math.round(+v || 200), 10, 5000)); return null;
      }
      if (d.kind === 'board') return 'บอร์ดนี้คุมด้วยไฟล์ “ควบคุมบอร์ด”';
      if (r.st !== 'on') return 'อุปกรณ์ยังไม่ได้เชื่อมต่อ';
      const now = performance.now(); if (now - (r.winAt || 0) > 1000) { r.winAt = now; r.winN = 0; }
      if (++r.winN > 100) return 'ส่งถี่เกิน 100 ครั้งต่อวินาที — บางส่วนถูกข้าม';
      if (d.kind === 'mqtt') {
        const s = cleanTopic(sig), topic = d.topic + (s ? '/' + s : ''), k = topic + '\n' + v;
        if (!r.net || !r.net.send(topic, v)) return 'ส่งไม่ได้ — เน็ตช้าหรือหลุด';
        const e = r.echo.get(k) || { n: 0 }; e.n++; e.t = Date.now(); r.echo.set(k, e);
        if (r.echo.size > 300) for (const [x, y] of r.echo) if (Date.now() - y.t > 8000) r.echo.delete(x);
      } else {
        if (!r.port || !r.port.writable) return 'ส่งไม่ได้ — สายหลุด';
        writeLine(r, sig && v !== '' ? sig + ':' + v : sig || v);
      }
      r.sent++; return null;
    }

    const changed = () => { if (opt.onChange) opt.onChange(); };
    // เชื่อมต่อเองเฉพาะอุปกรณ์ที่ผู้ใช้เคยกดเชื่อมต่อบนเครื่องนี้ (ไฟล์จากคนอื่นไม่ต่อออกเน็ตเอง)
    const resume = (L) => L.forEach((d) => { if (loc(d).on && !opt.player) { const r = rt(d.id); r.want = true; if (d.kind === 'mqtt') netConnect(d); else usbConnect(d, false); } });
    return {
      KINDS, BROKERS, BAUDS,
      list: () => all().map((d) => ({ ...d, builtin: BUILTIN.includes(d) })),
      defs: () => JSON.parse(JSON.stringify(defs)),
      find: (ref) => { const d = find(ref); return d && { ...d }; },
      load(list) { defs.forEach((d) => { drop(d.id); seats.delete(d.id); }); R.clear(); dirty.clear(); defs = (Array.isArray(list) ? list : []).map(norm).filter((d, i, a) => d && !BUILTIN.some((b) => b.id === d.id) && a.findIndex((x) => x && x.id === d.id) === i); resume(defs); if (opt.onStatus) opt.onStatus(); },
      merge(list) { const add = (Array.isArray(list) ? list : []).map(norm).filter((d) => d && !byId(d.id)); if (!add.length) return 0; defs.push(...add); resume(add); changed(); return add.length; },
      add(kind) {
        const base = kind === 'mqtt' ? 'ออนไลน์ ' : 'บอร์ด '; let k = 1; while (all().some((d) => d.name === base + k)) k++;
        const d = norm({ id: 'v' + rid(10), kind, name: base + k }); defs.push(d); changed(); return d.id;
      },
      update(id, o) {
        const i = defs.findIndex((d) => d.id === id); if (i < 0) return false;
        const a = defs[i], b = norm({ ...a, ...o, id, kind: a.kind }); if (!b || all().some((d) => d.id !== id && d.name === b.name)) return false;
        defs[i] = b;
        if (a.url !== b.url || a.topic !== b.topic || a.baud !== b.baud || !!a.auth !== !!b.auth) { disconnect(id); rt(id).vals.clear(); }   // ตั้งค่าการเชื่อมต่อใหม่ → ให้ผู้ใช้กดเชื่อมต่อเอง
        changed(); return true;
      },
      remove(id) { const i = defs.findIndex((d) => d.id === id); if (i < 0) return; const d = defs[i]; drop(id); seats.delete(id); defs.splice(i, 1); R.delete(id); delete local[lkey(d)]; saveLoc(); changed(); },
      secret: (id) => { const l = loc(byId(id) || { id }); return { user: l.user || '', has: !!l.pass }; },
      setSecret(id, user, pass) { const d = byId(id); if (d) setLoc(d, { user: String(user || ''), ...(pass != null ? { pass: String(pass) } : {}) }); },
      connect, disconnect, send, watch, pins, pinsFree,
      need(id) { rt(id).need = performance.now(); },
      state: (id) => { const r = rt(id); return { st: r.st, msg: r.msg, cnt: r.cnt, sent: r.sent, last: r.last, nofw: !!r.nofw }; },
      value: (id, sig) => { const c = rt(id).vals.get(String(sig ?? '').trim()); return c ? c.v : null; },
      values: (id) => [...rt(id).vals].map(([sig, c]) => ({ sig, v: c.v, t: c.t })).sort((a, b) => a.sig.localeCompare(b.sig, 'th')),
      sigs: (id) => { const d = byId(id); return [...new Set([...((d && SIGS[d.kind]) || []), ...rt(id).vals.keys()])]; },
      _put: (id, sig, v) => put(byId(id), sig, v), _parse: parseLine,   // ใช้ทดสอบ
    };
  }
  window.SN_DEVICES = { create, KINDS };
})();
