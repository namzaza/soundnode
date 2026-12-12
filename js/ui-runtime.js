/* SoundNode — กลุ่มควบคุม UI (ส่วนกลาง)
 * ใช้ร่วมกันทั้ง: หน้าแก้ไข “การจัดการ กลุ่มควบคุม UI” (ui.html) · จอ UI ลอยในตัวแก้ไขกราฟ · ตัวจัดการแท็บ (shell)
 *
 * คำศัพท์
 *  - กลุ่มควบคุม UI      = ชิ้นส่วนบนจอหนึ่งชิ้น (กล่องข้อความ ปุ่ม แถบความคืบหน้า ไอคอน แผง) มี “ดัชนี” ประจำตัว
 *  - ชุดกลุ่มการควบคุม UI = กลุ่มของชิ้นส่วน: เลย์เอาต์ (การจัดวางอินเทอร์เฟซ) หรือกลุ่มในคลังกลุ่มควบคุม
 *  - คลังกลุ่มควบคุม UI  = ชุดสำเร็จรูปที่ยังไม่แสดง จนกว่าจะ “เปิดใช้งาน” จากโหนดกราฟ (หรือตั้งให้เปิดตั้งแต่เริ่ม)
 *  - สถานะ: เปิด = แสดงและกดได้ · ซ่อน = มองไม่เห็นแต่ปุ่มลัดแป้นพิมพ์ยังใช้ได้ · ปิด = ไม่แสดงและไม่ทำงานเลย
 */
(() => {
  'use strict';
  const IDX0 = 1073741825;                         // ดัชนีเริ่มต้น (รูปแบบเดียวกับเครื่องมือสร้างเกม)
  const ASPECTS = { '16:9': [1600, 900], '4:3': [1200, 900], '21:9': [2100, 900], '9:16': [900, 1600] };
  const ANCHORS = [['tl', 'บนซ้าย', 0, 0], ['t', 'บนกลาง', 0.5, 0], ['tr', 'บนขวา', 1, 0], ['l', 'ซ้ายกลาง', 0, 0.5], ['c', 'กึ่งกลาง', 0.5, 0.5], ['r', 'ขวากลาง', 1, 0.5], ['bl', 'ล่างซ้าย', 0, 1], ['b', 'ล่างกลาง', 0.5, 1], ['br', 'ล่างขวา', 1, 1]];
  const STATES = [['on', 'สถานะของกลุ่มควบคุม UI_เปิด'], ['off', 'สถานะของกลุ่มควบคุม UI_ปิด'], ['hide', 'สถานะของกลุ่มควบคุม UI_ซ่อน']];
  const STATE_SHORT = { on: 'เปิด', off: 'ปิด', hide: 'ซ่อน' };
  const KINDS = {
    text: { name: 'กล่องข้อความ', icon: 'T', w: 360, h: 90, def: { text: 'ข้อความ', size: 20, color: '#FFFFFF', alpha: 100, bg: '#FFFFFF', bgA: 0, outline: true, oc: '#333333', oa: 20, ha: 'left', va: 'top', auto: false } },
    button: { name: 'ปุ่ม', icon: '◉', w: 220, h: 64, def: { text: 'ปุ่ม', size: 18, color: '#FFFFFF', alpha: 100, bg: '#2B2B33', bgA: 92, outline: true, oc: '#FFFFFF', oa: 18, radius: 32, key: '', ha: 'center', va: 'middle' } },
    bar: { name: 'แถบความคืบหน้า', icon: '▬', w: 420, h: 22, def: { value: 60, max: 100, fill: '#8FD14F', bg: '#000000', bgA: 55, radius: 11, showText: true, size: 13, color: '#FFFFFF', alpha: 100 } },
    icon: { name: 'ไอคอน / รูปภาพ', icon: '♪', w: 110, h: 110, def: { text: '♪', src: '', size: 56, color: '#FFFFFF', alpha: 100, bg: '#000000', bgA: 0, radius: 55, outline: false, oc: '#FFFFFF', oa: 30 } },
    panel: { name: 'แผงพื้นหลัง', icon: '▢', w: 520, h: 300, def: { bg: '#000000', bgA: 45, radius: 14, outline: true, oc: '#FFFFFF', oa: 12 } },
    // องค์ประกอบรับค่า: ผู้ใช้ลาก/กดบนจอ → โหนด “เมื่อค่าบนจอ UI เปลี่ยน” · อ่านค่าตลอดเวลาด้วยโหนด “รับค่าจากจอ UI”
    slider: { name: 'แถบเลื่อน', icon: '⊶', w: 460, h: 64, def: { text: 'ความถี่', value: 440, min: 100, max: 1000, step: 1, unit: 'Hz', fill: '#7CC4FF', bg: '#000000', bgA: 45, knob: '#FFFFFF', size: 15, color: '#FFFFFF', alpha: 100, showText: true, radius: 12, dec: 0 } },
    toggle: { name: 'สวิตช์เปิด–ปิด', icon: '⏻', w: 260, h: 60, def: { text: 'เปิดเสียง', value: 0, on: '#8FD14F', off: '#3A3A44', size: 16, color: '#FFFFFF', alpha: 100, bg: '#000000', bgA: 35, radius: 30, key: '' } },
  };
  const INPUT = { slider: true, toggle: true };
  const snapV = (c, v) => { const st = +c.step > 0 ? +c.step : 0, lo = +c.min || 0, hi = +c.max; v = clamp(+v || 0, Math.min(lo, hi), Math.max(lo, hi)); return st ? +(Math.round((v - lo) / st) * st + lo).toFixed(6) : v; };
  // ค่าปัจจุบันของชิ้น (ค่าขณะทำงานก่อน ไม่มีจึงใช้ค่าที่ออกแบบไว้)
  const valueOf = (c, rt) => { const v = rt && rt.val[c.idx] != null ? rt.val[c.idx] : c.value; return c.kind === 'toggle' ? (+v ? 1 : 0) : c.kind === 'slider' ? snapV(c, v) : +v || 0; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const rgba = (hex, a) => { const h = String(hex || '#000000').replace('#', '').padEnd(6, '0'); const n = parseInt(h.slice(0, 6), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${clamp(+a, 0, 100) / 100})`; };

  /* ---------------- ข้อมูล ---------------- */
  function makeCtrl(doc, kind, extra) {
    const K = KINDS[kind] || KINDS.text;
    const n = (all(doc).filter((c) => c.kind === kind).length || 0) + 1;
    return { idx: doc.next++, kind, name: K.name + '_' + n, ax: 0.5, ay: 0.5, x: 0, y: 0, w: K.w, h: K.h, show: true, state0: 'on', ...clone(K.def), ...(extra || {}) };
  }
  function blankDoc() {
    const d = { app: 'SoundNode', kind: 'ui', v: 1, aspect: '16:9', bg: 'scene', next: IDX0, layouts: [], lib: [], cur: null };
    const L = { idx: d.next++, name: 'เลย์เอาต์ค่าเริ่มต้น', items: [], uses: [] };
    d.layouts.push(L); d.cur = L.idx;
    // ตัวอย่างเริ่มต้น: หัวเรื่อง · ปุ่มเล่นเสียง (แป้น E) · แถบระดับเสียง · กลุ่ม “แผงผลการทดลอง” ในคลัง (ยังไม่เปิด)
    L.items.push(makeCtrl(d, 'text', { name: 'หัวเรื่อง', ax: 0.5, ay: 0, x: 0, y: 60, w: 640, h: 64, text: 'ห้องแล็บเสียง', size: 30, ha: 'center', va: 'middle', outline: false }));
    L.items.push(makeCtrl(d, 'button', { name: 'ปุ่มเล่นเสียง', ax: 0.5, ay: 1, x: -130, y: -90, text: '▶ เล่นเสียง', key: 'E' }));
    L.items.push(makeCtrl(d, 'button', { name: 'ปุ่มหยุด', ax: 0.5, ay: 1, x: 130, y: -90, text: '■ หยุด', key: 'Q' }));
    L.items.push(makeCtrl(d, 'bar', { name: 'แถบระดับเสียง', ax: 0, ay: 0, x: 250, y: 50, w: 400, value: 40 }));
    const G = { idx: d.next++, name: 'แผงผลการทดลอง', controls: [] };
    G.controls.push(makeCtrl(d, 'panel', { name: 'พื้นแผง', ax: 1, ay: 0.5, x: -230, y: 0, w: 380, h: 240 }));
    G.controls.push(makeCtrl(d, 'text', { name: 'ผลลัพธ์', ax: 1, ay: 0.5, x: -230, y: -30, w: 340, h: 90, text: 'ความถี่ที่วัดได้\n— Hz', size: 22, ha: 'center', va: 'middle', outline: false }));
    G.controls.push(makeCtrl(d, 'button', { name: 'ปุ่มปิดแผง', ax: 1, ay: 0.5, x: -230, y: 75, w: 160, h: 48, text: 'ปิดแผง', key: 'X' }));
    d.lib.push(G);
    L.uses.push({ idx: G.idx, on: false });
    return d;
  }
  function normDoc(d) {
    if (!d || d.kind !== 'ui') return blankDoc();
    d.layouts = Array.isArray(d.layouts) && d.layouts.length ? d.layouts : blankDoc().layouts;
    d.lib = Array.isArray(d.lib) ? d.lib : [];
    d.layouts.forEach((L) => { L.items = L.items || []; L.uses = L.uses || []; });
    d.lib.forEach((g) => { g.controls = g.controls || []; });
    // ชิ้นส่วนที่ระบุค่ามาไม่ครบ (เช่น จอ UI ของการทดลองสำเร็จรูป) → เติมค่าเริ่มต้นของชนิดนั้น
    all(d).forEach((c) => {
      const K = KINDS[c.kind]; if (!K) { c.kind = 'text'; return; }
      const base = { ax: 0.5, ay: 0.5, x: 0, y: 0, w: K.w, h: K.h, show: true, state0: 'on', ...K.def };
      for (const k in base) if (c[k] === undefined) c[k] = clone(base[k]);
    });
    if (!ASPECTS[d.aspect]) d.aspect = '16:9';
    let mx = IDX0 - 1; allIdx(d).forEach((i) => { mx = Math.max(mx, i); });
    d.next = Math.max(+d.next || IDX0, mx + 1);
    if (!d.layouts.some((L) => L.idx === d.cur)) d.cur = d.layouts[0].idx;
    return d;
  }
  const all = (d) => [...d.layouts.flatMap((L) => L.items), ...d.lib.flatMap((g) => g.controls)];
  const allIdx = (d) => [...d.layouts.map((L) => L.idx), ...d.lib.map((g) => g.idx), ...all(d).map((c) => c.idx)];
  // หาเจ้าของ: { c, set (เลย์เอาต์หรือกลุ่มในคลัง), lib: true/false }
  function find(d, idx) {
    idx = +idx;
    for (const L of d.layouts) { if (L.idx === idx) return { set: L, layout: true }; for (const c of L.items) if (c.idx === idx) return { c, set: L, layout: true }; }
    for (const g of d.lib) { if (g.idx === idx) return { set: g, lib: true }; for (const c of g.controls) if (c.idx === idx) return { c, set: g, lib: true }; }
    return null;
  }
  // รายการตัวเลือกสำหรับโหนดกราฟ: what = 'ctrl' (ชิ้นส่วน) · 'lib' (กลุ่มในคลัง) · 'any' (ทุกอย่าง)
  function choices(d, what) {
    if (!d) return [];
    if (what === 'layout') return d.layouts.map((L) => [L.idx, `▣ ${L.name}${L.idx === d.cur ? ' (เริ่มต้น)' : ''}`]);
    if (what === 'input') return all(d).filter((c) => INPUT[c.kind]).map((c) => { const f = find(d, c.idx); return [c.idx, `${KINDS[c.kind].icon} ${c.name} · ${f.set.name}`]; });
    const out = [];
    if (what !== 'lib') d.layouts.forEach((L) => {
      if (what === 'any') out.push([L.idx, `▣ ${L.name} (เลย์เอาต์)`]);
      L.items.forEach((c) => out.push([c.idx, `${KINDS[c.kind].icon} ${c.name} · ${L.name}`]));
    });
    d.lib.forEach((g) => {
      if (what !== 'ctrl') out.push([g.idx, `▤ ${g.name} (คลังกลุ่มควบคุม)`]);
      if (what !== 'lib') g.controls.forEach((c) => out.push([c.idx, `${KINDS[c.kind].icon} ${c.name} · ${g.name}`]));
    });
    return out;
  }

  /* ---------------- สถานะขณะทำงาน ---------------- */
  // rt = { layout, st: {ดัชนี: on/off/hide}, act: {ดัชนีกลุ่มในคลัง: true/false}, txt: {}, val: {} }
  function initRt(d, layout) {
    const rt = { layout: layout || d.cur, st: {}, act: {}, txt: {}, val: {} };
    return syncRt(d, rt);
  }
  function syncRt(d, rt) {
    if (!d.layouts.some((L) => L.idx === rt.layout)) rt.layout = d.cur;
    const L = d.layouts.find((x) => x.idx === rt.layout);
    all(d).forEach((c) => { if (!(c.idx in rt.st)) rt.st[c.idx] = c.show === false ? 'hide' : c.state0 || 'on'; });
    d.lib.forEach((g) => {
      if (!(g.idx in rt.st)) rt.st[g.idx] = 'on';
      if (!(g.idx in rt.act)) { const u = L && L.uses.find((x) => x.idx === g.idx); rt.act[g.idx] = !!(u && u.on); }
    });
    d.layouts.forEach((x) => { if (!(x.idx in rt.st)) rt.st[x.idx] = 'on'; });
    return rt;
  }
  // ชิ้นส่วนที่อยู่บนจอตอนนี้ (พร้อมสถานะจริงหลังรวมกับสถานะของชุด)
  function liveList(d, rt) {
    const out = [], L = d.layouts.find((x) => x.idx === rt.layout) || d.layouts[0];
    const eff = (set, c) => { const a = rt.st[set.idx] || 'on', b = rt.st[c.idx] || 'on'; return a === 'off' || b === 'off' ? 'off' : a === 'hide' || b === 'hide' ? 'hide' : 'on'; };
    if (L) L.items.forEach((c) => out.push({ c, set: L, st: eff(L, c) }));
    d.lib.forEach((g) => { if (rt.act[g.idx]) g.controls.forEach((c) => out.push({ c, set: g, st: eff(g, c) })); });
    return out;
  }

  /* ---------------- วาด ---------------- */
  const SCENES = { scene: 'ฉากตัวอย่าง', dark: 'พื้นมืด', grid: 'ตาราง', none: 'โปร่งใส' };
  function sceneCss(bg) {
    if (bg === 'none') return 'transparent';
    if (bg === 'dark') return '#141418';
    if (bg === 'grid') return 'linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px) 0 0/40px 40px, linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px) 0 0/40px 40px, #1b1b20';
    return 'radial-gradient(ellipse at 30% 20%, rgba(83,140,170,.55), transparent 60%), radial-gradient(ellipse at 80% 90%, rgba(167,120,60,.45), transparent 55%), linear-gradient(180deg, #23364a 0%, #2d4a52 45%, #6b6347 75%, #8d7b55 100%)';
  }
  // ตำแหน่งบนจอ (หน่วยพิกเซลของจอจำลอง) — จุดยึด (ax, ay) + ระยะจากจุดยึดถึงกึ่งกลาง (x, y)
  const boxOf = (c, W, H) => ({ l: c.ax * W + c.x - c.w / 2, t: c.ay * H + c.y - c.h / 2, w: c.w, h: c.h });
  function paint(elm, c, extra) {
    const K = c.kind, s = elm.style;
    elm.className = 'uic k-' + K + (extra ? ' ' + extra : '');
    s.borderRadius = (c.radius || 0) + 'px';
    s.background = c.bgA ? rgba(c.bg, c.bgA) : 'transparent';
    s.boxShadow = c.outline ? `inset 0 0 0 2px ${rgba(c.oc, c.oa)}` : 'none';
    s.color = rgba(c.color || '#FFFFFF', c.alpha == null ? 100 : c.alpha);
    s.fontSize = (c.size || 16) + 'px';
    s.justifyContent = c.ha === 'center' ? 'center' : c.ha === 'right' ? 'flex-end' : 'flex-start';
    s.alignItems = c.va === 'middle' ? 'center' : c.va === 'bottom' ? 'flex-end' : 'flex-start';
    s.textAlign = c.ha || 'left';
    elm.innerHTML = '';
    if (K === 'bar') {
      const v = clamp(+(c._val ?? c.value) || 0, 0, +c.max || 100), pct = (v / (+c.max || 100)) * 100;
      elm.innerHTML = `<i class="fill" style="width:${pct}%;background:${c.fill};border-radius:${c.radius || 0}px"></i>` + (c.showText ? `<span class="bt">${+v.toFixed(1)} / ${+c.max}</span>` : '');
    } else if (K === 'icon') {
      if (c.src) { const im = document.createElement('img'); im.src = c.src; im.alt = c.name; im.draggable = false; elm.appendChild(im); }
      else { const sp = document.createElement('span'); sp.className = 'tx'; sp.textContent = c._txt ?? c.text; elm.appendChild(sp); }
      elm.style.justifyContent = 'center'; elm.style.alignItems = 'center';
    } else if (K === 'slider') {
      const lo = +c.min || 0, hi = +c.max, v = snapV(c, c._val ?? c.value), pct = hi !== lo ? ((v - lo) / (hi - lo)) * 100 : 0;
      const vt = Number(v).toFixed(clamp(+c.dec || 0, 0, 6));
      s.flexDirection = 'column'; s.justifyContent = 'center'; s.alignItems = 'stretch'; s.gap = '6px';
      elm.innerHTML = `<div class="slh"><span class="tx"></span>${c.showText ? `<b class="slv"></b>` : ''}</div><div class="sltr" style="background:${rgba('#FFFFFF', 18)}"><i class="slf" style="width:${pct}%;background:${c.fill}"></i><i class="slk" style="left:${pct}%;background:${c.knob}"></i></div>`;
      elm.querySelector('.tx').textContent = c._txt ?? c.text ?? '';
      const vb = elm.querySelector('.slv'); if (vb) vb.textContent = vt + (c.unit ? ' ' + c.unit : '');
    } else if (K === 'toggle') {
      const on = +(c._val ?? c.value) ? 1 : 0;
      s.justifyContent = 'space-between'; s.alignItems = 'center'; s.gap = '10px';
      elm.innerHTML = `<span class="tx"></span><i class="tgsw${on ? ' on' : ''}" style="background:${on ? c.on : c.off}"><i></i></i>`;
      elm.querySelector('.tx').textContent = c._txt ?? c.text ?? '';
      if (c.key) { const k = document.createElement('kbd'); k.textContent = c.key; elm.appendChild(k); }
    } else if (K !== 'panel') {
      const sp = document.createElement('span'); sp.className = 'tx'; sp.textContent = c._txt ?? c.text ?? '';
      if (c.auto) { const len = Math.max(1, String(sp.textContent).length); s.fontSize = clamp(Math.min(c.h * 0.6, (c.w / len) * 1.7), 8, c.size || 40) + 'px'; }
      elm.appendChild(sp);
      if (K === 'button' && c.key) { const k = document.createElement('kbd'); k.textContent = c.key; elm.appendChild(k); }
    }
  }

  /* จอ UI ขณะทำงาน: วาดเลย์เอาต์ปัจจุบัน + กลุ่มในคลังที่เปิดใช้งาน · คลิกปุ่ม → onPress(ดัชนี) */
  function screen(host, opt) {
    const root = document.createElement('div'); root.className = 'uiscreen';
    const stage = document.createElement('div'); stage.className = 'uistage';
    root.appendChild(stage); host.appendChild(root);
    let doc = null, rt = null, W = 1600, H = 900;
    const fit = () => {
      const r = host.getBoundingClientRect(); if (!r.width || !r.height) return;
      const k = Math.min(r.width / W, r.height / H);
      stage.style.width = W + 'px'; stage.style.height = H + 'px';
      stage.style.transform = `translate(${(r.width - W * k) / 2}px, ${(r.height - H * k) / 2}px) scale(${k})`;
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null; if (ro) ro.observe(host);
    let drag = null, pend = false;                  // กำลังลากแถบเลื่อน → เลื่อนการวาดใหม่ไว้จนปล่อย (ไม่ให้หลุดการลาก)
    function update(d, r) {
      if (drag) { doc = d; rt = r; pend = true; return; }
      doc = d; rt = r; if (!doc || !rt) { stage.innerHTML = '<div class="uinone">ยังไม่มีไฟล์ “การจัดการ กลุ่มควบคุม UI” — กด + ที่แถบแท็บด้านบน</div>'; return; }
      [W, H] = ASPECTS[doc.aspect] || ASPECTS['16:9'];
      stage.style.background = sceneCss(doc.bg);
      stage.innerHTML = '';
      liveList(doc, rt).forEach(({ c, set, st }) => {
        if (st !== 'on') return;
        const b = boxOf(c, W, H), e = document.createElement('div');
        const cc = { ...c, _txt: rt.txt[c.idx], _val: rt.val[c.idx] };
        paint(e, cc, c.kind === 'button' ? 'press' : '');
        Object.assign(e.style, { left: b.l + 'px', top: b.t + 'px', width: b.w + 'px', height: b.h + 'px' });
        if (!opt.plain) e.title = `${c.name} · ดัชนี ${c.idx}`;   // แอปที่ส่งออก: ไม่โชว์ชื่อ/ดัชนี
        if (c.kind === 'button') e.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); ev.preventDefault(); flash(c.idx); opt.onPress && opt.onPress(c.idx, set.idx); });
        if (c.kind === 'toggle') { e.classList.add('press'); e.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); ev.preventDefault(); const v = valueOf(c, rt) ? 0 : 1; rt.val[c.idx] = v; paint(e, { ...cc, _val: v }, 'press'); opt.onInput && opt.onInput(c.idx, set.idx, v, true); }); }
        if (c.kind === 'slider') {
          e.classList.add('drag');
          const at = (ev) => { const tr = e.querySelector('.sltr').getBoundingClientRect(); return snapV(c, (+c.min || 0) + clamp((ev.clientX - tr.left) / (tr.width || 1), 0, 1) * ((+c.max) - (+c.min || 0))); };
          const set1 = (v, fin) => { if (rt.val[c.idx] === v && !fin) return; rt.val[c.idx] = v; paint(e, { ...cc, _txt: rt.txt[c.idx], _val: v }, 'drag'); opt.onInput && opt.onInput(c.idx, set.idx, v, fin); };
          e.addEventListener('pointerdown', (ev) => {
            ev.stopPropagation(); ev.preventDefault(); e.setPointerCapture(ev.pointerId); drag = c.idx; set1(at(ev), false);
            const mv = (e2) => set1(at(e2), false);
            const up = (e2) => { e.removeEventListener('pointermove', mv); e.removeEventListener('pointerup', up); e.removeEventListener('pointercancel', up); drag = null; set1(at(e2), true); if (pend) { pend = false; update(doc, rt); } };
            e.addEventListener('pointermove', mv); e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
          });
        }
        e.dataset.idx = c.idx;
        stage.appendChild(e);
      });
      fit();
    }
    function flash(idx) { const e = stage.querySelector(`[data-idx="${idx}"]`); if (e) { e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); } }
    return { el: root, update, flash, fit, destroy() { if (ro) ro.disconnect(); root.remove(); } };
  }

  // ปุ่ม + บนแถบแท็บ: เลือกชนิดไฟล์ที่จะสร้าง
  function newFileMenu(btn, SH) {
    const doc = btn.ownerDocument, old = doc.querySelector('.ftmenu'); if (old) { old.remove(); return; }
    const m = doc.createElement('div'); m.className = 'ftmenu';
    m.innerHTML = `<button data-k="graph"><i class="g"></i><span><b>ไฟล์กราฟใหม่</b><em>โหนดกราฟเสียงและลอจิก</em></span></button>
      <button data-k="board"><i class="b"></i><span><b>ควบคุมบอร์ด</b><em>ขาของ Arduino / ESP32 — คู่กับไฟล์เสียง คุยกันด้วยสัญญาณ</em></span></button>
      <button data-k="ui"><i class="u"></i><span><b>การจัดการ กลุ่มควบคุม UI</b><em>ออกแบบหน้าจอ ปุ่ม ข้อความ แถบ — ควบคุมด้วยโหนด</em></span></button>`;
    const r = btn.getBoundingClientRect();
    Object.assign(m.style, { left: Math.max(6, Math.min(r.left, doc.documentElement.clientWidth - 290)) + 'px', top: r.bottom + 6 + 'px' });
    doc.body.appendChild(m);
    const close = (e) => { if (e && m.contains(e.target)) return; m.remove(); doc.removeEventListener('pointerdown', close, true); };
    setTimeout(() => doc.addEventListener('pointerdown', close, true), 0);
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; close();
      if (!SH) return;
      if (b.dataset.k === 'ui') SH.newUiDoc(); else if (b.dataset.k === 'board') SH.newDoc(null, null, 'board'); else SH.newDoc();
    });
  }

  window.SN_UI = { IDX0, ASPECTS, ANCHORS, STATES, STATE_SHORT, KINDS, INPUT, valueOf, snapV, SCENES, clamp, clone, rgba, makeCtrl, blankDoc, normDoc, all, find, choices, initRt, syncRt, liveList, sceneCss, boxOf, paint, screen, newFileMenu };
})();
