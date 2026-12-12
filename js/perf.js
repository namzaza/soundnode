/* SoundNode — ตัวตรวจการประมวลผล (☰) หน้าต่างลอย ลากย้ายได้
 * วัดเวลาที่ SoundNode ใช้คำนวณและวาดภาพ (ทุกแท็บใช้เธรดหลักร่วมกัน) · วัดเฉพาะตอนเปิดหน้าต่างนี้
 * ข้อมูลจากแต่ละแท็บ: SoundNode.perfRead() ใน js/app.js
 */
(() => {
  'use strict';
  if (!window.SN_IS_SHELL) return;
  const SH = window.SN_SHELL, CATS = window.SN_CATS, POS = 'soundnode.perfwin', STEP = 500, KEEP = 60;   // 60 จุด × 0.5 วิ = 30 วินาที
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LV = ['สบาย', 'เริ่มหนัก', 'หนักเกินไป'], COL = ['#7fe0a8', '#f2c14e', '#f3736b'], level = (p) => (p < 40 ? 0 : p < 75 ? 1 : 2);
  let box = null, timer = 0, raf = 0, hist = [], frames = 0, at = 0, devCnt = new Map(), avg = new Map();

  const apps = () => SH.tabs().filter((t) => t.loaded && t.kind !== 'ui').map((t) => ({ t, a: SH.appOf(t.id) })).filter((x) => x.a && x.a.perfRead);
  function place(x, y) { box.style.left = Math.max(6, Math.min(x, innerWidth - box.offsetWidth - 6)) + 'px'; box.style.top = Math.max(6, Math.min(y, innerHeight - 60)) + 'px'; }
  function open() {
    if (box) return;
    box = document.createElement('div'); box.id = 'perf'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'ตัวตรวจการประมวลผล');
    box.innerHTML = `<header><b>ตัวตรวจการประมวลผล</b><button title="ปิด" aria-label="ปิด">×</button></header><div class="pb">
      <div class="pload"><b>–</b><span></span><em>ภาระที่ SoundNode ใช้</em></div><canvas></canvas><dl></dl>
      <h5>โหนดที่ใช้เวลามากที่สุด<span>ครั้ง/วิ · ms/วิ</span></h5><div class="pn"></div>
      <h5>แท็บ<span>ใช้แรงเครื่อง</span></h5><div class="pt"></div><div class="pd"></div>
      <p>ไม่ใช่ CPU ทั้งเครื่อง · เสียงประมวลผลแยกต่างหาก เบราว์เซอร์ไม่บอกเป็นรายโหนด</p></div>`;
    document.body.appendChild(box);
    let p = null; try { p = JSON.parse(localStorage.getItem(POS)); } catch (e) {}
    place(p ? p[0] : innerWidth - 360, p ? p[1] : 64);
    const h = box.querySelector('header'); let d = null;
    h.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; d = [e.clientX - box.offsetLeft, e.clientY - box.offsetTop]; h.setPointerCapture(e.pointerId); });
    h.addEventListener('pointermove', (e) => { if (d) place(e.clientX - d[0], e.clientY - d[1]); });
    const end = () => { if (!d) return; d = null; try { localStorage.setItem(POS, JSON.stringify([box.offsetLeft, box.offsetTop])); } catch (e) {} };
    h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
    h.querySelector('button').addEventListener('click', close);
    box.querySelector('.pn').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; SH.switchTo(b.dataset.t); const a = SH.appOf(b.dataset.t); if (a) a.reveal(b.dataset.n); });
    box.querySelector('.pt').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) SH.switchTo(b.dataset.t); });
    hist = []; avg.clear(); devCnt.clear(); frames = 0; at = performance.now();
    apps().forEach((x) => { x.a.perfOff(); x.a.perfRead(); });
    const loop = () => { frames++; raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop);
    timer = setInterval(read, STEP);
  }
  function close() {
    if (!box) return; box.remove(); box = null; clearInterval(timer); cancelAnimationFrame(raf);
    apps().forEach((x) => x.a.perfOff());                // ปิดหน้าต่าง = หยุดวัด
    const c = SH.current(); try { c.win.focus(); } catch (e) {}
  }
  function read() {
    const s = (performance.now() - at) / 1000, fps = frames / s; at = performance.now(); frames = 0;
    const rows = apps().map((x) => ({ ...x, r: x.a.perfRead() })).filter((x) => x.r);
    const pct = Math.min(100, rows.reduce((k, x) => k + x.r.busy, 0) / 10);
    hist.push(pct); if (hist.length > KEEP) hist.shift();
    const show = hist.slice(-4).reduce((a, b) => a + b, 0) / Math.min(4, hist.length), lv = level(show);   // เฉลี่ย 2 วินาที ตัวเลขไม่กระโดด
    const q = (k) => box.querySelector(k);
    q('.pload b').textContent = show.toFixed(0) + '%'; const w = q('.pload span'); w.textContent = LV[lv]; w.className = 'lv' + lv;
    drawHist(q('canvas'));
    const cur = rows.find((x) => x.t.cur), on = rows.filter((x) => x.r.audioOn);
    const info = [['ความลื่นของหน้าจอ', fps < 1 ? 'หน้าจอไม่ได้แสดงอยู่' : fps.toFixed(0) + ' เฟรม/วิ']];
    if (cur) info.push(['คำนวณต่อเฟรม (แท็บนี้)', `${cur.r.frame.toFixed(1)} ms · สูงสุด ${cur.r.max.toFixed(1)}`]);
    info.push(['ความหน่วงของเสียง', on.length ? Math.max(...on.map((x) => x.r.latency)).toFixed(0) + ' ms' : 'หยุดอยู่']);
    info.push(['โหนดทั้งหมด · โหนดเสียง', `${rows.reduce((k, x) => k + x.r.count, 0)} · ${rows.reduce((k, x) => k + x.r.audio, 0)}`]);
    q('dl').innerHTML = info.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

    // รายโหนด: เฉลี่ยแบบถ่วง ลำดับจะได้ไม่สลับไปมาทุกครั้ง
    const seen = new Set();
    rows.forEach((x) => x.r.nodes.forEach((n) => { const k = x.t.id + '|' + n.id, o = avg.get(k) || { ms: n.ms, runs: n.runs }; o.ms += (n.ms - o.ms) * 0.3; o.runs += (n.runs - o.runs) * 0.5; o.n = n; o.t = x.t; avg.set(k, o); seen.add(k); }));
    for (const k of [...avg.keys()]) if (!seen.has(k)) avg.delete(k);
    const top = [...avg.values()].sort((a, b) => b.ms - a.ms).slice(0, 7), max = Math.max(0.01, ...top.map((o) => o.ms)), many = rows.length > 1;
    rowsIn(q('.pn'), top.map((o) => ({ attr: `data-t="${esc(o.t.id)}" data-n="${esc(o.n.id)}" title="คลิกเพื่อไปที่โหนดนี้${many ? ' — ' + esc(o.t.name) : ''}"`, w: (o.ms / max) * 100, c: (CATS[o.n.cat] || {}).color, name: o.n.title, a: o.runs >= 0.5 ? o.runs.toFixed(0) + '×' : '', b: o.ms.toFixed(1) })));
    rowsIn(q('.pt'), rows.map((x) => ({ attr: `data-t="${esc(x.t.id)}" title="สลับไปแท็บนี้"`, w: Math.min(100, x.r.busy / 10), name: x.t.name, a: x.r.count + ' โหนด', b: (x.r.busy / 10).toFixed(0) + '%' })));
    const D = SH.devices, dv = D.list().map((d) => { const st = D.state(d.id), o = devCnt.get(d.id), r = o == null ? 0 : (st.cnt - o) / s; devCnt.set(d.id, st.cnt); return { d, st, r }; }).filter((x) => x.st.st === 'on' || x.r > 0);
    const pd = q('.pd'); if (!dv.length) pd.innerHTML = ''; else pd.innerHTML = '<h5>อุปกรณ์<span>สัญญาณเข้า/วิ</span></h5>' + dv.map((x) => `<div class="prow"><span>${esc(x.d.name)}</span><em>${x.r.toFixed(0)}</em></div>`).join('');
  }
  // แก้แถวเดิมแทนการสร้างใหม่ → คลิกระหว่างอัปเดตได้
  function rowsIn(host, L) {
    while (host.children.length > L.length) host.lastChild.remove();
    L.forEach((o, i) => {
      const html = `<button class="prow" ${o.attr}><i style="width:${o.w.toFixed(1)}%;--c:${o.c || '#c3b4f4'}"></i><span>${esc(o.name)}</span><em>${o.a}</em><em>${o.b}</em></button>`;
      let b = host.children[i]; if (!b) { host.insertAdjacentHTML('beforeend', html); return; }
      const t = document.createElement('template'); t.innerHTML = html; const n = t.content.firstChild;
      for (const at of n.attributes) b.setAttribute(at.name, at.value); b.children[0].style.cssText = n.children[0].style.cssText;
      [1, 2, 3].forEach((k) => { if (b.children[k].textContent !== n.children[k].textContent) b.children[k].textContent = n.children[k].textContent; });
    });
  }
  function drawHist(c) {
    const k = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); }
    const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
    const y = (v) => H - 3 - (v / 100) * (H - 6), x = (i) => W - ((hist.length - 1 - i) * W) / (KEEP - 1);
    g.strokeStyle = '#33333c'; g.setLineDash([3, 4]); [40, 75].forEach((v) => { g.beginPath(); g.moveTo(0, y(v)); g.lineTo(W, y(v)); g.stroke(); }); g.setLineDash([]);
    if (hist.length < 2) return;
    const col = COL[level(hist[hist.length - 1])];
    g.beginPath(); hist.forEach((v, i) => (i ? g.lineTo(x(i), y(v)) : g.moveTo(x(i), y(v)))); g.strokeStyle = col; g.lineWidth = 1.8; g.stroke();
    g.lineTo(W, H); g.lineTo(x(0), H); g.globalAlpha = 0.16; g.fillStyle = col; g.fill(); g.globalAlpha = 1;
  }
  addEventListener('resize', () => { if (box) place(box.offsetLeft, box.offsetTop); });
  window.SN_PERF = { toggle: () => (box ? close() : open()), open, close };
})();
