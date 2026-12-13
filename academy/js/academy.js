/* สถาบันนักรังสรรค์ — หน้าเว็บ: เส้นทาง เมนู ค้นหา ภาษา ธีม
 * ที่อยู่: #/th · #/th/guide/<หน้า> · #/th/nodes · #/th/cat/<หมวด> · #/th/node/<โหนด> · #/th/learn/<บทเรียน> · #/th/experiments · #/th/faq/<ข้อ>
 */
(() => {
  'use strict';
  const AC = window.AC, { L, other, esc, href, chip, node, md, inline, catName, typeName } = AC;
  const N = window.AC_NODES, CATS = window.AC_CATS, TYPES = window.AC_TYPES, GUIDE = window.AC_GUIDE, LEARN = window.AC_LEARN, FAQ = window.AC_FAQ;
  const EXT = window.AC_EXP_TEXT, EXG = window.AC_EXP_GROUPS, EXN = Object.fromEntries(window.AC_EXPS.map((e) => [e.id, e.t]));
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const t = (th, en) => (AC.lang === 'en' ? en : th);
  const X = (o) => o[AC.lang];                                   // { th:…, en:… }
  const store = { get(k) { try { return localStorage.getItem('academy.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('academy.' + k, v); } catch (e) {} } };
  const exName = (id) => t(EXN[id], EXT[id][0]), tryUrl = (id) => '../?preset=' + id;

  const CAT_TEXT = {
    event: ['จุดเริ่มของงานทุกอย่าง เมื่อมีเหตุการณ์เกิดขึ้น เช่น กดปุ่มหรือครบเวลา โหนดนี้จะส่งเส้นขาวออกไป', 'Where all work begins. When something happens, such as a button press or a timer, these nodes send out a white wire.'],
    flow: ['ตัดสินใจว่างานจะไปทางไหน กี่รอบ และเมื่อไร', 'Decide which way the work goes, how many times, and when.'],
    action: ['ลงมือทำเมื่อเส้นขาวมาถึง เช่น เล่นเสียง ตั้งตัวแปร หรือแสดงข้อความ', 'Do something when a white wire arrives: play a sound, set a variable, show a message.'],
    query: ['ให้ค่าที่มีอยู่แล้ว เช่น ตัวแปร เวลา หรือค่าในรายการ ไม่ต้องใช้เส้นขาว', 'Provide values that already exist, such as variables, the time or list items. No white wire needed.'],
    calc: ['คิดเลข เปรียบเทียบ และแปลงค่า แล้วส่งผลลัพธ์ต่อทันที', 'Do math, compare and convert, then pass the result on right away.'],
    source: ['จุดกำเนิดของเสียง ทั้งคลื่นที่สร้างขึ้น ไฟล์ และไมโครโฟน', 'Where sound comes from: generated waves, files and the microphone.'],
    process: ['เปลี่ยนเสียงที่ผ่านเข้ามา เช่น กรอง หน่วง หรือใส่เสียงก้อง', 'Change the sound passing through: filter it, delay it or add an echo.'],
    mix: ['รวมเสียงหลายเส้นให้เป็นเส้นเดียว', 'Combine several sounds into one.'],
    analyze: ['มองเห็นและวัดเสียง โดยเสียงยังผ่านไปต่อได้', 'See and measure sound while it keeps flowing through.'],
    output: ['ปลายทางของเสียง', 'Where sound ends up.'],
    note: ['เขียนโน้ตไว้ในกราฟให้ตัวเองและเพื่อน', 'Leave notes in the graph for yourself and others.'],
  };
  const LOGIC = ['event', 'flow', 'action', 'query', 'calc'], SOUND = ['source', 'process', 'mix', 'analyze', 'output', 'note'], ORDER = [...LOGIC, ...SOUND];
  const inCat = (c) => Object.keys(N).filter((k) => N[k].cat === c);
  const subs = (c) => { const m = new Map(); for (const k of inCat(c)) { const s = L(N[k].sub); m.has(s) ? m.get(s).push(k) : m.set(s, [k]); } return m; };
  const gPages = GUIDE.flatMap((g) => g.pages);

  /* ---------- บล็อกพิเศษในข้อความ ---------- */
  AC.blocks.try = (id) => `<a class="try" href="${tryUrl(id)}" target="_blank" rel="noopener"><span class="tri">▶</span><span><small>${t('เปิดการทดลองในแอป', 'Open the experiment in the app')}</small><b>${esc(exName(id))}</b></span><i>↗</i></a>`;
  AC.blocks.wires = () => `<div class="w3">${[
    ['a', '●', t('เส้นเสียง', 'Audio'), t('จุดกลม', 'Round port'), t('ไหลตลอดเวลา', 'Always flowing')],
    ['v', '◆', t('เส้นค่า', 'Value'), t('จุดข้าวหลามตัด', 'Diamond port'), t('ค่าใหม่มาเมื่อไรก็ได้', 'New values at any time')],
    ['x', '▶', t('เส้นขาว', 'White wire'), t('จุดลูกศร', 'Arrow port'), t('ทำงานเมื่อมาถึง', 'Work happens on arrival')],
  ].map(([k, g, a, b, c]) => `<div class="wk ${k}"><svg viewBox="0 0 200 54" aria-hidden="true"><path class="w${k}" d="M14 38C80 38 110 16 182 16"/></svg><b>${g} ${a}</b><span>${b}</span><em>${c}</em></div>`).join('')}</div>`;
  const TYPE_EX = { num: '440.5', int: '69', bool: ['จริง / เท็จ', 'true / false'], str: 'A4', file: 'audio/station/01-siam.wav', list: '[261.63, 293.67]', any: ['รับได้ทุกแบบ', 'Accepts everything'] };
  AC.blocks.types = () => `<div class="ty">${Object.keys(TYPE_EX).map((k) => `<div><span class="pb">${AC.pt('v', 'in', k, k)}</span><b>${esc(typeName(k))}</b><code>${esc(L(TYPE_EX[k]))}</code></div>`).join('')}</div>`;
  AC.blocks.screen = () => `<figure class="scr" role="img" aria-label="${t('แผนผังหน้าจอแอป', 'Map of the app screen')}"><div class="s1"><b>1</b><i></i><i></i><u>▶</u></div><div class="s2"><b>2</b>${'<i></i>'.repeat(7)}</div><div class="s3"><b>3</b><span style="--c:#35c2a2;left:12%;top:30%"></span><span style="--c:#e3b23c;left:42%;top:46%"></span><span style="--c:#dcdaf4;left:72%;top:28%"></span><svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d="M28 24C36 24 36 33 42 33M58 33C66 33 66 23 72 23"/></svg></div><div class="s4"><b>4</b>${'<i></i>'.repeat(5)}</div><div class="s5"><b>5</b>${'<i></i>'.repeat(8)}</div></figure>`;

  /* ---------- แถบบน ---------- */
  const ICON = {
    menu: '<svg viewBox="0 0 20 20"><path d="M3 5.5H17M3 10H17M3 14.5H17"/></svg>',
    sun: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="3.4"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.5 1.5M14.2 14.2l1.5 1.5M15.7 4.3l-1.5 1.5M5.8 14.2l-1.5 1.5"/></svg>',
    moon: '<svg viewBox="0 0 20 20"><path d="M16.5 12A7 7 0 0 1 8 3.5 7 7 0 1 0 16.5 12Z"/></svg>',
    find: '<svg viewBox="0 0 20 20"><circle cx="9" cy="9" r="5.2"/><path d="M13 13l4 4"/></svg>',
  };
  const dark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  function drawTop(tab) {
    $('#top').innerHTML = `
      <button class="ib menu" aria-label="${t('เมนู', 'Menu')}" aria-controls="side" aria-expanded="false">${ICON.menu}</button>
      <a class="brand" href="${href('')}"><img src="../icons/icon.svg" alt="" width="26" height="26"><span><b>${t('สถาบันนักรังสรรค์', 'Creators Academy')}</b><small>SoundNode</small></span></a>
      <nav class="tabs" aria-label="${t('หมวดหลัก', 'Main sections')}">${[['guide', t('คู่มือทั่วไป', 'General guide'), 'guide/start'], ['learn', t('บทเรียน', 'Tutorials'), 'learn'], ['faq', t('คำถามที่พบบ่อย', 'FAQ'), 'faq']].map(([k, n, p]) => `<a href="${href(p)}"${tab === k ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
      <div class="acts">
        <div class="lang" role="group" aria-label="${t('ภาษา', 'Language')}"><button data-l="th" lang="th" aria-pressed="${AC.lang === 'th'}">ไทย</button><button data-l="en" lang="en" aria-pressed="${AC.lang === 'en'}">EN</button></div>
        <button class="ib theme" aria-label="${dark() ? t('ใช้พื้นสว่าง', 'Use light theme') : t('ใช้พื้นมืด', 'Use dark theme')}">${dark() ? ICON.sun : ICON.moon}</button>
        <a class="open" href="../" target="_blank" rel="noopener">${t('เปิดแอป', 'Open app')}<i>↗</i></a>
      </div>`;
    $$('.lang button').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.l === AC.lang) return;
      store.set('lang', b.dataset.l); keep = scrollY;
      location.hash = location.hash.replace(/^#\/(th|en)|^#?$/, '#/' + b.dataset.l);
    }));
    $('.theme').addEventListener('click', () => { const v = dark() ? 'light' : 'dark'; document.documentElement.dataset.theme = v; store.set('theme', v); drawTop(tab); $('.theme').focus(); });
    $('.menu').addEventListener('click', () => drawer(!document.body.classList.contains('nav')));
  }
  function drawer(on) {
    document.body.classList.toggle('nav', on); $('#veil').hidden = !on; const b = $('.menu'); if (b) b.setAttribute('aria-expanded', on);
    if (on) { const q = $('#q'); if (q) q.focus(); }
  }
  $('#veil').addEventListener('click', () => drawer(false));

  /* ---------- แถบซ้าย ---------- */
  const open = new Set(['nodes']);
  let sideKey = '';
  const item = (p, text, cur, style) => `<a href="${href(p)}"${cur === p ? ' aria-current="page"' : ''}${style ? ` style="${style}"` : ''}>${text}</a>`;
  function tree(tab, cur) {
    if (tab === 'learn') {
      return `<h2>${t('บทเรียน', 'Lessons')}</h2>${item('learn', t('บทเรียนทั้งหมด', 'All lessons'), cur)}${LEARN.map((l, i) => item('learn/' + l.id, `<em>${i + 1}</em>${esc(X(l).t)}`, cur)).join('')}
        <h2>${t('ลองเล่น', 'Explore')}</h2>${item('experiments', t('การทดลองในแอป', 'Experiments in the app'), cur)}`;
    }
    if (tab === 'faq') return FAQ.map((g) => `<h2>${esc(X(g))}</h2>${g.q.map((q) => item('faq/' + q.id, esc(X(q)[0]), cur)).join('')}`).join('');
    const fold = (k, label, inner, c) => `<div class="fd"><button data-k="${k}" aria-expanded="${open.has(k)}"${c ? ` style="--c:${c}"` : ''}>${c ? '<i class="dot"></i>' : ''}<span>${label}</span><svg viewBox="0 0 12 12"><path d="M4 2.5 8 6 4 9.5"/></svg></button><div class="in"${open.has(k) ? '' : ' hidden'}>${inner}</div></div>`;
    const cat = (c) => fold('c-' + c, esc(catName(c)), item('cat/' + c, t('ภาพรวม', 'Overview'), cur) + inCat(c).map((k) => item('node/' + k, esc(L(N[k].t)), cur)).join(''), CATS[c].c);
    const g = (x) => `<h2>${esc(X(x))}</h2>${x.pages.map((p) => item('guide/' + p.id, esc(X(p).t), cur)).join('')}`;
    return g(GUIDE[0]) + `<h2>${t('โหนดทั้งหมด', 'Node reference')}</h2>${item('nodes', t('แนะนำโหนด', 'Node introduction'), cur)}${ORDER.map(cat).join('')}` + GUIDE.slice(1).map(g).join('');
  }
  function drawSide(tab, cur) {
    const side = $('#side'), key = tab + AC.lang;
    if (sideKey !== key) {
      sideKey = key;
      side.innerHTML = `<div class="sr">${ICON.find}<input id="q" type="search" placeholder="${t('ค้นหาโหนดหรือหัวข้อ', 'Search nodes and topics')}" aria-label="${t('ค้นหา', 'Search')}" autocomplete="off"><kbd>/</kbd></div><div class="mt">${$('.tabs').outerHTML}</div><div id="tree"></div>`;
      $('#q').addEventListener('input', () => find($('#q').value));
      $('#q').addEventListener('keydown', (e) => {
        const r = $$('#tree .hit');
        if (e.key === 'Enter' && r[0]) location.hash = r[0].getAttribute('href');
        if (e.key === 'ArrowDown' && r[0]) { e.preventDefault(); r[0].focus(); }
        if (e.key === 'Escape') { $('#q').value = ''; find(''); $('#q').blur(); }
      });
    }
    $$('#side .tabs a').forEach((a, i) => (a.toggleAttribute('aria-current', ['guide', 'learn', 'faq'][i] === tab)));
    side.dataset.tab = tab; side.dataset.cur = cur; $('#q').value = ''; paintTree();
  }
  function paintTree() {
    const side = $('#side'), box = $('#tree'), y = side.scrollTop; box.innerHTML = tree(side.dataset.tab, side.dataset.cur);
    $$('.fd > button', box).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, on = !open.has(k); on ? open.add(k) : open.delete(k); b.setAttribute('aria-expanded', on); b.nextElementSibling.hidden = !on;
    }));
    side.scrollTop = y;
    const a = $('[aria-current]', box); if (a) { const r = a.getBoundingClientRect(), s = side.getBoundingClientRect(); if (r.top < s.top + 70 || r.bottom > s.bottom - 20) side.scrollTop += r.top - s.top - s.height / 3; }
  }

  /* ---------- ค้นหา (ได้ทั้งสองภาษาพร้อมกัน) ---------- */
  let INDEX = null;
  const plain = (s) => s.replace(/```[\s\S]*?```/g, ' ').replace(/\[\[(\w+)\]\]/g, (m, id) => (N[id] ? L(N[id].t) : '')).replace(/[*`{}|#>@[\]]|\(#[^)]*\)/g, ' ');
  function index() {
    const A = [];
    for (const k in N) { const n = N[k], both = [].concat(n.t); A.push({ p: 'node/' + k, n: () => L(n.t), k: () => catName(n.cat), c: CATS[n.cat].c, a: both.join(' ').toLowerCase(), b: [].concat(n.d, n.sub, k, n.help.flat(), n.p.flatMap((p) => p.n)).join(' ').toLowerCase() }); }
    const add = (p, o, k) => A.push({ p, n: () => X(o).t, k, a: (o.th.t + ' ' + o.en.t).toLowerCase(), b: plain(o.th.d + o.th.b + ' ' + o.en.d + o.en.b).toLowerCase() });
    gPages.forEach((p) => add('guide/' + p.id, p, () => t('คู่มือ', 'Guide')));
    LEARN.forEach((p) => add('learn/' + p.id, p, () => t('บทเรียน', 'Lesson')));
    FAQ.forEach((g) => g.q.forEach((q) => A.push({ p: 'faq/' + q.id, n: () => X(q)[0], k: () => t('คำถาม', 'FAQ'), a: (q.th[0] + ' ' + q.en[0]).toLowerCase(), b: plain(q.th[1] + q.en[1]).toLowerCase() })));
    for (const id in EXT) A.push({ p: 'experiments', n: () => exName(id), k: () => t('การทดลอง', 'Experiment'), a: (EXN[id] + ' ' + EXT[id][0]).toLowerCase(), b: EXT[id].join(' ').toLowerCase() });
    return A;
  }
  function find(q) {
    q = q.trim().toLowerCase(); if (!q) { paintTree(); return; }
    INDEX = INDEX || index(); const w = q.split(/\s+/);
    const hits = INDEX.map((e) => { let s = 0; for (const x of w) { const i = e.a.indexOf(x); if (i === 0) s += 12; else if (i > 0) s += 8; else if (e.b.includes(x)) s += 2; else return null; } return { e, s }; }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 30);
    $('#tree').innerHTML = hits.length
      ? `<p class="hc" role="status">${t('พบ ' + hits.length + ' รายการ', hits.length + (hits.length === 1 ? ' result' : ' results'))}</p>` + hits.map(({ e }) => `<a class="hit" href="${href(e.p)}" style="--c:${e.c || 'var(--mut)'}"><b>${esc(e.n())}</b><small>${esc(e.k())}</small></a>`).join('')
      : `<p class="none" role="status">${t('ไม่พบ “' + esc(q) + '” ลองใช้คำที่สั้นลง เช่น “คลื่น” หรือ “รายการ”', 'Nothing found for “' + esc(q) + '”. Try a shorter word such as “wave” or “list”.')}</p>`;
    $('#side').scrollTop = 0;
  }
  addEventListener('keydown', (e) => {
    if (e.key === '/' && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); if (innerWidth < 900) drawer(true); else $('#q').focus(); }
    if (e.key === 'Escape') drawer(false);
  });

  /* ---------- หน้า ---------- */
  const crumbs = (...a) => `<nav class="cr" aria-label="${t('ตำแหน่งหน้า', 'Breadcrumb')}">${a.map(([n, p]) => (p != null ? `<a href="${href(p)}">${esc(n)}</a>` : `<span>${esc(n)}</span>`)).join('<i>/</i>')}</nav>`;
  const pager = (list, cur) => { const i = list.findIndex((x) => x[0] === cur), a = list[i - 1], b = list[i + 1]; return `<nav class="pg" aria-label="${t('หน้าก่อนและถัดไป', 'Previous and next')}">${a ? `<a href="${href(a[0])}"><small>← ${t('ก่อนหน้า', 'Previous')}</small>${esc(a[1])}</a>` : '<span></span>'}${b ? `<a class="nx" href="${href(b[0])}"><small>${t('ถัดไป', 'Next')} →</small>${esc(b[1])}</a>` : '<span></span>'}</nav>`; };
  const NG = () => [...gPages.slice(0, GUIDE[0].pages.length).map((p) => ['guide/' + p.id, X(p).t]), ['nodes', t('แนะนำโหนด', 'Node introduction')], ...gPages.slice(GUIDE[0].pages.length).map((p) => ['guide/' + p.id, X(p).t])];
  const card = (k) => { const n = N[k], c = CATS[n.cat]; return `<a class="nc" style="--c:${c.c};--ci:${c.ink}" href="${href('node/' + k)}"><span class="nh"><span class="ic">${c.icon}</span>${esc(L(n.t))}</span><p>${esc(L(n.d))}</p></a>`; };

  const PAGE = {
    home() {
      const first = ['first-sound', 'buttons', 'screen-app'].map((id) => LEARN.find((l) => l.id === id));
      return { tab: 'guide', title: '', wide: 1, html: `
        <section class="hero">
          <div class="ht"><h1>${t('ต่อกล่อง แล้วเสียงก็เกิดขึ้น', 'Connect boxes. Make sound.')}</h1>
            <p>${t('ที่นี่อธิบายทุกอย่างใน SoundNode ตั้งแต่เสียงแรก ไปจนถึงแอปและบอร์ดของคุณเอง ไม่ต้องรู้โค้ดมาก่อน', 'Everything in SoundNode explained, from your first sound to your own apps and boards. No coding experience needed.')}</p>
            <div class="cta"><a class="btn pri" href="${href('learn/first-sound')}">${t('เริ่มบทเรียนแรก', 'Start the first lesson')}</a><a class="btn" href="${href('nodes')}">${t('ดูโหนดทั้งหมด', 'Browse all nodes')}</a></div></div>
          <div class="demo" id="demo"></div>
        </section>
        <section class="sec"><h2>${t('เริ่มจากสามบทนี้', 'Begin with these three')}</h2><div class="l3">${first.map(lessonCard).join('')}</div></section>
        <section class="sec"><h2>${t('โหนดแยกตามหน้าที่', 'Nodes by what they do')}</h2><div class="cg">${ORDER.filter((c) => c !== 'note').map((c) => `<a href="${href('cat/' + c)}" style="--c:${CATS[c].c};--ci:${CATS[c].ink}"><span class="nh"><span class="ic">${CATS[c].icon}</span>${esc(catName(c))}<em>${inCat(c).length}</em></span><p>${esc(L(CAT_TEXT[c]))}</p></a>`).join('')}</div></section>
        <section class="sec ask"><h2>${t('ติดตรงไหนอยู่', 'Stuck on something?')}</h2><div class="qs">${['no-sound', 'cant-connect', 'not-run', 'board-connect'].map((id) => { const q = FAQ.flatMap((g) => g.q).find((x) => x.id === id); return `<a href="${href('faq/' + id)}">${esc(X(q)[0])}</a>`; }).join('')}</div></section>
        ${foot()}`, after: demo };
    },
    guide(id) {
      const p = gPages.find((x) => x.id === id); if (!p) return null; const g = GUIDE.find((x) => x.pages.includes(p));
      return { tab: 'guide', title: X(p).t, html: crumbs([t('คู่มือทั่วไป', 'General guide'), 'guide/start'], [X(g)]) + `<h1>${esc(X(p).t)}</h1><p class="lead">${esc(X(p).d)}</p><div class="md">${md(X(p).b)}</div>` + pager(NG(), 'guide/' + id) };
    },
    nodes() {
      return { tab: 'guide', title: t('แนะนำโหนด', 'Node introduction'), html: crumbs([t('คู่มือทั่วไป', 'General guide'), 'guide/start'], [t('โหนดทั้งหมด', 'Node reference')]) + `<h1>${t('แนะนำโหนด', 'Node introduction')}</h1><p class="lead">${t(`มี ${Object.keys(N).length} โหนด แบ่งตามสีที่หัวโหนด เห็นสีก็รู้ว่าทำหน้าที่อะไร`, `${Object.keys(N).length} nodes, grouped by header color. The color tells you what a node is for.`)}</p>
        <div class="md"><h2 id="s1">${t('อ่านโหนดหนึ่งตัว', 'Reading a node')}</h2><div class="anat"><div class="stage">${node('filter')}</div><ul><li><b>${t('หัวโหนด', 'Header')}</b> ${t('สีบอกหมวด ดับเบิลคลิกเพื่อเปลี่ยนชื่อได้', 'The color shows the category. Double-click to rename it')}</li><li><b>${t('ด้านซ้าย', 'Left side')}</b> ${t('จุดรับเข้า', 'Inputs')}</li><li><b>${t('ด้านขวา', 'Right side')}</b> ${t('จุดส่งออก', 'Outputs')}</li><li><b>${t('แต่ละแถว', 'Each row')}</b> ${t('ค่าที่ตั้งได้ ถ้ามี ◆ ข้างหน้า ต่อเส้นค่ามาคุมแทนมือได้', 'A setting. If there is a ◆ in front, a value wire can control it for you')}</li></ul></div>
        ${[[LOGIC, t('ลอจิก: ตัดสินใจและทำงาน', 'Logic: decide and act')], [SOUND, t('เสียง: สร้าง ปรับ และวัด', 'Sound: create, shape and measure')]].map(([cs, h], i) => `<h2 id="s${i + 2}">${h}</h2><div class="cg">${cs.map((c) => `<a href="${href('cat/' + c)}" style="--c:${CATS[c].c};--ci:${CATS[c].ink}"><span class="nh"><span class="ic">${CATS[c].icon}</span>${esc(catName(c))}<em>${inCat(c).length}</em></span><p>${esc(L(CAT_TEXT[c]))}</p></a>`).join('')}</div>`).join('')}</div>` + pager(NG(), 'nodes') };
    },
    cat(c) {
      if (!CATS[c] || !inCat(c).length) return null; open.add('c-' + c); let i = 0;
      return { tab: 'guide', title: catName(c), accent: c, html: crumbs([t('โหนดทั้งหมด', 'Node reference'), 'nodes'], [catName(c)]) + `<h1 class="ch"><span class="ic">${CATS[c].icon}</span>${esc(catName(c))}</h1><p class="lead">${esc(L(CAT_TEXT[c]))}</p><div class="md">${[...subs(c)].map(([s, ks]) => `<h2 id="s${++i}">${esc(s || catName(c))}</h2><div class="nl">${ks.map(card).join('')}</div>`).join('')}</div>` };
    },
    node(id) {
      const n = N[id]; if (!n) return null; open.add('c-' + n.cat); const c = CATS[n.cat], T = (ty) => `<span class="tt" style="--pc:${(TYPES[ty] || TYPES.any).c}">${esc(typeName(ty))}</span>`;
      const row = (k, dir, nm, ty, d) => `<tr><td><span class="pk">${AC.pt(k, dir, '', ty)}${dir === 'in' ? t('เข้า', 'In') : t('ออก', 'Out')}</span></td><td><b>${esc(L(nm) || (k === 'x' ? t('เส้นขาว', 'White wire') : k === 'a' ? t('เสียง', 'Audio') : ''))}</b>${other(nm) ? `<small lang="${AC.lang === 'th' ? 'en' : 'th'}">${esc(other(nm))}</small>` : ''}</td><td>${ty ? T(ty) : `<span class="tt">${k === 'x' ? t('ลำดับงาน', 'Order of work') : t('เสียง', 'Audio')}</span>`}</td>${d != null ? `<td>${d}</td>` : ''}</tr>`;
      const ports = [...n.xi.map((x) => row('x', 'in', x)), ...n.ai.map((x) => row('a', 'in', x)), ...n.xo.map((x) => row('x', 'out', x)), ...n.ao.map((x) => row('a', 'out', x)), ...n.vo.map((x) => row('v', 'out', x[0], x[1]))].join('');
      const FROM = { varselect: t('เลือกจากตัวแปรที่มี', 'Choose one of your variables'), localselect: t('เลือกหรือพิมพ์ชื่อตัวแปรเฉพาะที่', 'Choose or type a local variable name'), sigdef: t('เลือกจากสัญญาณของโปรเจกต์', 'Choose one of the project signals'), timersel: t('ชื่อตัวจับเวลา', 'The name of the timer'), listsel: t('เลือกตัวแปรรายการ หรือต่อเส้น ◆', 'Choose a list variable or connect ◆'), uisel: t('เลือกชิ้นจากจอ UI', 'Choose an item on the UI screen'), devsel: t('เลือกจากอุปกรณ์ที่เพิ่มไว้', 'Choose one of your devices'), devsig: t('เลือกหรือพิมพ์ชื่อสัญญาณ', 'Choose or type a signal name'), pin: t('เลือกขาของบอร์ด', 'Choose a pin of the board'), file: t('เลือกไฟล์เสียง', 'Choose an audio file'), button: t('ปุ่มบนโหนด', 'A button on the node'), wire: '' };
      const detail = (p) => { const a = []; if (p.hint) a.push(esc(L(p.hint))); if (FROM[p.kind]) a.push(FROM[p.kind]); if (p.opts) a.push(`<span class="ops">${p.opts.map((o) => `<span>${esc(L(o))}</span>`).join('')}</span>`); const z = []; if (p.range) z.push(t('ช่วง ', 'Range ') + `<b>${p.range[0]} – ${p.range[1]}</b>`); if (p.def != null && L(p.def) !== '' && p.kind !== 'area') z.push(t('ค่าเริ่มต้น ', 'Default ') + `<b>${esc(p.kind === 'toggle' && /^[01]$/.test(p.def) ? (p.def === '1' ? t('เปิด', 'On') : t('ปิด', 'Off')) : L(p.def))}</b>`); if (z.length) a.push(`<span class="rg">${z.join(' · ')}</span>`); return a.join('<br>') || '—'; };
      const KT = { select: t('ตัวเลือก', 'Choice'), button: t('ปุ่ม', 'Button'), sigdef: t('ตัวเลือก', 'Choice'), timersel: t('ตัวเลือก', 'Choice'), pin: t('ตัวเลือก', 'Choice'), uisel: t('ตัวเลือก', 'Choice') };
      const params = n.p.map((p) => `<tr><td><span class="pk">${p.port ? AC.pt('v', 'in', '', p.ty) : '<i class="no"></i>'}</span></td><td><b>${esc(L(p.n) || L(p.text) || t('ข้อความ', 'Text'))}</b>${other(p.n) ? `<small lang="${AC.lang === 'th' ? 'en' : 'th'}">${esc(other(p.n))}</small>` : ''}</td><td>${KT[p.kind] && !p.port ? `<span class="tt">${KT[p.kind]}</span>` : T(p.ty)}</td><td>${detail(p)}</td></tr>`).join('');
      const all = ORDER.flatMap(inCat).map((k) => ['node/' + k, L(N[k].t)]), rel = inCat(n.cat).filter((k) => k !== id && L(N[k].sub) === L(n.sub)).slice(0, 8), tbl = (hd, b) => `<div class="tw"><table class="pt-t"><thead><tr>${hd.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${b}</tbody></table></div>`;
      let k = 0; const h2 = (s) => `<h2 id="s${++k}">${s}</h2>`;
      return { tab: 'guide', title: L(n.t), accent: n.cat, html: crumbs([t('โหนดทั้งหมด', 'Node reference'), 'nodes'], [catName(n.cat), 'cat/' + n.cat], [L(n.t)]) + `
        <h1>${esc(L(n.t))}</h1>${other(n.t) ? `<p class="alt" lang="${AC.lang === 'th' ? 'en' : 'th'}">${AC.lang === 'en' ? 'In the app: ' : ''}${esc(other(n.t))}</p>` : ''}
        <div class="stage big">${node(id)}</div>
        <p class="lead">${esc(L(n.d))}</p>
        <div class="bg"><a href="${href('cat/' + n.cat)}" style="--c:${c.c}"><i></i>${esc(catName(n.cat))}</a><span>${esc(L(n.sub))}</span>${n.board ? `<span>${t('เฉพาะไฟล์ควบคุมบอร์ด', 'Board files only')}</span>` : n.bk ? `<span>${t('ใช้ในไฟล์ควบคุมบอร์ดได้', 'Also works in board files')}</span>` : ''}</div>
        <div class="md">
        ${n.help.length ? h2(t('วิธีใช้', 'How to use it')) + `<ul class="how">${n.help.map((x) => `<li>${esc(L(x))}</li>`).join('')}</ul>` : ''}
        ${ports ? h2(t('จุดเชื่อม', 'Ports')) + tbl([t('ทิศ', 'Side'), t('ชื่อ', 'Name'), t('ชนิด', 'Type')], ports) : ''}
        ${params ? h2(t('ค่าที่ตั้งได้', 'Settings')) + (n.p.some((p) => p.port) ? `<p>${t('แถวที่มี ◆ ต่อเส้นค่าเข้ามาคุมได้', 'Rows with ◆ can be controlled by a value wire.')}</p>` : '') + tbl(['', t('ชื่อ', 'Name'), t('ชนิด', 'Type'), t('รายละเอียด', 'Details')], params) : ''}
        ${n.more ? `<div class="nt"><b>${t('เกร็ด', 'Tip')}</b><p>${esc(L(n.more))}</p></div>` : ''}
        ${n.ex ? h2(t('ดูตัวอย่างจริง', 'See it in action')) + `<p>${t('การทดลองเหล่านี้ใช้โหนดนี้ เปิดในแอปแล้วแกะดูได้เลย', 'These experiments use this node. Open one in the app and take it apart.')}</p><div class="exl">${n.ex.slice(0, 6).map((e) => `<a href="${tryUrl(e)}" target="_blank" rel="noopener">${esc(exName(e))}<i>↗</i></a>`).join('')}</div>` : ''}
        ${rel.length ? h2(t('โหนดใกล้เคียง', 'Related nodes')) + `<p class="chips">${rel.map(chip).join(' ')}</p>` : ''}</div>` + pager(all, 'node/' + id) };
    },
    learn(id) {
      if (!id) return { tab: 'learn', title: t('บทเรียน', 'Tutorials'), html: crumbs([t('บทเรียน', 'Tutorials')]) + `<h1>${t('บทเรียน', 'Tutorials')}</h1><p class="lead">${t('เรียงจากง่ายไปยาก แต่ละบทได้ของที่ใช้งานได้จริงหนึ่งอย่าง', 'From easy to harder. Each lesson leaves you with one thing that works.')}</p><div class="ll">${LEARN.map(lessonCard).join('')}</div><div class="md"><h2 id="s1">${t('อยากแกะของจริง', 'Prefer taking things apart?')}</h2><p>${t(`ในแอปมีการทดลองสำเร็จรูป ${window.AC_EXPS.length} แบบ เปิดมาแล้วแก้ได้ทุกโหนด`, `The app includes ${window.AC_EXPS.length} ready-made experiments, and you can edit every node in them.`)} <a href="${href('experiments')}">${t('ดูการทดลองทั้งหมด', 'See all experiments')}</a></p></div>` };
      const i = LEARN.findIndex((x) => x.id === id), l = LEARN[i]; if (!l) return null;
      return { tab: 'learn', title: X(l).t, html: crumbs([t('บทเรียน', 'Tutorials'), 'learn'], [t('บทที่ ', 'Lesson ') + (i + 1)]) + `<h1>${esc(X(l).t)}</h1><p class="lead">${esc(X(l).d)}</p><p class="meta">${lv(l)}</p><div class="md">${md(X(l).b)}</div>` + pager(LEARN.map((x) => ['learn/' + x.id, X(x).t]), 'learn/' + id) };
    },
    experiments() {
      return { tab: 'learn', title: t('การทดลองในแอป', 'Experiments in the app'), html: crumbs([t('บทเรียน', 'Tutorials'), 'learn'], [t('การทดลอง', 'Experiments')]) + `<h1>${t('การทดลองในแอป', 'Experiments in the app')}</h1><p class="lead">${t('กดแล้วเปิดเป็นแท็บใหม่ในแอป งานที่ทำค้างไว้ไม่หาย', 'Each one opens in a new tab inside the app, so your current work is safe.')}</p><div class="md">${EXG.map((g, i) => `<h2 id="s${i + 1}">${esc(X(g))}</h2><div class="xl">${g.ids.map((id) => `<a href="${tryUrl(id)}" target="_blank" rel="noopener"><b>${esc(exName(id))}<i>↗</i></b><span>${esc(t(EXT[id][1], EXT[id][2]))}</span></a>`).join('')}</div>`).join('')}</div>` };
    },
    faq(id) {
      if (id && !FAQ.some((g) => g.q.some((q) => q.id === id))) return null;
      return { tab: 'faq', title: t('คำถามที่พบบ่อย', 'FAQ'), html: `<h1>${t('คำถามที่พบบ่อย', 'Frequently asked questions')}</h1><p class="lead">${t('อาการที่เจอบ่อย และวิธีแก้ทีละขั้น', 'Common problems and how to fix them step by step.')}</p><div class="md fq">${FAQ.map((g, i) => `<h2 id="s${i + 1}">${esc(X(g))}</h2>${g.q.map((q) => `<details id="q-${q.id}"${q.id === id ? ' open' : ''}><summary>${esc(X(q)[0])}<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4 6 8 9.5 4"/></svg></summary><div>${md(X(q)[1])}</div></details>`).join('')}`).join('')}</div>`, after: () => { const d = id && $('#q-' + id); if (d) d.scrollIntoView({ block: 'center' }); } };
    },
  };
  const lv = (l) => `<span class="lv" data-v="${l.lv}"><i></i><i></i><i></i>${[t('เริ่มต้น', 'Beginner'), t('ปานกลาง', 'Intermediate'), t('ท้าทาย', 'Challenging')][l.lv - 1]}</span><span>${t('ราว ' + l.min + ' นาที', 'About ' + l.min + ' min')}</span>`;
  const lessonCard = (l) => `<a class="lc" href="${href('learn/' + l.id)}"><b>${esc(X(l).t)}</b><p>${esc(X(l).d)}</p><span class="meta">${lv(l)}</span></a>`;
  const foot = () => `<footer><span>${t('SoundNode พัฒนาโดย น้ำ กรวิชญ์', 'SoundNode by Nam Korawit')}</span><a href="../" target="_blank" rel="noopener">${t('เปิดแอป', 'Open the app')}</a><a href="https://www.youtube.com/@namGameShow" target="_blank" rel="noopener">YouTube</a></footer>`;

  /* ---------- หน้าแรก: คลื่นสองลูกบวกกันจริง เลื่อนเฟสได้ ฟังได้ ---------- */
  let stopDemo = null;
  function demo() {
    const box = $('#demo'); let ph = 60, raf = 0, ctx = null, osc = null, gain = null;
    const nd = (c, ink, title, body) => `<div class="nd" style="--c:${CATS[c].c};--ci:${CATS[c].ink}"><div class="hd"><span class="ic">${CATS[c].icon}</span><b>${title}</b></div><div class="bd">${body}</div></div>`;
    box.innerHTML = `<div class="d1">${nd('source', '', t('คลื่น A', 'Wave A'), '<canvas></canvas>')}${nd('source', '', t('คลื่น B', 'Wave B'), '<canvas></canvas>')}</div><svg class="dw" viewBox="0 0 60 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24C34 24 26 50 60 50M0 76C34 76 26 50 60 50"/></svg><div class="d2">${nd('mix', '', t('A + B', 'A + B'), '<canvas></canvas><output></output>')}</div>
      <div class="dc"><label for="ph">${t('เฟสของคลื่น B', 'Phase of wave B')} <b></b></label><input id="ph" type="range" min="0" max="360" step="1" value="60"><button type="button" aria-pressed="false">${t('ฟังเสียง', 'Listen')}</button></div>`;
    const cv = $$('canvas', box), out = $('output', box), lab = $('.dc b', box), btn = $('.dc button', box), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const amp = () => 2 * Math.abs(Math.cos(ph * Math.PI / 360));
    const size = () => cv.forEach((c) => { const r = c.getBoundingClientRect(), d = devicePixelRatio || 1; c.width = r.width * d; c.height = r.height * d; });
    function draw(time) {
      const w = still ? 0 : time / 500, p = ph * Math.PI / 180, F = [(x) => Math.sin(x - w), (x) => Math.sin(x - w + p), (x) => (Math.sin(x - w) + Math.sin(x - w + p))];
      cv.forEach((c, i) => {
        const g = c.getContext('2d'), W = c.width, H = c.height, d = devicePixelRatio || 1; g.clearRect(0, 0, W, H);
        g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = d; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
        g.strokeStyle = i < 2 ? CATS.source.c : CATS.mix.c; g.lineWidth = 2.2 * d; g.lineJoin = 'round'; g.beginPath();
        for (let x = 0; x <= W; x += 2) { const y = H / 2 - F[i](x / W * 12.566) * H * (i < 2 ? 0.36 : 0.22); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      });
      if (!still) raf = requestAnimationFrame(draw);
    }
    function say() {
      lab.textContent = ph + '°'; const a = amp();
      out.textContent = a < 0.04 ? t('เงียบสนิท', 'Silence') : t('แรง ', '') + a.toFixed(2) + t(' เท่า', '× strength');
      if (gain) gain.gain.setTargetAtTime(a * 0.05, ctx.currentTime, 0.02); if (still) draw(0);
    }
    const quiet = () => { if (ctx) { ctx.close(); ctx = gain = osc = null; } btn.setAttribute('aria-pressed', 'false'); btn.textContent = t('ฟังเสียง', 'Listen'); };
    btn.addEventListener('click', () => {
      if (ctx) return quiet();
      ctx = new (window.AudioContext || window.webkitAudioContext)(); osc = ctx.createOscillator(); gain = ctx.createGain(); osc.frequency.value = 330; gain.gain.value = 0; osc.connect(gain).connect(ctx.destination); osc.start();
      btn.setAttribute('aria-pressed', 'true'); btn.textContent = t('หยุดเสียง', 'Stop'); say();
    });
    $('#ph').addEventListener('input', (e) => { ph = +e.target.value; say(); });
    const ro = new ResizeObserver(() => { size(); if (still) draw(0); }); ro.observe(box); size(); say(); draw(0);
    stopDemo = () => { cancelAnimationFrame(raf); ro.disconnect(); quiet(); };
  }

  /* ---------- สารบัญขวา ---------- */
  let spy = null;
  function drawToc() {
    const hs = $$('#main .md > h2, #main .md > h3'), toc = $('#toc'); if (spy) spy.disconnect();
    if (hs.length < 2) { toc.innerHTML = ''; return; }
    toc.innerHTML = `<h2>${t('ในหน้านี้', 'On this page')}</h2>` + hs.map((h, i) => `<button class="${h.tagName.toLowerCase()}" data-i="${i}">${h.textContent}</button>`).join('');
    const bs = $$('button', toc), mark = (i) => bs.forEach((b, k) => b.toggleAttribute('aria-current', k === i));
    bs.forEach((b, i) => b.addEventListener('click', () => { hs[i].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); hs[i].tabIndex = -1; hs[i].focus({ preventScroll: true }); }));
    const on = new Set(); mark(0);
    spy = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? on.add(hs.indexOf(e.target)) : on.delete(hs.indexOf(e.target)))); if (on.size) mark(Math.min(...on)); }, { rootMargin: '-70px 0px -55% 0px' });
    hs.forEach((h) => spy.observe(h));
  }

  /* ---------- เส้นทาง ---------- */
  let keep = null;
  function route() {
    const [l, kind = 'home', id = ''] = location.hash.replace(/^#\/?/, '').split('/');
    if (l !== 'th' && l !== 'en') { const want = store.get('lang') || (/^th/i.test(navigator.language || 'th') ? 'th' : 'en'); location.replace('#/' + want + (l ? '/' + [l, kind === 'home' ? '' : kind, id].filter(Boolean).join('/') : '')); return; }
    if (stopDemo) { stopDemo(); stopDemo = null; }
    AC.lang = l; document.documentElement.lang = l;
    const pg = (PAGE[kind] && PAGE[kind](id)) || { tab: 'guide', title: t('ไม่พบหน้านี้', 'Page not found'), html: `<h1>${t('ไม่พบหน้านี้', 'Page not found')}</h1><p class="lead">${t('ลิงก์อาจเก่าหรือพิมพ์ผิด ลองค้นหาจากช่องด้านซ้าย หรือ', 'The link may be old or mistyped. Search on the left, or')} <a href="${href('')}">${t('กลับหน้าแรก', 'go to the home page')}</a></p>` };
    const name = t('สถาบันนักรังสรรค์ SoundNode', 'SoundNode Creators Academy');
    document.title = pg.title ? pg.title + ' — ' + name : name; $('#skip').textContent = t('ข้ามไปเนื้อหา', 'Skip to content');
    document.body.classList.toggle('wide', !!pg.wide);
    const main = $('#main'); main.style.setProperty('--ac', pg.accent ? CATS[pg.accent].c : '');
    drawTop(kind === 'home' ? '' : pg.tab); main.innerHTML = pg.html; drawSide(pg.tab, kind === 'home' ? '' : kind + (id ? '/' + id : '')); drawer(false);
    AC.mountGraphs(main); drawToc();
    if (keep != null) { scrollTo(0, keep); keep = null; } else scrollTo(0, 0);
    if (pg.after) pg.after();
  }
  $('#skip').addEventListener('click', (e) => { e.preventDefault(); $('#main').focus(); });
  addEventListener('hashchange', route);
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => AC.mountGraphs($('#main')), 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => AC.mountGraphs($('#main')));
  route();
})();
