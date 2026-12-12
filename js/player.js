/* SoundNode — ตัวเล่นของ “แอปที่ส่งออก” (.html ไฟล์เดียว)
 * ผู้ใช้เห็นเฉพาะจอ UI · ไฟล์กราฟทุกไฟล์ทำงานอยู่เบื้องหลังในกรอบที่ซ่อนไว้
 * ข้อมูลมาจาก window.SN_PLAYER = { project, opts, frameHtml } ที่ตัวโหลดในไฟล์ .html ถอดออกมา
 * opts: title · mode (window = หน้าต่าง, fill = เต็มหน้าเว็บ, full = เต็มจอ) · width · bar · allowFs · start · layout · bgPage
 */
(() => {
  'use strict';
  const PL = window.SN_PLAYER; if (!PL) return;
  const U = window.SN_UI, P = PL.project || {}, O = Object.assign({ title: P.name || 'SoundNode', mode: 'window', width: 1280, bar: true, allowFs: true, start: 'แตะเพื่อเริ่ม', bgPage: '#101013' }, PL.opts || {});

  /* ---------- ข้อมูลโปรเจกต์ ---------- */
  const graphs = [], docs = new Map();
  let uiDoc = null;
  (P.files || []).forEach((f, i) => {
    const isUi = f.kind === 'ui' || (f.data && f.data.kind === 'ui');
    if (isUi) { if (!uiDoc) uiDoc = U.normDoc(f.data); return; }
    if (!f.data || !Array.isArray(f.data.nodes)) return;
    const id = 'g' + i; docs.set(id, f.data); graphs.push({ id, kind: f.data.kind === 'board' ? 'board' : 'graph', name: f.name || 'ไฟล์ ' + (i + 1) });
  });
  if (!uiDoc) uiDoc = U.blankDoc();
  if (O.layout && uiDoc.layouts.some((L) => L.idx === +O.layout)) uiDoc.cur = +O.layout;
  let rt = U.initRt(uiDoc);

  const frames = new Map();
  const app = (id) => { try { const f = frames.get(id); return f && f.contentWindow && f.contentWindow.SoundNode; } catch (e) { return null; } };
  const each = (fn) => { for (const id of frames.keys()) { try { const a = app(id); if (a) fn(a, id); } catch (e) {} } };
  let scr = null;
  function notify(what, data) {
    for (const f of frames.values()) { try { const w = f.contentWindow; if (w && w.SN_onUi) w.SN_onUi(what, data); } catch (e) {} }
    if (!scr) return;
    if (what === 'press') scr.flash(data.ctrl); else scr.update(uiDoc, rt);
  }
  const audioB64 = P.audio || {}, audioBuf = new Map();

  /* ---------- โหมดทดสอบ (เปิดจากปุ่ม “ทดสอบแบบแอป” ในแอปหลัก): บันทึกทุกคำสั่งจากโหนดคุม UI ---------- */
  const nm = (idx) => { const f = U.find(uiDoc, idx); return f ? (f.c || f.set).name : 'ดัชนี ' + idx; };
  const ST = { on: 'เปิด', off: 'ปิด', hide: 'ซ่อน' };
  let dbg = null;
  function trace(kind, msg, ok) {
    if (!O.debug) return;
    const t = new Date(), ts = String(t.getMinutes()).padStart(2, '0') + ':' + String(t.getSeconds()).padStart(2, '0') + '.' + String(t.getMilliseconds()).padStart(3, '0').slice(0, 2);
    const row = { ts, kind, msg: String(msg), ok: ok !== false };
    (trace.buf || (trace.buf = [])).push(row); if (trace.buf.length > 300) trace.buf.shift();
    if (dbg) dbg.add(row);
  }

  /* ---------- อุปกรณ์: เชื่อมต่อหลังผู้ใช้กดเริ่ม เฉพาะตัวที่กราฟใช้ ---------- */
  let devOn = false, devBox = null, started = false;
  const DEV = window.SN_DEVICES.create({ player: true, onSignal: (d) => each((a) => a.receiveDevice && a.receiveDevice(d)), onPin: (id, p, v) => { const a = app(id); if (a && a.receivePin) a.receivePin(p, v); }, onStatus: () => devBar() });
  DEV.load(P.devices);
  const devUsed = (() => {
    const ids = new Set(), scan = (L) => (L || []).forEach((n) => { if (!/^(ev_device|dev_get|dev_send)$/.test(n.type)) return; const d = (n.params || n.p || {}).dev; if (d) ids.add(d); else DEV.defs().forEach((x) => { if (x.kind !== 'board') ids.add(x.id); }); });
    docs.forEach((d) => { scan(d.nodes); if (d.kind === 'board' && d.board && d.board.dev !== 'sim') ids.add(d.board.dev); }); (P.macros || []).forEach((m) => scan((m.graph || {}).nodes));
    return ids;
  })();
  function devStart() {
    devOn = true; if (devUsed.has('tilt')) DEV.connect('tilt');
    DEV.defs().filter((d) => devUsed.has(d.id)).forEach((d) => { if (d.kind === 'mqtt') DEV.connect(d.id); });
    devBar();
  }
  // แถบเล็กมุมล่าง: อุปกรณ์ที่ต้องให้ผู้ใช้กดเชื่อมต่อเอง (เลือกบอร์ด / ใส่รหัสผ่าน)
  function devBar() {
    if (!devOn) return;
    const L = DEV.defs().filter((d) => { const s = DEV.state(d.id).st; return devUsed.has(d.id) && s !== 'on' && !(d.kind === 'mqtt' && s === 'wait'); });
    if (!devBox) { devBox = document.createElement('div'); devBox.className = 'pldev'; document.body.appendChild(devBox); }
    devBox.innerHTML = ''; devBox.hidden = !L.length;
    L.forEach((d) => {
      const b = document.createElement('button'); b.textContent = '🔌 เชื่อมต่อ ' + d.name; b.title = DEV.state(d.id).msg || '';
      b.addEventListener('click', () => {
        if (d.auth && !DEV.secret(d.id).user) { const u = prompt('ชื่อผู้ใช้ของตัวกลาง ' + d.url); if (!u) return; DEV.setSecret(d.id, u, prompt('รหัสผ่าน') || ''); }
        DEV.connect(d.id);
      });
      const m = document.createElement('span'); m.textContent = DEV.state(d.id).msg; const r = document.createElement('div'); r.append(b, m); devBox.appendChild(r);
    });
  }

  /* ---------- ตัวจัดการที่กรอบกราฟเรียกใช้ (ชุดย่อยของ SN_SHELL ในแอปหลัก) ---------- */
  const SH = window.SN_SHELL = {
    player: true, started: () => started, runAll: () => [],
    project: P.name || '',
    devices: DEV,
    tabs: () => graphs.map((d) => ({ id: d.id, kind: d.kind, name: d.name, named: true, cur: false, loaded: true, live: true })),
    get: (id) => graphs.find((d) => d.id === id),
    load: (id) => JSON.parse(JSON.stringify(docs.get(id) || null)),
    signals: () => P.signals || [],
    macros: () => JSON.parse(JSON.stringify(P.macros || [])),
    macro: (uid) => JSON.parse(JSON.stringify((P.macros || []).find((m) => m.uid === uid) || null)),
    setMacro() {}, addMacros() { return 0; }, openMacro() {},
    setSignals() {}, report() {}, switchTo() {}, rename() {}, close() {}, newDoc() {}, newUiDoc() {}, uiChanged() {},
    broadcast(fromId, name, vals) {
      let k = 0; const from = (SH.get(fromId) || {}).name;
      each((a, id) => { if (id !== fromId && a.receiveSignal) { a.receiveSignal(name, JSON.parse(JSON.stringify(vals)), from); k++; } });
      return k;
    },
    audio(name) {                                       // ไฟล์เสียงที่ฝังมากับแอป
      if (!audioBuf.has(name)) {
        const u = audioB64[name]; if (!u) return null;
        const s = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
        audioBuf.set(name, a.buffer);
      }
      return audioBuf.get(name).slice(0);
    },
    uiDoc: () => uiDoc,
    uiRt: () => rt,
    uiPress(idx, setIdx) {
      const data = { ctrl: +idx, set: +setIdx || 0 };
      each((a) => { if (a.receiveUi) a.receiveUi(data); });
      notify('press', data);
    },
    uiKey(key) {
      if (!key) return false;
      const k = String(key).toUpperCase(); let hit = false;
      U.liveList(uiDoc, rt).forEach(({ c, set, st }) => {
        if (st === 'off' || !c.key || String(c.key).toUpperCase() !== k) return;
        if (c.kind === 'button') { hit = true; SH.uiPress(c.idx, set.idx); }
        else if (c.kind === 'toggle') { hit = true; SH.uiInput(c.idx, set.idx, U.valueOf(c, rt) ? 0 : 1, true); }
      });
      return hit;
    },
    uiInput(idx, setIdx, v, fin) {
      rt.val[+idx] = +v || 0;
      const data = { ctrl: +idx, set: +setIdx || 0, value: +v || 0, input: true, fin: !!fin };
      each((a) => { if (a.receiveUi) a.receiveUi(data); });
      notify('rt');
    },
    uiSet(idx, st) { if (!U.find(uiDoc, idx)) return false; rt.st[+idx] = st; notify('rt'); return true; },
    uiActivate(idx, on) { const f = U.find(uiDoc, idx); if (!f || !f.lib || f.c) return false; rt.act[+idx] = !!on; notify('rt'); return true; },
    uiText(idx, txt) { const f = U.find(uiDoc, idx); if (!f || !f.c) return false; rt.txt[+idx] = String(txt); notify('rt'); return true; },
    uiValue(idx, v) { const f = U.find(uiDoc, idx); if (!f || !f.c) return false; rt.val[+idx] = +v || 0; notify('rt'); return true; },
    uiLayout(idx) { if (!uiDoc.layouts.some((L) => L.idx === +idx)) return false; rt.layout = +idx; rt.act = {}; U.syncRt(uiDoc, rt); notify('rt'); return true; },
    uiReset() { rt = U.initRt(uiDoc); notify('rt'); },
  };
  if (O.debug) {                       // ห่อทุกคำสั่งให้บันทึกลงแผงทดสอบ
    const wrap = (k, fmt) => { const f = SH[k]; SH[k] = function (...a) { const r = f.apply(SH, a); trace(k, fmt(r, ...a), r !== false); return r; }; };
    const bad = (r, idx) => (r === false ? ` — ไม่พบดัชนี ${idx}` : '');
    wrap('uiPress', (r, idx, s) => `กด “${nm(idx)}” (ชุด ${nm(s)}) → เมื่อกลุ่มควบคุม UI เกิดผล`);
    { const f0 = SH.uiInput; SH.uiInput = function (idx, s, v, fin) { const r = f0.apply(SH, arguments); if (fin) trace('uiPress', `ค่า “${nm(idx)}” = ${+(+v).toFixed(3)} → เมื่อค่าบนจอ UI เปลี่ยน`); return r; }; }
    wrap('uiSet', (r, idx, st) => `ตั้งสถานะ “${nm(idx)}” = ${ST[st] || st}${bad(r, idx)}`);
    wrap('uiActivate', (r, idx, on) => `${on ? 'เปิดใช้งาน' : 'ลบออก'} กลุ่มในคลัง “${nm(idx)}”${bad(r, idx)}`);
    wrap('uiText', (r, idx, t) => `ข้อความ “${nm(idx)}” = “${String(t).slice(0, 60)}”${bad(r, idx)}`);
    wrap('uiValue', (r, idx, v) => `ค่า “${nm(idx)}” = ${v}${bad(r, idx)}`);
    wrap('uiLayout', (r, idx) => `เปลี่ยนเทมเพลต → “${nm(idx)}”${bad(r, idx)}`);
    wrap('uiReset', () => 'รีเซ็ตสถานะทั้งหมด');
    wrap('broadcast', (r, from, name) => `สัญญาณ “${name}” จาก ${(SH.get(from) || {}).name || from} → ${r} ไฟล์`);
    const k0 = SH.uiKey; SH.uiKey = (key) => { const r = k0(key); if (r) trace('uiKey', `แป้น ${String(key).toUpperCase()} (ปุ่มลัด)`); return r; };
  }

  /* ---------- หน้าจอ ---------- */
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  document.title = O.title;
  document.body.innerHTML = '';
  document.body.className = 'snplayer m-' + O.mode;
  document.body.style.background = O.bgPage;
  const FS_SVG = '<svg viewBox="0 0 20 20" width="14" height="14"><path d="M3 8 V3 H8 M12 3 H17 V8 M17 12 V17 H12 M8 17 H3 V12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const root = document.createElement('div'); root.className = 'plroot';
  root.innerHTML = `<div class="plwin">${O.bar && O.mode === 'window' ? `<div class="plbar"><span class="plt">${esc(O.title)}</span>${O.allowFs ? `<button class="plfsb" title="เต็มจอ">${FS_SVG}</button>` : ''}</div>` : ''}<div class="plhost"></div></div>
    ${O.allowFs && O.mode !== 'window' ? `<button class="plfs" title="เต็มจอ / ออกจากเต็มจอ">${FS_SVG}</button>` : ''}
    <div class="plstart"><div><b>${esc(O.title)}</b><button>▶ ${esc(O.start)}</button></div></div>`;
  document.body.appendChild(root);
  const win = root.querySelector('.plwin'), host = root.querySelector('.plhost');
  scr = U.screen(host, { plain: true, onPress: (i, s) => SH.uiPress(i, s), onInput: (i, s, v, f) => SH.uiInput(i, s, v, f) });
  scr.update(uiDoc, rt);

  // ขนาดหน้าต่าง: กว้างตามที่ตั้ง (ไม่เกินหน้าต่างเบราว์เซอร์) สัดส่วนตามจอ UI · จอเล็ก/มือถือ = เต็มหน้าเว็บ
  function layout() {
    const [W, H] = U.ASPECTS[uiDoc.aspect] || U.ASPECTS['16:9'];
    const small = innerWidth < 720 || innerHeight < 460;
    const fsNow = !!document.fullscreenElement;
    document.body.classList.toggle('fsnow', fsNow);
    if (O.mode !== 'window' || small || fsNow) { win.style.width = ''; host.style.height = ''; document.body.classList.toggle('m-fillauto', O.mode === 'window'); return; }
    document.body.classList.remove('m-fillauto');
    const bar = O.bar ? 34 : 0, w0 = +O.width || 1280;
    const k = Math.min(1, (innerWidth - 48) / w0, (innerHeight - 48 - bar) / (w0 * H / W));
    win.style.width = Math.round(w0 * k) + 'px';
    host.style.height = Math.round(w0 * k * H / W) + 'px';
  }
  addEventListener('resize', layout);
  document.addEventListener('fullscreenchange', layout);
  layout();

  const toggleFs = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else document.documentElement.requestFullscreen().catch(() => {}); };
  root.querySelectorAll('.plfsb, .plfs').forEach((b) => b.addEventListener('click', toggleFs));

  // เริ่ม: เบราว์เซอร์ให้เล่นเสียงได้หลังผู้ใช้แตะจอเท่านั้น
  const start = root.querySelector('.plstart');
  start.querySelector('button').addEventListener('click', () => {
    started = true; each((a) => { try { a.setRun(true); } catch (e) {} });
    devStart();
    if (O.mode === 'full') document.documentElement.requestFullscreen().catch(() => {});
    start.remove();
  });
  // เสียงหยุดเองเมื่อสลับแท็บ/ล็อกจอ (บางเบราว์เซอร์) → แตะครั้งถัดไปเปิดต่อ
  addEventListener('pointerdown', () => started && each((a) => { try { if (a.ctx && a.ctx.state === 'suspended') a.ctx.resume(); } catch (e) {} }), { capture: true });

  /* ---------- แป้นพิมพ์: ปุ่มลัดบนจอ UI + อีเวนต์แป้นพิมพ์ในกราฟ ---------- */
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const hit = SH.uiKey(e.key);
    each((a) => a.keyEvent && a.keyEvent('keydown', e.key.toLowerCase()));
    if (hit || e.key === ' ') e.preventDefault();
  });
  addEventListener('keyup', (e) => { if (!e.ctrlKey && !e.metaKey) each((a) => a.keyEvent && a.keyEvent('keyup', e.key.toLowerCase())); });
  addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---------- แผงโหมดทดสอบ ---------- */
  if (O.debug) {
    const p = document.createElement('div'); p.className = 'pldbg';
    p.innerHTML = `<div class="pdh"><b>🧪 โหมดทดสอบ</b><button data-a="reset" title="รีเซ็ตสถานะกลุ่มควบคุม UI">⟲</button><button data-a="reload" title="เริ่มแอปใหม่ทั้งหมด">↻</button><button data-a="clear" title="ล้างบันทึก">⌫</button><button data-a="min" title="ย่อ/ขยาย">–</button></div>
      <div class="pds"></div><div class="pdl"></div><div class="pdn">แผงนี้มีเฉพาะตอนทดสอบ — ไฟล์ที่ส่งออกจริงไม่มี</div>`;
    document.body.appendChild(p);
    if (innerWidth < 900) p.classList.add('min');          // จอแคบ: เริ่มแบบย่อ ไม่บังจอ UI
    const L = p.querySelector('.pdl'), S = p.querySelector('.pds');
    const KCLS = { uiPress: 'press', uiKey: 'press', error: 'err', warn: 'err' };
    dbg = {
      add(r) {
        const e = document.createElement('div'); e.className = 'pr ' + (KCLS[r.kind] || '') + (r.ok ? '' : ' err');
        e.innerHTML = `<i>${r.ts}</i><span></span>`; e.querySelector('span').textContent = r.msg;
        L.appendChild(e); while (L.children.length > 200) L.firstChild.remove();
        L.scrollTop = L.scrollHeight;
      },
    };
    (trace.buf || []).forEach(dbg.add);
    p.addEventListener('pointerdown', (e) => e.stopPropagation());
    p.querySelector('.pdh').addEventListener('click', (e) => {
      const a = e.target.closest('button') && e.target.closest('button').dataset.a; if (!a) return;
      if (a === 'reset') SH.uiReset();
      if (a === 'reload') location.reload();
      if (a === 'clear') L.innerHTML = '';
      if (a === 'min') p.classList.toggle('min');
    });
    const status = () => {
      const lay = uiDoc.layouts.find((x) => x.idx === rt.layout);
      const libs = uiDoc.lib.filter((g) => rt.act[g.idx]).map((g) => g.name);
      const snd = graphs.map((g) => { const a = app(g.id); return `${g.name}: ${a ? (a.ctx.state === 'running' ? '🔊' : '🔇') : '…'}`; });
      S.innerHTML = '';
      [['เลย์เอาต์', lay ? lay.name : '-'], ['กลุ่มในคลังที่เปิด', libs.join(', ') || '-'], ['ไฟล์กราฟ', snd.join(' · ') || '-']].forEach(([k, v]) => { const d = document.createElement('div'); d.innerHTML = '<em></em> <span></span>'; d.firstChild.textContent = k; d.lastChild.textContent = v; S.appendChild(d); });
    };
    status(); setInterval(status, 600);
    trace('info', `เริ่มทดสอบ “${O.title}” · ${graphs.length} ไฟล์กราฟ · โหมด ${({ window: 'หน้าต่าง', fill: 'เต็มหน้าเว็บ', full: 'เต็มจอ' })[O.mode]}`);
  }

  /* ---------- กรอบกราฟ (ซ่อน ทำงานเบื้องหลัง) ---------- */
  const back = document.createElement('div'); back.className = 'plback'; document.body.appendChild(back);
  graphs.forEach((g) => {
    const f = document.createElement('iframe');
    f.allow = 'autoplay; microphone'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.srcdoc = PL.frameHtml.replace('__SN_EMBED__', g.id);
    if (O.debug) f.addEventListener('load', () => {     // ข้อผิดพลาดในกราฟ → แผงทดสอบ
      try {
        const w = f.contentWindow;
        w.addEventListener('error', (e) => trace('error', `${g.name}: ${e.message}`, false));
        const ce = w.console.error.bind(w.console); w.console.error = (...a) => { trace('error', `${g.name}: ${a.map(String).join(' ')}`, false); ce(...a); };
        trace('info', `โหลดไฟล์กราฟ “${g.name}” แล้ว`);
      } catch (e) {}
    });
    back.appendChild(f); frames.set(g.id, f);
  });
})();
