/* SoundNode — ส่งออกโปรเจกต์เป็น “แอป” (.html ไฟล์เดียว)
 * ผู้เปิดเห็นเฉพาะจอ UI (ไฟล์ “การจัดการ กลุ่มควบคุม UI”) · กราฟทุกไฟล์ทำงานเบื้องหลัง · แก้ไขไม่ได้
 * ทุกอย่าง (โค้ด หน้าตา โปรเจกต์ ไฟล์เสียง) ถูกบีบอัดและสลับไบต์รวมเป็นก้อนเดียวในไฟล์ → เปิดดูโค้ดแล้วอ่านไม่ออก
 * ต้องเปิดแอปหลักผ่านเว็บหรือ localhost (ต้องอ่านไฟล์โค้ดของแอปมารวม)
 */
(() => {
  'use strict';
  const SH = window.SN_SHELL; if (!SH || !window.SN_IS_SHELL) return;
  const KEY = 'soundnode.xapp';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MODES = [['window', 'หน้าต่าง', 'จอ UI อยู่กลางหน้า มีกรอบ ขนาดตามที่ตั้ง'], ['fill', 'เต็มหน้าเว็บ', 'จอ UI ขยายเต็มหน้าต่างเบราว์เซอร์'], ['full', 'เต็มจอ', 'กดเริ่มแล้วเข้าโหมดเต็มจอทันที (กด Esc เพื่อออก)']];

  /* ---------- กล่องตั้งค่า ---------- */
  const NO_UI = 'ยังไม่มีไฟล์ “การจัดการ กลุ่มควบคุม UI”\nกด + ที่แถบแท็บ → การจัดการ กลุ่มควบคุม UI แล้วออกแบบจอก่อน';
  function savedOpts(d) {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    o = Object.assign({ title: SH.project || 'แอป SoundNode', mode: 'window', width: 1280, bar: true, allowFs: true, start: 'แตะเพื่อเริ่ม', layout: d.cur, bgPage: '#101013' }, o);
    if (!d.layouts.some((L) => L.idx === +o.layout)) o.layout = d.cur;
    return o;
  }
  /* ทดสอบแบบแอป: สร้างแอปจากโปรเจกต์ตอนนี้ (ไม่ดาวน์โหลด) แล้วเปิดเป็นชั้นเต็มหน้าทับตัวแก้ไข
   * — ตัวเดียวกับไฟล์ที่ส่งออกจริง (เห็นเฉพาะจอ UI กราฟทำงานจริง) + แผงบันทึกคำสั่งจากโหนดคุม UI */
  let testUrl = null;
  function closeTest() {
    const t = document.getElementById('xtest'); if (t) t.remove();
    if (testUrl) { URL.revokeObjectURL(testUrl); testUrl = null; }
    for (const f of document.querySelectorAll('#shell iframe.on')) { try { f.contentWindow.focus(); } catch (e) {} }
  }
  async function test(o) {
    const d = SH.uiDoc(); if (!d) { alert(NO_UI); return false; }
    o = Object.assign(savedOpts(d), o || {}, { debug: true, noDownload: true });
    closeTest();
    const box = document.createElement('div'); box.id = 'xtest';
    box.innerHTML = `<div class="xth"><b>🧪 ทดสอบแบบแอป</b><span>${esc(o.title)} · เหมือนไฟล์ที่ส่งออกจริง — ไฟล์กราฟในตัวแก้ไขไม่ถูกแตะ</span><button class="xtn" title="เปิดในแท็บใหม่ของเบราว์เซอร์">↗ แท็บใหม่</button><button class="xtr" title="สร้างใหม่จากโปรเจกต์ล่าสุด">↻ สร้างใหม่</button><button class="xtx" title="ปิดการทดสอบ (Esc)">✕ ปิด</button></div><div class="xtb"><div class="xtw">กำลังเตรียมแอปทดสอบ…</div></div>`;
    document.body.appendChild(box);
    box.querySelector('.xtx').addEventListener('click', closeTest);
    box.querySelector('.xtr').addEventListener('click', () => test(o));
    box.querySelector('.xtn').addEventListener('click', () => { if (testUrl) window.open(testUrl, '_blank'); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.fullscreenElement) closeTest(); });
    try {
      const r = await build(o);
      if (!document.body.contains(box)) return false;
      testUrl = URL.createObjectURL(r.blob);
      const f = document.createElement('iframe');
      f.allow = 'autoplay; fullscreen; microphone; serial; accelerometer; gyroscope; magnetometer'; f.allowFullscreen = true; f.src = testUrl;
      const b = box.querySelector('.xtb'); b.innerHTML = ''; b.appendChild(f);
      f.addEventListener('load', () => { try { f.contentWindow.focus(); f.contentWindow.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !f.contentDocument.fullscreenElement) closeTest(); }); } catch (e) {} });
      return true;
    } catch (err) {
      closeTest();
      alert('ทดสอบไม่สำเร็จ: ' + (err && err.message || err));
      return false;
    }
  }
  function open() {
    const d = SH.uiDoc();
    if (!d) { alert(NO_UI); return; }
    let o = savedOpts(d);
    const simB = SH.graphs().filter((g) => g.board === 'sim').map((g) => g.name);
    const old = document.getElementById('xapp'); if (old) old.remove();
    const box = document.createElement('div'); box.id = 'xapp';
    box.innerHTML = `<div class="xbox">
      <div class="xh"><span>📦 ส่งออกเป็นแอป (.html ไฟล์เดียว)</span></div>
      <div class="xb">
        <label class="xr"><span>ชื่อแอป (แสดงบนแท็บเบราว์เซอร์และหน้าเริ่ม)</span><input type="text" data-k="title" maxlength="80"></label>
        <div class="xr"><span>การแสดงผลบนคอมพิวเตอร์</span><div class="xmodes">${MODES.map(([m, t, h]) => `<button data-m="${m}" title="${h}"><i></i>${t}</button>`).join('')}</div></div>
        <label class="xr xw"><span>ขนาดหน้าต่าง (ความกว้าง — ย่อลงเองถ้าจอเล็กกว่า)</span><select data-k="width">${[800, 960, 1120, 1280, 1440, 1600, 1920].map((w) => `<option value="${w}">${w} px</option>`).join('')}</select></label>
        <label class="xchk xw"><input type="checkbox" data-k="bar"> แสดงแถบชื่อหน้าต่าง</label>
        <label class="xchk"><input type="checkbox" data-k="allowFs"> ให้ผู้ใช้กดสลับเต็มจอได้</label>
        <label class="xr"><span>เลย์เอาต์เริ่มต้น</span><select data-k="layout">${d.layouts.map((L) => `<option value="${L.idx}">${esc(L.name)}</option>`).join('')}</select></label>
        <label class="xr"><span>ข้อความปุ่มเริ่ม (เบราว์เซอร์ให้เล่นเสียงหลังผู้ใช้แตะจอเท่านั้น)</span><input type="text" data-k="start" maxlength="40"></label>
        <label class="xr"><span>สีพื้นหลังหน้าเว็บ (รอบหน้าต่าง)</span><input type="color" data-k="bgPage" style="height:32px;width:70px;padding:0 2px;border-radius:7px;border:1px solid #3a3a43;background:#18181c"></label>
        <div class="xnote">มือถือ/จอเล็ก จะแสดงเต็มหน้าจอเสมอ · ผู้เปิดเห็นเฉพาะจอ UI แก้ไขกราฟไม่ได้ · ไฟล์เสียงที่ใช้ถูกฝังไปด้วย · เปิดได้ไม่ต้องต่อเน็ต (ฟอนต์จะใช้ของเครื่องแทนถ้าออฟไลน์) · โค้ดในไฟล์ถูกบีบอัดและสลับไบต์ เปิดดูแล้วอ่านไม่ออก (ไม่ใช่การเข้ารหัสลับ)</div>${simB.length ? `<div class="xnote">⚠ ไฟล์ “${simB.map(esc).join('”, “')}” ยังใช้บอร์ดจำลอง แอปที่ส่งออกไม่มีที่ให้กดบอร์ดจำลอง — เลือกบอร์ดจริงที่แผงขวาของไฟล์นั้นก่อน</div>` : ''}
      </div>
      <div class="xf"><button class="test" title="เปิดแอปในแท็บใหม่ตามค่าที่ตั้งไว้ พร้อมแผงบันทึกการทำงานของโหนดคุม UI — ยังไม่ดาวน์โหลดไฟล์">🧪 ทดสอบแบบแอป</button><button class="no">ยกเลิก</button><button class="go">ส่งออก .html</button></div></div>`;
    document.body.appendChild(box);
    const q = (s) => box.querySelector(s);
    box.querySelectorAll('[data-k]').forEach((inp) => { const k = inp.dataset.k; if (inp.type === 'checkbox') inp.checked = !!o[k]; else inp.value = String(o[k]); });
    const setMode = (m) => { o.mode = m; box.querySelectorAll('.xmodes button').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); box.querySelectorAll('.xw').forEach((e) => { e.style.display = m === 'window' ? '' : 'none'; }); };
    box.querySelectorAll('.xmodes button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.m)));
    setMode(o.mode);
    const read = () => { box.querySelectorAll('[data-k]').forEach((inp) => { const k = inp.dataset.k; o[k] = inp.type === 'checkbox' ? inp.checked : inp.value; }); o.width = +o.width; o.layout = +o.layout; o.title = String(o.title || '').trim() || 'แอป SoundNode'; o.start = String(o.start || '').trim() || 'แตะเพื่อเริ่ม'; return o; };
    const close = () => box.remove();
    q('.no').addEventListener('click', close);
    box.addEventListener('pointerdown', (e) => { if (e.target === box) close(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); e.stopPropagation(); });
    q('.test').addEventListener('click', () => { read(); try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} close(); test(o); });
    q('.go').addEventListener('click', async () => {
      read(); try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
      const go = q('.go'); go.disabled = true; go.textContent = 'กำลังรวมไฟล์…';
      try { const r = await build(o); close(); alert(`ส่งออกแอปแล้ว: ${r.name}\nขนาด ${(r.size / 1024).toFixed(0)} KB · ไฟล์กราฟ ${r.graphs} ไฟล์${r.audio ? ` · ไฟล์เสียง ${r.audio} ไฟล์` : ''}\n\nดับเบิลคลิกไฟล์เพื่อเปิด ส่งให้คนอื่นได้เลย`); }
      catch (err) { go.disabled = false; go.textContent = 'ส่งออก .html'; alert('ส่งออกไม่สำเร็จ: ' + (err && err.message || err) + '\n\nต้องเปิด SoundNode ผ่านเว็บหรือ localhost (ไม่ใช่ไฟล์ file://)'); }
    });
    setTimeout(() => q('[data-k=title]').focus(), 0);
  }

  /* ---------- รวมไฟล์ ---------- */
  const get = async (p) => { const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw new Error('ไม่พบไฟล์ ' + p); return r.text(); };
  const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
  const fileName = (s) => (String(s).replace(/[\\/:*?"<>|]+/g, '-').trim() || 'แอป SoundNode') + '.html';
  function mask(b) { let s = 0x5eed50d1 >>> 0; for (let i = 0; i < b.length; i++) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; b[i] ^= s & 255; } return b; }
  const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = rej; r.readAsDataURL(blob); });

  async function build(o) {
    if (!/^https?:$/.test(location.protocol)) throw new Error('เปิดแอปหลักแบบ file:// อยู่');
    if (typeof CompressionStream !== 'function') throw new Error('เบราว์เซอร์นี้บีบอัดไฟล์ไม่ได้ — ใช้ Chrome / Edge / Firefox รุ่นใหม่');
    const proj = await SH.collect(false);
    // ไฟล์เสียงในโฟลเดอร์ audio/ ของแอปที่กราฟใช้ → ฝังไปด้วย
    const txt = JSON.stringify(proj.files);
    for (const m of txt.matchAll(/"(audio\/[^"\\]+)"/g)) {
      if (proj.audio[m[1]]) continue;
      try { const r = await fetch(encodeURI(m[1])); if (r.ok) proj.audio[m[1]] = await SH.toDataURL(await r.arrayBuffer()); } catch (e) {}
    }
    const html = await get('index.html'), css = await get('css/style.css');
    const srcs = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((s) => !/(shell|hub|pwa|export-app|player|perf|devices|boardvm|boardfw)\.js$/.test(s));
    const codes = await Promise.all(srcs.map(get));
    const top = await Promise.all(['js/ui-runtime.js', 'js/board.js', 'js/devices.js', 'js/player.js'].map(get));
    const body = html.slice(html.indexOf('<body'), html.lastIndexOf('</body>')).replace(/<script[\s\S]*?<\/script>/g, '');
    const frameHtml = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><style>${css}</style></head>${body}<script>window.SN_EMBED="__SN_EMBED__";<\/script>${codes.map((c) => `<script>${safe(c)}<\/script>`).join('')}</body></html>`;
    const payload = { v: 1, css, top, frameHtml, project: proj, opts: { title: o.title, mode: o.mode, width: o.width, bar: !!o.bar, allowFs: !!o.allowFs, start: o.start, layout: o.layout, bgPage: o.bgPage, debug: !!o.debug } };

    const raw = new TextEncoder().encode(JSON.stringify(payload));
    const gz = mask(new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));
    const data = await b64(new Blob([new Uint8Array([0x53, 0x4e, 0x4f, 0x44, 1, 9, 3, 0]), gz]));
    const bg = /^#[0-9a-f]{6}$/i.test(o.bgPage) ? o.bgPage : '#101013';
    // ตัวโหลด: ถอดก้อนข้อมูล → ใส่หน้าตา → รันตัวเล่น
    const loader = `(async()=>{const _=document,$=_.getElementById.bind(_);try{const t=$('_d').textContent.trim(),b=Uint8Array.from(atob(t),c=>c.charCodeAt(0)),x=b.slice(8);let s=1592611025;for(let i=0;i<x.length;i++){s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;x[i]^=s&255}const j=JSON.parse(await new Response(new Blob([x]).stream().pipeThrough(new DecompressionStream('gzip'))).text());$('_d').remove();const y=_.createElement('style');y.textContent=j.css;_.head.appendChild(y);window.SN_PLAYER={project:j.project,opts:j.opts,frameHtml:j.frameHtml};for(const c of j.top){const e=_.createElement('script');e.textContent=c;_.body.appendChild(e)}}catch(e){$('_b').textContent='เปิดแอปไม่ได้ — ลองใช้ Chrome, Edge, Firefox หรือ Safari รุ่นใหม่'}})();`;
    const out = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(o.title)}</title><meta name="generator" content="SoundNode">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=IBM+Plex+Sans+Thai:wght@400;500;600&display=swap" rel="stylesheet">
<style>html,body{margin:0;height:100%;background:${bg}}#_b{position:fixed;inset:0;display:grid;place-items:center;color:#8a8a95;font:14px system-ui,sans-serif}</style>
</head><body><div id="_b">กำลังโหลด…</div>
<script id="_d" type="application/octet-stream">${data}</script>
<script>${loader}</script>
</body></html>`;
    const blob = new Blob([out], { type: 'text/html' });
    const name = fileName(o.title);
    if (o.noDownload) return { name, blob, size: blob.size };
    window.SN_FILE.download(blob, name);
    return { name, size: blob.size, graphs: proj.files.filter((f) => f.kind !== 'ui').length, audio: Object.keys(proj.audio).length };
  }

  SH.exportApp = open;
  SH.testApp = test;
  SH._buildApp = build;   // ใช้ทดสอบ
})();
