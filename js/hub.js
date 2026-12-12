/* SoundNode — เมนู ☰ และหน้าต่างจัดการของโปรเจกต์
 * ทำงานที่ตัวจัดการแท็บ (หน้าหลัก) ซ้อนอยู่เหนือกรอบของทุกแท็บ จึงใช้ได้ทั้งไฟล์กราฟ ไฟล์ UI และตัวจัดการจุดเชื่อม
 *   สัญญาณของโปรเจกต์ · คลังจุดเชื่อมต่อ (จุดเชื่อมผสม + โฟลเดอร์) · นำเข้า/ส่งออกเฉพาะรายการ
 * ในกรอบของแท็บ: ผูกปุ่ม ☰ เข้ากับเมนูของหน้าหลักเท่านั้น
 */
(() => {
  'use strict';
  if (!window.SN_IS_SHELL) {
    const b = document.querySelector('#hubBtn'); if (!b) return;
    let hub = null; try { hub = () => window.parent !== window && window.parent.SN_HUB; hub(); } catch (e) { hub = () => null; }
    b.addEventListener('click', () => { const H = hub(); if (H) H.menu(b.getBoundingClientRect()); });
    return;
  }

  const HELP_URL = 'https://www.youtube.com/@namGameShow', AUTHOR_URL = 'https://mizoru-portfolio.web.app/';
  const SH = window.SN_SHELL, F = window.SN_FILE, MC = window.SN_MACRO, DEFS = window.SN_DEFS, CATS = window.SN_CATS;
  const SIGT = window.SN_SIGTYPES || [['any', 'ค่าใดก็ได้']];
  const UNCAT = MC.UNCAT;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const typeName = (t) => (SIGT.find((x) => x[0] === t) || ['', t])[1];
  const toast = (m) => { const a = SH.current().app; if (a && a.toast) a.toast(m); };
  const uniq = (base, has) => { let k = 1; while (has(base + k)) k++; return base + k; };
  const isSig = (n) => n.type === 'signal' || n.type === 'ev_signal';
  const nameOf = (n) => (n.params || n.p || {}).name;

  let ov = null, view = null;                         // ov = ชั้นทับ · view = { draw } ของหน้าต่างที่เปิดอยู่
  function close() {
    if (ov) { const a = document.activeElement; if (a && a.blur && ov.contains(a)) a.blur(); }   // ค่าที่พิมพ์ค้าง → บันทึกก่อนปิด
    if (ov) ov.remove(); ov = view = null;
    const c = SH.current(); try { c.win.focus(); } catch (e) {}
  }
  function layer(cls) {
    if (ov) ov.remove();
    ov = el('div', 'hubov ' + cls); ov.tabIndex = -1;
    ov.addEventListener('pointerdown', (e) => { if (e.target === ov) close(); });
    ov.addEventListener('contextmenu', (e) => { if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault(); });
    ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    document.body.appendChild(ov); ov.focus();
    return ov;
  }

  /* ================= เมนู ☰ ================= */
  const ICON = {
    vars: '<text x="1.5" y="14.5" font-size="11" font-family="monospace" stroke="none" fill="currentColor">{x}</text>',
    sig: '<circle cx="5.5" cy="14.5" r="1.6" fill="currentColor"/><path d="M4 9.5 a6 6 0 0 1 6.5 6.5 M4 5 a10.5 10.5 0 0 1 11 11"/>',
    lib: '<circle cx="10" cy="5" r="2.2"/><circle cx="4.5" cy="15" r="2.2"/><circle cx="15.5" cy="15" r="2.2"/><path d="M9 7 L5.5 13 M11 7 L14.5 13 M7 15 H13"/>',
    io: '<path d="M6.5 13 V3 M3.5 6 L6.5 3 L9.5 6 M13.5 7 V17 M10.5 14 L13.5 17 L16.5 14"/>',
    save: '<path d="M4 4 H13 L16 7 V16 H4 Z M7 4 V8 H12 V4 M7 16 V12 H13 V16"/>',
    open: '<path d="M3 6 H8 L9.5 8 H17 V15.5 H3 Z"/>',
    help: '<circle cx="10" cy="10" r="7"/><path d="M8 8 a2 2 0 1 1 2.8 1.9 c-.6 .3 -.8 .6 -.8 1.3 M10 13.6 v.2"/>',
  };
  const svg = (k) => `<svg viewBox="0 0 20 20">${ICON[k]}</svg>`;
  async function saveProject(as) {
    try { const r = await SH.saveProject(as); if (r) toast('โปรเจกต์: ' + F.howText(r)); } catch (e) { toast('บันทึกโปรเจกต์ไม่สำเร็จ: ' + (e && e.message || e)); }
  }
  function menu(r) {
    const c = SH.current(), a = c.app || {}, ui = c.kind === 'ui', what = ui ? 'ไฟล์ UI' : c.kind === 'macro' ? 'จุดเชื่อมผสมนี้' : 'ไฟล์นี้';
    const box = layer('hubmenu'), m = el('div', 'hubm'); m.setAttribute('role', 'menu');
    m.style.left = Math.round(r.left) + 'px'; m.style.top = Math.round(r.bottom + 6) + 'px';
    const item = (icon, text, hint, fn, off) => {
      const b = el('button', '', `${icon ? svg(icon) : '<i></i>'}<span>${esc(text)}</span>${hint ? `<kbd>${hint}</kbd>` : ''}`);
      if (off) { b.disabled = true; b.title = off; }
      b.setAttribute('role', 'menuitem'); b.addEventListener('click', () => { close(); fn(); }); m.appendChild(b);
    };
    const link = (icon, text, url) => {
      const b = el('a', '', `${icon ? svg(icon) : '<i></i>'}<span>${esc(text)}</span><em>↗</em>`);
      b.href = url; b.target = '_blank'; b.rel = 'noopener'; b.setAttribute('role', 'menuitem'); b.addEventListener('click', () => setTimeout(close, 0)); m.appendChild(b);
    };
    const sep = () => m.appendChild(el('hr'));
    item('vars', 'การจัดการตัวแปร', 'V', () => a.showVars && a.showVars(true), ui && 'ตัวแปรเป็นของไฟล์กราฟแต่ละไฟล์ — สลับไปแท็บกราฟก่อน');
    item('sig', 'การจัดการสัญญาณของโปรเจกต์', '', () => open('signals'));
    item('lib', 'คลังจุดเชื่อมต่อ', '', () => open('lib'));
    item('io', 'นำเข้า / ส่งออกเฉพาะรายการ', '', () => open('io'));
    sep();
    item('open', 'เปิดไฟล์…', 'Ctrl+O', () => a.openPicker && a.openPicker());
    item('save', 'บันทึก' + what, 'Ctrl+S', () => a.exportFile && a.exportFile());
    item('', 'บันทึก' + what + 'เป็นไฟล์ใหม่…', '', () => a.exportFile && a.exportFile(true));
    item('save', 'บันทึกโปรเจกต์', ui ? '' : 'Ctrl+Shift+S', () => saveProject());
    item('', 'บันทึกโปรเจกต์เป็นไฟล์ใหม่…', '', () => saveProject(true));
    sep();
    link('help', 'ช่วยเหลือ (YouTube)', HELP_URL);
    link('', 'โดย น้ำ กรวิชญ์', AUTHOR_URL);
    m.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault();
      const L = [...m.querySelectorAll('button:not(:disabled), a')]; L[(L.indexOf(document.activeElement) + d + L.length) % L.length].focus();
    });
    box.appendChild(m); m.querySelector('button:not(:disabled)').focus({ focusVisible: false });
  }

  /* ---------- คลิกขวาที่แท็บไฟล์ ---------- */
  // สลับไปแท็บนี้ก่อน (โหลดถ้ายังไม่ได้เปิด) แล้วจึงสั่งงานตัวแก้ไขของแท็บนั้น
  function withApp(id, fn) {
    if (SH.current().id !== id) SH.switchTo(id);
    let k = 0; (function go() { const c = SH.current(); if (c.id !== id) return; if (c.app && c.app.exportFile && c.win.document.querySelector('.ftab.on .ftn')) fn(c); else if (k++ < 80) setTimeout(go, 50); })();
  }
  function tabMenu(id, x, y) {
    const d = SH.get(id); if (!d) return;
    const kind = d.kind || 'graph', box = layer('hubmenu'), m = el('div', 'hubm hubtab'); m.setAttribute('role', 'menu');
    m.appendChild(el('div', 'hubt', esc(d.name)));
    const item = (text, hint, fn, cls) => { const b = el('button', cls || '', `<i></i><span>${esc(text)}</span>${hint ? `<kbd>${hint}</kbd>` : ''}`); b.setAttribute('role', 'menuitem'); b.addEventListener('click', () => { close(); fn(); }); m.appendChild(b); };
    const sep = () => m.appendChild(el('hr'));
    if (kind !== 'ui') {                              // ติ๊ก = ชื่อที่กำหนดเองเสมอ · ไม่ติ๊ก = ชื่อต้นฉบับ
      const b = el('button', 'hubck', '<i></i><span>แสดงชื่อที่กำหนดเองของโหนดกราฟเสมอ</span>');
      b.setAttribute('role', 'menuitemcheckbox'); b.title = 'ไม่ติ๊ก = แสดงชื่อต้นฉบับของโหนด (ชื่อที่ตั้งไว้ไม่หาย)';
      const paint = () => { const on = !SH.get(id).orig; b.setAttribute('aria-checked', on); b.firstChild.textContent = on ? '✓' : ''; };
      b.addEventListener('click', () => { SH.setOrig(id, !SH.get(id).orig); paint(); }); paint(); m.appendChild(b); sep();
    }
    item('เปลี่ยนชื่อแท็บ', '', () => withApp(id, (c) => c.win.document.querySelector('.ftab.on .ftn').dispatchEvent(new c.win.MouseEvent('dblclick', { bubbles: true }))));
    if (kind === 'graph') item('ทำสำเนาเป็นแท็บใหม่', '', () => SH.duplicate(id));
    item('บันทึกไฟล์', 'Ctrl+S', () => withApp(id, (c) => c.app.exportFile()));
    item('บันทึกเป็นไฟล์ใหม่…', '', () => withApp(id, (c) => c.app.exportFile(true)));
    sep();
    item('ปิดแท็บ', '', () => SH.close(id));
    const others = SH.tabs().filter((t) => t.id !== id);
    if (others.length) item('ปิดแท็บอื่นทั้งหมด', '', () => { if (SH.current().id !== id) SH.switchTo(id); others.forEach((t) => SH.close(t.id)); }, 'red');
    box.appendChild(m);
    m.style.left = Math.max(6, Math.min(x, innerWidth - m.offsetWidth - 6)) + 'px'; m.style.top = Math.max(6, Math.min(y, innerHeight - m.offsetHeight - 6)) + 'px';
  }

  /* ================= โครงหน้าต่าง ================= */
  function frame(cls, icon, title) {
    const box = layer('hubdim'), w = el('div', 'hubw ' + cls); w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', title);
    w.innerHTML = `<header>${svg(icon)}<b>${esc(title)}</b><button class="hx" title="ปิด (Esc)" aria-label="ปิด">×</button></header><div class="hbody"></div>`;
    w.querySelector('.hx').addEventListener('click', close);
    box.appendChild(w);
    return w.querySelector('.hbody');
  }
  const btn = (text, cls, fn, title) => { const b = el('button', 'hbtn ' + (cls || '')); b.textContent = text; if (title) b.title = title; b.addEventListener('click', fn); return b; };

  /* ================= การจัดการสัญญาณของโปรเจกต์ ================= */
  const sigS = { cur: null, q: '' };
  function viewSignals() {
    const body = frame('hsig', 'sig', 'การจัดการสัญญาณของโปรเจกต์');
    const L = el('div', 'hcol hl'), R = el('div', 'hcol hr');
    body.append(L, R);
    const find = el('input', 'hfind'); find.placeholder = 'ค้นหาสัญญาณ…'; find.value = sigS.q; find.spellcheck = false;
    const list = el('div', 'hlist');
    const add = btn('+ เพิ่มสัญญาณ', 'wide', () => {
      const all = SH.signals(), name = uniq('สัญญาณ', (n) => all.some((s) => s.name === n));
      sigS.cur = name; sigS.q = find.value = '';
      SH.setSignals([...all, { name, params: [{ name: 'ค่า', type: 'num' }] }]);
      const i = R.querySelector('.hname'); if (i) { i.focus(); i.select(); }
    });
    L.append(find, list, add);
    find.addEventListener('input', () => { sigS.q = find.value; drawList(); });
    let refs = [];
    const refOf = (name) => refs.map((g) => ({ ...g, s: g.nodes.filter((n) => n.type === 'signal' && nameOf(n) === name).length, r: g.nodes.filter((n) => n.type === 'ev_signal' && nameOf(n) === name).length })).filter((g) => g.s || g.r);
    function drawList() {
      const all = SH.signals(), q = sigS.q.trim().toLowerCase(); list.innerHTML = '';
      const show = all.filter((s) => !q || s.name.toLowerCase().includes(q));
      if (!show.length) list.appendChild(el('div', 'hempty', all.length ? 'ไม่พบสัญญาณที่ค้นหา' : 'ยังไม่มีสัญญาณในโปรเจกต์'));
      show.forEach((s) => {
        const b = el('button', 'hrow' + (s.name === sigS.cur ? ' on' : ''), `<span class="n">${esc(s.name)}</span><em>${s.params.length || ''}</em>`);
        b.title = s.params.map((p) => `${p.name} : ${typeName(p.type)}`).join('\n') || 'ไม่มีพารามิเตอร์';
        b.addEventListener('click', () => { sigS.cur = s.name; draw(); }); list.appendChild(b);
      });
    }
    function drawDetail() {
      const all = JSON.parse(JSON.stringify(SH.signals())), i = all.findIndex((s) => s.name === sigS.cur), s = all[i]; R.innerHTML = '';
      if (!s) { R.appendChild(el('div', 'hempty big', 'สัญญาณใช้ส่งข้อความจากโหนดหนึ่งไปอีกโหนดโดยไม่ต้องลากเส้น แม้อยู่คนละไฟล์<br>กด “+ เพิ่มสัญญาณ” แล้วใช้โหนด <b>ส่งสัญญาณ</b> และ <b>เมื่อได้รับสัญญาณ</b>')); return; }
      const put = (ren) => SH.setSignals(all, ren), use = refOf(s.name);
      const h = el('div', 'hhead'), nm = el('input', 'hname'); nm.value = s.name; nm.spellcheck = false; nm.setAttribute('aria-label', 'ชื่อสัญญาณ');
      nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') nm.blur(); });
      nm.addEventListener('change', () => {
        const v = nm.value.trim();
        if (!v || all.some((o, j) => j !== i && o.name === v)) { toast('ชื่อสัญญาณว่างหรือซ้ำ'); nm.value = s.name; return; }
        const old = s.name; s.name = v; sigS.cur = v; put({ [old]: v });
      });
      h.append(nm, btn('ทำสำเนา', '', () => { const name = uniq(s.name + ' ', (n) => all.some((x) => x.name === n)); all.splice(i + 1, 0, { name, params: s.params }); sigS.cur = name; put(); }),
        btn('ลบ', 'red', () => {
          const k = use.reduce((t, g) => t + g.s + g.r, 0);
          if (k && !confirm(`สัญญาณ “${s.name}” ใช้อยู่ ${k} โหนด ใน ${use.length} ไฟล์ — ลบเลยไหม?\n(โหนดจะยังอยู่ แต่ส่ง/รับไม่ได้จนกว่าจะเลือกสัญญาณใหม่)`)) return;
          all.splice(i, 1); sigS.cur = (all[Math.min(i, all.length - 1)] || {}).name || null; put();
        }));
      R.append(h, el('h5', '', 'พารามิเตอร์ที่ส่งไปด้วย'));
      const ps = el('div', 'hscroll');
      if (!s.params.length) ps.appendChild(el('div', 'hempty', 'ไม่มีพารามิเตอร์ — ส่งแค่ “เกิดขึ้นแล้ว”'));
      s.params.forEach((p, k) => {
        const r = el('div', 'hparam', `<i>${k + 1}</i>`), n = el('input'), t = el('select', 'dd', SIGT.map(([v, x]) => `<option value="${v}">${esc(x)}</option>`).join(''));
        n.value = p.name; n.spellcheck = false; t.value = p.type; n.setAttribute('aria-label', 'ชื่อพารามิเตอร์'); t.setAttribute('aria-label', 'ประเภทข้อมูล');
        n.addEventListener('keydown', (e) => { if (e.key === 'Enter') n.blur(); });
        n.addEventListener('change', () => { p.name = n.value.trim() || 'ค่า'; put(); }); t.addEventListener('change', () => { p.type = t.value; put(); });
        r.append(n, t, btn('×', 'ico', () => { s.params.splice(k, 1); put(); }, 'ลบพารามิเตอร์')); ps.appendChild(r);
      });
      const ap = btn('+ เพิ่มพารามิเตอร์', 'wide', () => { s.params.push({ name: uniq('ค่า', (x) => s.params.some((p) => p.name === x)), type: 'num' }); put(); });
      ap.disabled = s.params.length >= 8; if (ap.disabled) ap.title = 'สูงสุด 8 พารามิเตอร์';
      R.append(ps, ap, el('h5', '', 'ไฟล์ที่ใช้สัญญาณนี้'));
      const rf = el('div', 'hrefs');
      if (!use.length) rf.appendChild(el('div', 'hempty', 'ยังไม่มีโหนดใดใช้'));
      use.forEach((g) => { const b = el('button', 'hrow', `<span class="n">${g.macro ? '◈ ' : ''}${esc(g.name)}</span><em>${[g.s && 'ส่ง ' + g.s, g.r && 'รับ ' + g.r].filter(Boolean).join(' · ')}</em>`); b.title = 'ไปที่ไฟล์นี้'; b.addEventListener('click', () => { close(); if (g.macro) SH.openMacro(g.macro); else SH.switchTo(g.id); }); rf.appendChild(b); });
      R.appendChild(rf);
    }
    function draw() {
      refs = SH.graphs(); const all = SH.signals();
      if (!all.some((s) => s.name === sigS.cur)) sigS.cur = all[0] ? all[0].name : null;
      drawList(); drawDetail();
    }
    view = { draw }; draw();
  }

  /* ================= คลังจุดเชื่อมต่อ ================= */
  const libS = { cat: 'macro', sub: null, sel: null, q: '' };     // cat = หมวด · sub = กลุ่มย่อย/โฟลเดอร์ ('' = ไม่มีหมวดหมู่) · sel = รายการที่เลือก
  // โหนดมาตรฐาน: ดึงจากนิยามของแอป (ไม่รวมโหนดที่ซ่อน)
  const builtins = Object.entries(DEFS).filter(([k, d]) => !d.hidden && !/^mc_/.test(k)).map(([k, d]) => ({ key: k, d, cat: d.cat, sub: d.sub || 'ทั่วไป', name: d.title }));
  const asItem = (m) => ({ key: 'mc_' + m.uid, m, cat: 'macro', sub: m.cat || '', name: m.name });
  const portsHtml = (title, arr) => (arr.length ? `<h5>${title}</h5><ul>${arr.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  function viewLib() {
    const body = frame('hlib', 'lib', 'คลังจุดเชื่อมต่อ');
    const T = el('div', 'hcol htree'), L = el('div', 'hcol hmid'), R = el('div', 'hcol hr');
    body.append(T, L, R);
    const bar = el('div', 'hbar'), crumb = el('b'), find = el('input', 'hfind'); find.spellcheck = false; find.value = libS.q;
    const list = el('div', 'hlist'), acts = el('div', 'hacts');
    bar.append(crumb, find); L.append(bar, list, acts);
    find.addEventListener('input', () => { libS.q = find.value; drawList(); });
    let items = [], folders = [], graphs = [];
    const inMacro = () => libS.cat === 'macro';
    const go = (cat, sub) => { Object.assign(libS, { cat, sub, sel: null, q: '' }); find.value = ''; draw(); };
    const used = (uid) => graphs.map((g) => ({ ...g, k: g.nodes.filter((n) => n.type === 'mc_' + uid).length })).filter((g) => g.k);

    function newMacro() {
      const all = SH.macros(), name = (prompt('ชื่อจุดเชื่อมผสมใหม่', uniq('จุดเชื่อมผสม ', (n) => all.some((m) => m.name === n))) || '').trim(); if (!name) return;
      const m = MC.blank(name); if (libS.sub) m.cat = libS.sub;
      SH.setMacro(m); close(); SH.openMacro(m.uid);
    }
    function newFolder() {
      const name = (prompt('ชื่อโฟลเดอร์ใหม่', uniq('โฟลเดอร์ ', (n) => folders.includes(n))) || '').trim(); if (!name) return;
      if (!SH.addFolder(name)) { toast('มีโฟลเดอร์ชื่อนี้แล้ว'); return; }
      go('macro', name.slice(0, 40));
    }
    function removeMacro(m) {
      const u = used(m.uid), k = u.reduce((t, g) => t + g.k, 0);
      if (!confirm(`ลบจุดเชื่อมผสม “${m.name}” ออกจากโปรเจกต์ไหม?` + (k ? `\nใช้อยู่ ${k} โหนด ใน: ${u.map((g) => g.name).join(', ')}\nโหนดเหล่านั้นจะใช้งานไม่ได้` : '') + '\nการลบเลิกทำไม่ได้ (ส่งออกเก็บไว้ก่อนได้)')) return;
      libS.sel = null; SH.removeMacro(m.uid);
    }
    function copyMacro(m) {
      const all = SH.macros(), n = MC.norm({ ...m, uid: '', name: uniq(m.name + ' ', (x) => all.some((o) => o.name === x)) });
      libS.sel = 'mc_' + n.uid; SH.setMacro(n);
    }

    function drawTree() {
      T.innerHTML = '';
      const row = (icon, name, n, cat, sub, lv) => {
        const on = libS.cat === cat && libS.sub === sub, b = el('button', 'hrow lv' + lv + (on ? ' on' : ''), `${icon}<span class="n">${esc(name)}</span><em>${n}</em>`);
        b.addEventListener('click', () => go(cat, sub)); T.appendChild(b); return b;
      };
      const order = Object.keys(CATS).filter((c) => c !== 'macro' && items.some((i) => i.cat === c));
      ['macro', ...order].forEach((c) => {
        const mine = items.filter((i) => i.cat === c);
        row(`<i class="sw" style="--c:${CATS[c].color}"></i>`, CATS[c].name, mine.length, c, null, 0);
        if (libS.cat !== c) return;
        const subs = c === 'macro' ? ['', ...folders] : [...new Set(mine.map((i) => i.sub))];
        if (c !== 'macro' && subs.length < 2) return;
        subs.forEach((s) => row('<i class="fo"></i>', s || UNCAT, mine.filter((i) => i.sub === s).length, c, s, 1));
      });
    }
    function drawList() {
      const q = libS.q.trim().toLowerCase(), inCat = items.filter((i) => i.cat === libS.cat && (libS.sub == null || i.sub === libS.sub));
      const hit = q ? inCat.filter((i) => (i.name + ' ' + ((i.m || i.d).desc || '')).toLowerCase().includes(q)) : inCat;
      const where = libS.sub == null ? CATS[libS.cat].name : libS.sub || UNCAT;
      crumb.textContent = where; find.placeholder = `ค้นหาใน “${where}”`;
      list.innerHTML = '';
      if (!hit.length) list.appendChild(el('div', 'hempty big', q ? 'ไม่พบรายการที่ค้นหา' : inMacro() ? 'ยังไม่มีจุดเชื่อมผสมที่นี่<br>กด “+ สร้างจุดเชื่อมผสม” หรือเลือกหลายโหนดในกราฟแล้วคลิกขวา → รวมเป็นจุดเชื่อมผสม' : 'ว่าง'));
      hit.forEach((i) => {
        const u = i.m ? used(i.m.uid).reduce((t, g) => t + g.k, 0) : 0;
        const b = el('button', 'hrow' + (libS.sel === i.key ? ' on' : ''), `<i class="sw" style="--c:${CATS[i.cat].color}"></i><span class="n">${esc(i.name)}</span><span class="k">${esc(i.m ? (libS.sub == null ? i.sub || UNCAT : '') : i.sub)}</span><em>${u ? 'ใช้ ' + u : ''}</em>`);
        b.addEventListener('click', () => { libS.sel = i.key; drawList(); drawDetail(); });
        if (i.m) { b.title = 'ดับเบิลคลิกเพื่อเปิดแก้ไขในแท็บ'; b.addEventListener('dblclick', () => { close(); SH.openMacro(i.m.uid); }); }
        list.appendChild(b);
      });
      acts.innerHTML = '';
      if (!inMacro()) return;
      acts.append(btn('+ สร้างจุดเชื่อมผสม', 'pri', newMacro, 'สร้างแล้วเปิดเป็นแท็บใหม่'), btn('+ โฟลเดอร์', '', newFolder), btn('นำเข้า…', '', () => pickImport()));
      if (libS.sub) {
        const f = libS.sub;
        acts.append(btn('เปลี่ยนชื่อโฟลเดอร์', '', () => { const n = (prompt('ชื่อโฟลเดอร์', f) || '').trim(); if (!n || n === f) return; if (folders.includes(n) && !confirm(`มีโฟลเดอร์ “${n}” อยู่แล้ว — รวมเข้าด้วยกันไหม?`)) return; libS.sub = n.slice(0, 40); SH.moveFolder(f, n); draw(); }),
          btn('ลบโฟลเดอร์', 'red', () => { if (inCat.length && !confirm(`ลบโฟลเดอร์ “${f}” ไหม?\nจุดเชื่อมผสม ${inCat.length} ตัวข้างในจะย้ายไป “${UNCAT}” (ไม่ถูกลบ)`)) return; libS.sub = ''; SH.moveFolder(f, ''); draw(); }));
      }
    }
    function addToGraph(i) {
      const c = SH.current(), a = c.app, w = c.win;
      if (!a || !a.addNode) { toast('สลับไปแท็บกราฟก่อน แล้วค่อยเพิ่มโหนด'); return; }
      if (i.m && c.kind === 'macro' && w.SN_MACRO.uses(i.m.uid, c.mid)) { toast('เพิ่มไม่ได้ — จุดเชื่อมผสมจะวนเรียกตัวเอง'); return; }
      const cv = w.document.querySelector('#canvas').getBoundingClientRect(), v = a.state.view;
      const n = a.addNode(i.key, (cv.width / 2 - v.x) / v.k - 105, (cv.height / 2 - v.y) / v.k - 40);
      close(); if (n) a.setSelection([n.id]);
    }
    function drawDetail() {
      const i = items.find((x) => x.key === libS.sel); R.innerHTML = '';
      if (!i) { R.appendChild(el('div', 'hempty big', 'เลือกรายการเพื่อดูรายละเอียด')); return; }
      const canAdd = (SH.current().kind || 'graph') !== 'ui';
      const add = btn('เพิ่มลงกราฟ', i.m ? '' : 'pri', () => addToGraph(i)); if (!canAdd) { add.disabled = true; add.title = 'สลับไปแท็บกราฟก่อน'; }
      if (!i.m) {
        const d = i.d, lab = (p) => esc(p.label || p.key), X = d.exec || {};
        R.append(el('div', 'hcard', `<i class="sw" style="--c:${CATS[i.cat].color}"></i><b>${esc(i.name)}</b><small>${esc(CATS[i.cat].name)} › ${esc(i.sub)}</small>`), el('p', '', esc(d.desc || '')), add,
          el('div', 'hports', portsHtml('อินพุต', [...(X.in || X.ins ? ['▶ ดำเนินการ'] : []), ...(d.inputs || []).map((x) => '● ' + esc(x)), ...(d.params || []).filter((p) => p.port).map((p) => '◆ ' + lab(p))])
            + portsHtml('เอาต์พุต', [...(X.outs || []).map((x) => '▶ ' + esc(x || 'ต่อไป')), ...(d.outputs || []).map((x) => '● ' + esc(x)), ...(d.vouts || []).map((x) => '◆ ' + esc(x))])));
        return;
      }
      const m = i.m, put = (o) => SH.setMacro({ ...SH.macro(m.uid), ...o });
      const field = (label, input) => { const l = el('label', 'hfield', `<span>${label}</span>`); l.appendChild(input); R.appendChild(l); return input; };
      const nm = el('input'); nm.value = m.name; nm.maxLength = 60; nm.spellcheck = false;
      field('ชื่อ', nm).addEventListener('change', () => { const v = nm.value.trim(); if (v) put({ name: v }); else nm.value = m.name; });
      nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') nm.blur(); });
      const fs = el('select', 'dd', ['', ...folders].map((f) => `<option value="${esc(f)}">${esc(f || UNCAT)}</option>`).join('')); fs.value = m.cat || '';
      field('โฟลเดอร์', fs).addEventListener('change', () => { if (libS.sub != null) libS.sub = fs.value; put({ cat: fs.value }); });
      const ds = el('textarea'); ds.rows = 3; ds.maxLength = 400; ds.value = m.desc || ''; field('คำอธิบาย', ds).addEventListener('change', () => put({ desc: ds.value.trim() }));
      const g = el('div', 'hgrid'); g.append(btn('เปิดแก้ไขในแท็บ', 'pri', () => { close(); SH.openMacro(m.uid); }), add, btn('ทำสำเนา', '', () => copyMacro(m)), btn('ส่งออก…', '', () => exportSel({ files: [], macros: [m.uid], signals: [] }, m.name)), btn('ลบออก', 'red', () => removeMacro(m)));
      R.appendChild(g);
      const io = (p) => `◆ ${esc(p.name || 'ค่า')} <small>${esc(typeName(p.type))}</small>`;
      R.appendChild(el('div', 'hports', portsHtml('อินพุต', [...(m.xin ? ['▶ ดำเนินการ'] : []), ...m.ains.map((p) => '● ' + esc(p.name)), ...m.ins.map(io)])
        + portsHtml('เอาต์พุต', [...m.xouts.map((p) => '▶ ' + esc(p.name || 'ต่อไป')), ...m.aouts.map((p) => '● ' + esc(p.name)), ...m.outs.map(io)])
        + portsHtml('ใช้อยู่ใน', used(m.uid).map((x) => `${esc(x.name)} <small>${x.k} โหนด</small>`))));
    }
    function draw() {
      folders = SH.folders(); graphs = SH.graphs();
      items = [...SH.macros().map((m) => asItem(MC.norm(m))), ...builtins];
      if (libS.cat === 'macro' && libS.sub && !folders.includes(libS.sub)) libS.sub = null;
      drawTree(); drawList(); drawDetail();
    }
    view = { draw }; draw();
  }

  /* ================= นำเข้า / ส่งออกเฉพาะรายการ ================= */
  async function exportSel(sel, name) {
    try { const r = await F.saveTo((fn) => SH.buildPack(sel, fn ? F.baseOf(fn) : name), 'pack', name, null); if (r) toast('ส่งออกเป็น ' + r.name + ' แล้ว'); }
    catch (e) { toast('ส่งออกไม่สำเร็จ: ' + (e && e.message || e)); }
  }
  // รายการติ๊กเลือกแบบแบ่งกลุ่ม · groups = [{ key, title, icon, rows: [{ v, name, note, on }] }] → คืนฟังก์ชันอ่านค่าที่เลือก
  function checklist(box, groups, onChange) {
    const read = () => { const o = {}; groups.forEach((g) => { o[g.key] = (o[g.key] || []).concat(g.rows.filter((r) => r.on).map((r) => r.v)); }); return o; };
    groups.filter((g) => g.rows.length).forEach((g) => {
      const h = el('label', 'hck all', '<input type="checkbox">'), all = h.querySelector('input'), t = el('b'); h.append(t); box.appendChild(h);
      const boxes = [], upd = () => { const k = g.rows.filter((r) => r.on).length; all.checked = k === g.rows.length; all.indeterminate = k > 0 && k < g.rows.length; t.textContent = `${g.title} (${k}/${g.rows.length})`; };
      g.rows.forEach((r) => {
        const l = el('label', 'hck', `<input type="checkbox"><span class="n">${esc(r.name)}</span><em>${esc(r.note || '')}</em>`), c = l.querySelector('input'); c.checked = !!r.on; boxes.push(c);
        c.addEventListener('change', () => { r.on = c.checked; upd(); onChange(read()); }); box.appendChild(l);
      });
      all.addEventListener('change', () => { g.rows.forEach((r, i) => { r.on = boxes[i].checked = all.checked; }); upd(); onChange(read()); });
      upd();
    });
    return read;
  }
  const count = (s) => s.files.length + s.macros.length + s.signals.length;

  function viewIO(tab, src) {
    const body = frame('hio', 'io', 'นำเข้า / ส่งออกเฉพาะรายการ');
    const tabs = el('div', 'htabs'), box = el('div', 'hscroll'), foot = el('div', 'hfoot');
    body.append(tabs, box, foot);
    [['export', 'ส่งออก'], ['import', 'นำเข้า']].forEach(([k, t]) => { const b = el('button', k === tab ? 'on' : '', t); b.addEventListener('click', () => viewIO(k)); tabs.appendChild(b); });
    view = { draw() {} };                              // รายการที่ติ๊กไว้ไม่ถูกล้างระหว่างใช้งาน
    const note = el('div', 'hnote');
    if (tab === 'export') {
      const T = SH.tabs().filter((d) => d.kind !== 'macro');
      const groups = [
        { key: 'macros', title: 'จุดเชื่อมผสม', rows: SH.macros().map((m) => ({ v: m.uid, name: m.name, note: m.cat || '' })) },
        { key: 'files', title: 'ไฟล์กราฟ', rows: T.filter((d) => d.kind !== 'ui').map((d) => ({ v: d.id, name: d.name })) },
        { key: 'files', title: 'จอ UI', rows: T.filter((d) => d.kind === 'ui').map((d) => ({ v: d.id, name: d.name })) },
        { key: 'signals', title: 'สัญญาณของโปรเจกต์', rows: SH.signals().map((s) => ({ v: s.name, name: s.name, note: s.params.length + ' พารามิเตอร์' })) },
      ];
      box.appendChild(el('p', 'hlead', 'เลือกเฉพาะสิ่งที่ต้องการ แล้วบันทึกเป็นไฟล์ .snpack — นำไปใช้ในโปรเจกต์อื่นหรือส่งให้คนอื่นได้'));
      const go = btn('ส่งออก', 'pri', () => { const s = read(); exportSel(s, s.macros.length === 1 && count(s) === 1 ? SH.macro(s.macros[0]).name : SH.project); });
      const upd = (s) => {
        go.disabled = !count(s); go.textContent = count(s) ? `ส่งออก ${count(s)} รายการ` : 'ส่งออก';
        const d = SH.packDeps(s), extra = [...d.macros.map((m) => '◈ ' + m), ...d.signals.map((x) => '((•)) ' + x)];
        note.textContent = extra.length ? 'ใส่ไปด้วยเพราะจำเป็นต้องใช้: ' + extra.join(', ') : 'ไฟล์เสียงในเครื่องที่รายการเหล่านี้ใช้จะถูกใส่ไปด้วย';
      };
      const read = checklist(box, groups, upd); upd(read());
      foot.append(note, go);
      return;
    }
    const pickB = btn(src ? 'เลือกไฟล์อื่น…' : 'เลือกไฟล์…', src ? '' : 'pri', () => pickImport());
    if (!src) {
      box.appendChild(el('div', 'hempty big', 'เปิดไฟล์ .snpack, .snproj, .snode หรือ .snui<br>แล้วเลือกได้ว่าจะนำอะไรเข้ามาในโปรเจกต์นี้ โดยไม่แทนที่ทั้งโปรเจกต์'));
      box.lastChild.appendChild(el('br')); box.lastChild.appendChild(pickB);
      return;
    }
    const p = src.pack, have = SH.macros(), sigs = SH.signals();
    const groups = [
      { key: 'macros', title: 'จุดเชื่อมผสม', rows: p.macros.map((m) => { const o = have.find((x) => x.uid === m.uid); return { v: m.uid, name: m.name || 'จุดเชื่อมผสม', note: o ? 'มีอยู่แล้ว — เลือก = แทนที่ “' + o.name + '”' : m.cat || '', on: !o }; }) },
      { key: 'files', title: 'ไฟล์กราฟ', rows: p.files.map((f, i) => ({ v: i, name: f.name, note: 'เปิดเป็นแท็บใหม่', on: src.kind !== 'project', ui: f.kind === 'ui' })).filter((r) => !r.ui) },
      { key: 'files', title: 'จอ UI', rows: p.files.map((f, i) => ({ v: i, name: f.name, note: SH.uiDoc() ? 'แทนที่จอ UI ที่มีอยู่' : '', on: !SH.uiDoc() && src.kind !== 'project', ui: f.kind === 'ui' })).filter((r) => r.ui) },
      { key: 'signals', title: 'สัญญาณ', rows: p.signals.map((s) => { const o = sigs.some((x) => x.name === s.name); return { v: s.name, name: s.name, note: o ? 'มีอยู่แล้ว — เลือก = แทนที่' : (s.params || []).length + ' พารามิเตอร์', on: !o }; }) },
    ];
    box.appendChild(el('p', 'hlead', `จากไฟล์ <b>${esc(src.name)}</b>`));
    const go = btn('นำเข้า', 'pri', async () => {
      const s = read(); go.disabled = true;
      try {
        const r = await SH.importPack(p, s); close();
        toast('นำเข้าแล้ว: ' + ([r.macros && `จุดเชื่อมผสม ${r.macros}`, r.graphs && `กราฟ ${r.graphs}`, r.ui && 'จอ UI', r.signals && `สัญญาณ ${r.signals}`].filter(Boolean).join(' · ') || 'ไม่มีรายการ'));
      } catch (e) { go.disabled = false; toast('นำเข้าไม่สำเร็จ: ' + (e && e.message || e)); }
    });
    const upd = (s) => { go.disabled = !count(s); go.textContent = count(s) ? `นำเข้า ${count(s)} รายการ` : 'นำเข้า'; };
    const read = checklist(box, groups, upd); upd(read());
    note.textContent = 'จุดเชื่อมผสม สัญญาณ และไฟล์เสียงที่รายการเหล่านี้ต้องใช้ จะถูกนำเข้ามาด้วยถ้ายังไม่มี';
    foot.append(note, pickB, go);
  }
  function importFile(data, kind, name) { viewIO('import', { pack: SH.packOf(data, kind, F.baseOf(name)), kind, name }); }
  async function importBlob(f) {
    try { const { data, kind } = await F.decode(f); importFile(data, kind, f.name); } catch (e) { toast(F.errText(e)); }
  }
  async function pickImport() {
    let r; try { r = await F.pick(); } catch (e) { r = undefined; }
    if (r) { importBlob(r.file); return; }
    if (r === null) return;
    const i = el('input'); i.type = 'file'; i.accept = F.ACCEPT; i.addEventListener('change', () => { if (i.files[0]) importBlob(i.files[0]); }); i.click();
  }

  function open(v, name) {
    if (v === 'signals') { if (name) { sigS.cur = name; sigS.q = ''; } viewSignals(); const i = name && ov.querySelector('.hname'); if (i) { i.focus(); i.select(); } }
    else if (v === 'lib') viewLib(); else viewIO(v === 'import' ? 'import' : 'export'); }
  window.SN_HUB = { menu, tabMenu, open, close, importFile, touch: () => { if (view) view.draw(); } };
})();
