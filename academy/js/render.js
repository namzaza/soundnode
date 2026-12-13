/* สถาบันนักรังสรรค์ — ตัววาด: ภาพโหนด ภาพกราฟ และตัวแปลงข้อความเป็นหน้าเว็บ
 * window.AC = { lang, L, esc, href, chip, node, graph, mountGraphs, md, typeName, catName }
 */
(() => {
  'use strict';
  const N = window.AC_NODES, CATS = window.AC_CATS, TYPES = window.AC_TYPES;
  const AC = window.AC = { lang: 'th' };
  const en = () => AC.lang === 'en';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* [ไทย, อังกฤษ] หรือข้อความเดียวที่ใช้ได้ทั้งสองภาษา */
  const L = (v) => (Array.isArray(v) ? v[en() ? 1 : 0] : v == null ? '' : v);
  const other = (v) => (Array.isArray(v) ? v[en() ? 0 : 1] : '');
  const href = (p) => '#/' + AC.lang + (p ? '/' + p : '');

  /* ---------- ชื่อหมวดและประเภทข้อมูล ---------- */
  const CAT_EN = { event: 'Event nodes', flow: 'Flow control nodes', action: 'Operation nodes', query: 'Query nodes', calc: 'Calculation nodes', macro: 'Composite nodes', source: 'Sound sources', process: 'Sound processing', mix: 'Wave mixing', analyze: 'Analysis', output: 'Output', note: 'Comments' };
  const TYPE_EN = { num: 'Float', int: 'Integer', bool: 'Boolean', str: 'String', file: 'File path', list_num: 'Float list', list_int: 'Integer list', list_str: 'String list', list_file: 'File path list', list: 'List (any type)', any: 'Any' };
  const catName = (k) => (en() ? CAT_EN[k] : CATS[k].th);
  const typeName = (t) => (en() ? TYPE_EN[t] || t : (TYPES[t] || {}).th || t);

  /* ---------- ภาพในโหนดที่มีจอ ---------- */
  const path = (f, n, w, h) => { let d = ''; for (let i = 0; i <= n; i++) { const x = i / n; d += (i ? 'L' : 'M') + (x * w).toFixed(1) + ' ' + ((0.5 - f(x) * 0.4) * h).toFixed(1); } return d; };
  const W = 200;
  const VIEW = {
    scope: (h) => `<path d="M0 ${h / 2}H${W}" class="ax"/><path d="${path((x) => Math.sin(x * 12.57) * 0.9, 80, W, h)}" class="ln"/>`,
    fft: (h) => { let s = ''; for (let i = 0; i < 40; i++) { const k = [6, 12, 18, 24, 30].indexOf(i), a = k >= 0 ? 0.86 - k * 0.15 : 0.05 + 0.05 * Math.abs(Math.sin(i * 2.3)); s += `<rect x="${i * 5 + 1}" y="${(h * (1 - a)).toFixed(1)}" width="3.4" height="${(h * a).toFixed(1)}" class="fl"/>`; } return s; },
    spectro: (h) => { let s = ''; for (let i = 0; i < 4; i++) s += `<path d="${path((x) => -0.8 + i * 0.5 + 0.16 * Math.sin(x * 7 + i * 0.2), 40, W, h)}" class="ln" style="opacity:${1 - i * 0.22};stroke-width:${4 - i * 0.7}"/>`; return s; },
    xy: (h) => { let d = ''; for (let i = 0; i <= 160; i++) { const t = i / 160 * 6.2832; d += (i ? 'L' : 'M') + (W / 2 + Math.sin(2 * t) * h * 0.4).toFixed(1) + ' ' + (h / 2 + Math.sin(3 * t + 0.5) * h * 0.4).toFixed(1); } return `<path d="M0 ${h / 2}H${W}M${W / 2} 0V${h}" class="ax"/><path d="${d}" class="ln"/>`; },
    meter: (h) => `<rect x="6" y="${h / 2 - 4}" width="188" height="8" rx="4" class="bg"/><rect x="6" y="${h / 2 - 4}" width="122" height="8" rx="4" class="fl"/>`,
    bands: (h) => [0.8, 0.5, 0.3].map((a, i) => `<rect x="${22 + i * 58}" y="${h * (1 - a)}" width="40" height="${h * a}" rx="2" class="fl" style="opacity:${1 - i * 0.2}"/>`).join(''),
    watch: (h) => `<path d="${path((x) => 0.5 * Math.sin(x * 5) + 0.3 * Math.sin(x * 13), 60, W, h)}" class="ln"/>`,
    tuner: (h) => { let s = ''; for (let i = 0; i <= 10; i++) s += `<path d="M${20 + i * 16} ${h - 5}v${i % 5 ? -5 : -11}" class="ax" style="opacity:.9"/>`; return s + `<path d="M104 ${h - 4}V5" class="ln" style="stroke:#59c98b"/>`; },
    response: (h) => `<path d="M0 ${h * 0.3}H96C124 ${h * 0.3} 132 ${h * 0.5} 162 ${h}" class="ln"/><path d="M112 0V${h}" class="ax" stroke-dasharray="3 3"/>`,
    doppler: (h) => `<path d="M0 ${h * 0.7}H${W}" class="ax"/><circle cx="58" cy="${h * 0.7}" r="5" class="fl"/>` + [10, 18, 26].map((r, i) => `<circle cx="${58 - i * 4}" cy="${h * 0.7}" r="${r}" class="ln" style="opacity:${0.7 - i * 0.2}"/>`).join('') + `<circle cx="150" cy="${h * 0.28}" r="4" fill="#fff"/>`,
    adsr: (h) => `<path d="M8 ${h - 4}L40 6L70 ${h * 0.45}H138L190 ${h - 4}" class="ln"/>`,
    clip: (h) => `<path d="M0 ${h / 2}H${W}" class="ax"/><path d="${path((x) => Math.max(-0.75, Math.min(0.75, 1.6 * Math.sin(x * 12.57))), 100, W, h)}" class="ln"/>`,
    standing: (h) => `<path d="${path((x) => Math.sin(x * 9.4248) * 0.85, 60, W, h)}" class="ln"/><path d="${path((x) => -Math.sin(x * 9.4248) * 0.85, 60, W, h)}" class="ln" style="opacity:.4"/>` + [0, 1, 2, 3].map((i) => `<circle cx="${(i * W / 3).toFixed(1)}" cy="${h / 2}" r="3" fill="#fff"/>`).join(''),
    keys: (h) => { let s = ''; for (let i = 0; i < 8; i++) s += `<rect x="${i * 25 + 0.5}" y="0" width="24" height="${h}" rx="2" fill="${i === 2 ? 'var(--c)' : '#e9e9ee'}"/>`; for (const i of [1, 2, 4, 5, 6]) s += `<rect x="${i * 25 - 7}" y="0" width="14" height="${h * 0.6}" rx="1.5" fill="#1b1b20"/>`; return s; },
  };
  const viewSvg = (n) => (VIEW[n.view] ? `<svg class="vw" viewBox="0 0 ${W} ${n.vh}" style="height:${n.vh}px" aria-hidden="true">${VIEW[n.view](n.vh)}</svg>` : '');

  /* ---------- ภาพโหนด ---------- */
  const PICK = { varselect: ['เลือกตัวแปร', 'Choose variable'], localselect: ['เลือกตัวแปร', 'Choose variable'], sigdef: ['เลือกสัญญาณ', 'Choose signal'], timersel: ['ตัวจับเวลา1', 'Timer1'], listsel: ['เลือกรายการ', 'Choose list'], uisel: ['เลือกชิ้นบนจอ', 'Choose item'], devsel: ['เลือกอุปกรณ์', 'Choose device'], devsig: ['เลือกสัญญาณ', 'Choose signal'], file: ['เลือกไฟล์', 'Choose file'], wire: ['ต่อเส้น ◆', 'Connect ◆'] };
  const SELECTY = /^(select|varselect|localselect|sigdef|timersel|listsel|uisel|devsel|devsig|pin|file)$/;
  function control(p, set) {
    const v = set != null ? set : L(p.def);
    if (p.kind === 'button') return `<span class="c-btn">${esc(L(p.text))}</span>`;
    if (p.kind === 'range' && p.range) {
      const [a, b] = p.range, x = +v; let r = (x - a) / (b - a); if (b / Math.max(a, 1) > 50 && a > 0) r = Math.log(x / a) / Math.log(b / a);
      return `<span class="c-rng"><i style="width:${Math.round(Math.max(0.03, Math.min(1, r || 0)) * 100)}%"></i></span><span class="c-num">${esc(v)}</span>`;
    }
    if (p.kind === 'toggle') return `<span class="c-tg">${esc(v === '1' ? (en() ? 'On' : 'เปิด') : v === '0' ? (en() ? 'Off' : 'ปิด') : v)}</span>`;
    if (SELECTY.test(p.kind)) return `<span class="c-sel">${esc(v || L(PICK[p.kind]) || '—')}<b>▾</b></span>`;
    if (p.kind === 'wire') return `<span class="c-txt dim">${esc(L(PICK.wire))}</span>`;
    if (p.kind === 'area') return `<span class="c-txt">${esc(String(v).split('\n')[0])}</span>`;
    return `<span class="c-txt">${esc(v === '' ? '—' : v)}</span>`;
  }
  const pt = (kind, dir, id, ty) => {
    const col = kind === 'v' ? (TYPES[ty] || TYPES.any).c : '', cls = kind === 'v' ? (TYPES[ty] && TYPES[ty].list ? ' lst' : '') + (ty === 'any' ? ' wild' : '') : '';
    return `<i class="pt ${kind}${cls} ${dir}" data-${dir}="${id}"${col ? ` style="--pc:${col}"` : ''}></i>`;
  };
  /* opt: only = พารามิเตอร์ที่ต้องแสดงแน่ ๆ · max = จำนวนพารามิเตอร์ · set = ค่าที่ตั้ง · link = คลิกไปหน้าโหนด */
  function node(id, opt = {}) {
    const n = N[id], c = CATS[n.cat];
    const ins = [], outs = [];
    const hx = n.xi.length === 1 && !L(n.xi[0]), hy = n.xo.length === 1 && !L(n.xo[0]);
    if (!hx) n.xi.forEach((x, i) => ins.push([pt('x', 'in', 'x' + i), L(x)]));
    if (!hy) n.xo.forEach((x, i) => outs.push([pt('x', 'out', 'x' + i), L(x)]));
    n.ai.forEach((x, i) => ins.push([pt('a', 'in', 'a' + i), L(x) || (en() ? 'In' : 'เข้า')]));
    n.ao.forEach((x, i) => outs.push([pt('a', 'out', 'a' + i), L(x)]));
    n.vo.forEach((x, i) => { if (!opt.ports || opt.ports.has('out:v' + i) || n.vo.length <= 2) outs.push([pt('v', 'out', 'v' + i, x[1]), L(x[0])]); });
    let rows = '';
    for (let i = 0; i < Math.max(ins.length, outs.length); i++) {
      const a = ins[i], b = outs[i];
      rows += `<div class="rw">${a ? a[0] + `<span>${esc(a[1])}</span>` : '<span></span>'}${b ? `<span class="r">${esc(b[1])}</span>` + b[0] : ''}</div>`;
    }
    let ps = n.p;
    if (opt.max != null) { let k = 0; ps = ps.filter((p) => opt.only.has(p.k) || (opt.set && p.k in opt.set) || k++ < opt.max); }
    for (const p of ps) {
      const on = opt.only && opt.only.has(p.k);
      rows += `<div class="pr${on ? ' on' : ''}${L(p.n) ? '' : ' nolbl'}">${p.port ? pt('v', 'in', p.k, p.ty) : ''}${L(p.n) ? `<label title="${esc(L(p.n))}">${esc(L(p.n))}</label>` : ''}<div class="ct">${on ? `<span class="c-txt src">◆</span>` : control(p, opt.set && opt.set[p.k])}</div></div>`;
    }
    const head = `<div class="hd">${hx ? pt('x', 'in', 'x0') : ''}<span class="ic">${c.icon}</span><b>${esc(L(n.t))}</b>${hy ? pt('x', 'out', 'x0') : ''}</div>`;
    const tag = opt.link ? 'a' : 'div';
    return `<${tag} class="nd" ${opt.link ? `href="${href('node/' + id)}"` : ''} style="--c:${c.c};--ci:${c.ink}"${opt.gid ? ` data-g="${opt.gid}"` : ''}>${head}<div class="bd">${rows}${viewSvg(n)}</div></${tag}>`;
  }
  const chip = (id) => { const n = N[id]; return n ? `<a class="chip" style="--c:${CATS[n.cat].c};--ci:${CATS[n.cat].ink}" href="${href('node/' + id)}"><span class="ic">${CATS[n.cat].icon}</span>${esc(L(n.t))}</a>` : esc(id); };

  /* ---------- กราฟ: "ชนิด ชื่อ x y คีย์=ค่า" และ "a.a0 > b.freq" ---------- */
  function graph(src) {
    const nodes = [], wires = [];
    for (const line of src.split('\n').map((s) => s.trim()).filter(Boolean)) {
      const w = line.match(/^(\w+)\.(\w+)\s*>\s*(\w+)\.(\w+)$/);
      if (w) { wires.push(w.slice(1)); continue; }
      const [type, id, x, y, ...kv] = line.split(/\s+/), set = {};
      kv.forEach((s) => { const i = s.indexOf('='); set[s.slice(0, i)] = s.slice(i + 1).replace(/_/g, ' '); });
      nodes.push({ type, id, x: +x, y: +y, set });
    }
    let h = '';
    for (const n of nodes) {
      const only = new Set(wires.filter((w) => w[2] === n.id && !/^[ax]\d$/.test(w[3])).map((w) => w[3]));
      const ports = new Set(wires.filter((w) => w[0] === n.id).map((w) => 'out:' + w[1]));
      h += `<div class="gn" data-col="${Math.round(n.x / 300)}" data-y="${n.y}">${node(n.type, { link: 1, gid: n.id, only, ports, set: n.set, max: 2 })}</div>`;
    }
    const label = nodes.map((n) => L(N[n.type].t)).join(' → ');
    return `<figure class="gr"><div class="gs" tabindex="0" role="group" aria-label="${esc((en() ? 'Graph: ' : 'ภาพกราฟ: ') + label)}"><div class="gw" data-w="${esc(JSON.stringify(wires))}"><svg class="wr" aria-hidden="true"></svg>${h}</div></div></figure>`;
  }
  const COLW = 224, PAD = 24;
  function layout(gr) {
    const box = gr.querySelector('.gs'), w = gr.querySelector('.gw'), els = [...w.querySelectorAll('.gn')];
    w.style.zoom = 1; w.style.marginLeft = 0; w.style.width = w.style.height = '0px';
    const cols = {};
    els.forEach((e) => { (cols[e.dataset.col] = cols[e.dataset.col] || []).push(e); });
    let mx = 0, my = 0, top = Infinity;
    for (const k in cols) {
      let y = -Infinity;
      cols[k].sort((a, b) => a.dataset.y - b.dataset.y).forEach((e) => {            // ไม่ให้โหนดในคอลัมน์เดียวกันทับกัน
        const t = Math.max(+e.dataset.y * 0.85, y + 26); e.style.left = PAD + k * COLW + 'px'; e._t = t; y = t + e.offsetHeight; top = Math.min(top, t);
      });
    }
    els.forEach((e) => { e.style.top = e._t - top + PAD + 'px'; mx = Math.max(mx, e.offsetLeft + e.offsetWidth); my = Math.max(my, e.offsetTop + e.offsetHeight); });
    mx += PAD; my += PAD;
    const sc = Math.max(box.clientWidth < 600 ? 0.8 : 0.7, Math.min(1, box.clientWidth / mx)), base = w.getBoundingClientRect(), svg = w.querySelector('.wr');
    let d = '';
    const at = (g, dir, p) => { const i = w.querySelector(`[data-g="${g}"] [data-${dir}="${p}"]`); if (!i) { console.error('academy: ไม่พบจุดเชื่อม', g, p); return null; } const r = i.getBoundingClientRect(); return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top, c: getComputedStyle(i).getPropertyValue(/^x/.test(p) && i.classList.contains('x') ? '--exec' : i.classList.contains('v') ? '--pc' : '--c') }; };
    for (const [a, ap, b, bp] of JSON.parse(w.dataset.w)) {
      const s = at(a, 'out', ap), t = at(b, 'in', bp); if (!s || !t) continue;
      const k = Math.max(30, Math.abs(t.x - s.x) * 0.45), kind = /^x/.test(ap) ? 'x' : /^v/.test(ap) ? 'v' : 'a';
      d += `<path class="w${kind}" d="M${s.x} ${s.y}C${s.x + k} ${s.y} ${t.x - k} ${t.y} ${t.x} ${t.y}"${kind === 'x' ? '' : ` style="stroke:${s.c.trim()}"`}/>`;
    }
    svg.setAttribute('viewBox', `0 0 ${mx} ${my}`); svg.style.width = mx + 'px'; svg.style.height = my + 'px'; svg.innerHTML = d;
    w.style.width = mx + 'px'; w.style.height = my + 'px'; w.style.zoom = sc;
    box.style.height = Math.ceil(my * sc) + 'px';
    const left = Math.max(0, (box.clientWidth - mx * sc) / 2); w.style.marginLeft = left / sc + 'px';
    gr.classList.toggle('scroll', mx * sc > box.clientWidth + 2);
  }
  const mountGraphs = (root) => root.querySelectorAll('.gr').forEach(layout);

  /* ---------- ข้อความ → HTML ---------- */
  function inline(s) {
    const code = [];
    s = esc(s).replace(/`([^`]+)`/g, (m, c) => '\u0001' + (code.push(c) - 1) + '\u0001');
    s = s.replace(/\{\{(.+?)\}\}/g, (m, k) => `<span class="keys">${(k.length > 1 ? k.split('+') : [k]).map((x) => `<kbd>${x}</kbd>`).join('<i>+</i>')}</span>`)
      .replace(/\[\[(\w+)\]\]/g, (m, id) => chip(id))
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, u) => (u.startsWith('#/') ? `<a href="${href(u.slice(2))}">${t}</a>` : `<a href="${u}" target="_blank" rel="noopener">${t}</a>`))
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    return s.replace(/\u0001(\d+)\u0001/g, (m, i) => `<code>${code[i]}</code>`);
  }
  AC.blocks = {};                                     // @ชื่อ → ตัววาดพิเศษ (เพิ่มใน academy.js)
  function md(src) {
    const lines = src.replace(/\r/g, '').trim().split('\n'); let h = '', i = 0, k = 0;
    const run = (re, f) => { const out = []; while (i < lines.length && re.test(lines[i])) out.push(f(lines[i++])); return out.join(''); };
    while (i < lines.length) {
      const s = lines[i];
      if (!s.trim()) { i++; continue; }
      if (s.startsWith('```graph')) { const g = []; i++; while (i < lines.length && !lines[i].startsWith('```')) g.push(lines[i++]); i++; h += graph(g.join('\n')); continue; }
      let m = s.match(/^(#{2,3}) (.+)/);
      if (m) { const n = m[1].length; h += `<h${n} id="s${++k}">${inline(m[2])}</h${n}>`; i++; continue; }
      if ((m = s.match(/^@(\w+) ?(.*)/)) && AC.blocks[m[1]]) { h += AC.blocks[m[1]](m[2]); i++; continue; }
      if (/^- /.test(s)) { h += '<ul>' + run(/^- /, (x) => `<li>${inline(x.slice(2))}</li>`) + '</ul>'; continue; }
      if (/^\d+\. /.test(s)) { h += '<ol>' + run(/^\d+\. /, (x) => `<li>${inline(x.replace(/^\d+\. /, ''))}</li>`) + '</ol>'; continue; }
      if (/^\|/.test(s)) {
        const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++].replace(/^\||\|$/g, '').split('|').map((x) => x.trim()));
        const [hd, , ...bd] = rows;
        h += `<div class="tw"><table><thead><tr>${hd.map((x) => `<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>${bd.map((r) => `<tr>${r.map((x) => `<td>${inline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; continue;
      }
      if (/^!> /.test(s)) { h += `<div class="nt warn"><b>${en() ? 'Careful' : 'ระวัง'}</b><p>${inline(s.slice(3))}</p></div>`; i++; continue; }
      if (/^> /.test(s)) { h += `<div class="nt"><b>${en() ? 'Tip' : 'เกร็ด'}</b><p>${inline(s.slice(2))}</p></div>`; i++; continue; }
      h += '<p>' + inline(s) + '</p>'; i++;
    }
    return h;
  }
  Object.assign(AC, { L, other, esc, href, chip, node, graph, layout, mountGraphs, md, inline, catName, typeName, pt, en });
})();
