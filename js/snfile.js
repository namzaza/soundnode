/* SoundNode — รูปแบบไฟล์ของแอป (ไฟล์เลขฐานสองแบบบีบอัด)
 *   .snode  = ไฟล์การทดลอง (กราฟ 1 แท็บ)
 *   .snproj = โปรเจกต์ (ทุกแท็บ + ไฟล์เสียง)
การจัดการ“การจัดการ กลุ่มควบคุม UI”
 * โครงไฟล์: "SNOD" · รุ่น(1) · ชนิด(1) · แฟล็ก(1) · สำรอง(1) · ข้อมูล JSON ที่บีบอัด gzip แล้วสลับไบต์ด้วยกุญแจคงที่
 * — เปิดด้วยโปรแกรมแก้ข้อความหรือโปรแกรมแตกไฟล์ zip ไม่ได้ (ไม่ใช่การเข้ารหัสลับ แค่ไม่ให้เปิดดู/แก้ได้ง่าย)
 * อ่านไฟล์ .json แบบเก่าได้ตามเดิม
 */
(() => { 'use strict';
  const MAGIC = [0x53, 0x4e, 0x4f, 0x44];                       // "SNOD"
  const VER = 1, F_GZIP = 1, F_MASK = 2;
  const KINDS = { graph: 1, project: 2, ui: 3, pack: 4 };
  const KIND_OF = { 1: 'graph', 2: 'project', 3: 'ui', 4: 'pack' };
  const EXT = { graph: '.snode', project: '.snproj', ui: '.snui', pack: '.snpack' };
  const ACCEPT = '.snode,.snproj,.snui,.snpack,.json,application/json';
  const canZip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

  // สลับไบต์ด้วยลำดับสุ่มเทียม (xorshift) — ใช้ซ้ำอีกครั้งก็ได้ค่าเดิมคืน
  function mask(bytes) {
    let s = 0x5eed50d1 >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      bytes[i] ^= s & 0xff;
    }
    return bytes;
  }
  const pipe = async (bytes, Stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer());

  async function encode(obj, kind) {
    let body = new TextEncoder().encode(JSON.stringify(obj)), flags = F_MASK;
    if (canZip) { body = await pipe(body, CompressionStream); flags |= F_GZIP; }
    mask(body);
    const head = new Uint8Array([...MAGIC, VER, KINDS[kind] || 0, flags, 0]);
    return new Blob([head, body], { type: 'application/octet-stream' });
  }

  // อ่านไฟล์ (File/Blob/ArrayBuffer) → { data, kind, legacy }
  async function decode(src) {
    const buf = new Uint8Array(src instanceof ArrayBuffer ? src : await src.arrayBuffer());
    const isSN = buf.length > 8 && MAGIC.every((b, i) => buf[i] === b);
    if (!isSN) {                                                   // ไฟล์ .json แบบเก่า
      const data = JSON.parse(new TextDecoder().decode(buf).replace(/^﻿/, ''));
      return { data, kind: kindOf(data), legacy: true };
    }
    if (buf[4] > VER) throw new Error('newer');
    const flags = buf[6];
    let body = buf.slice(8);
    if (flags & F_MASK) mask(body);
    if (flags & F_GZIP) {
      if (!canZip) throw new Error('nozip');
      body = await pipe(body, DecompressionStream);
    }
    const data = JSON.parse(new TextDecoder().decode(body));
    return { data, kind: KIND_OF[buf[5]] || kindOf(data), legacy: false };
  }
  const kindOf = (d) => (d && d.kind === 'project' ? 'project' : d && d.kind === 'ui' ? 'ui' : d && d.kind === 'pack' ? 'pack' : 'graph');

  const cleanName = (s, def) => (String(s || '').replace(/[\\/:*?"<>|]+/g, '-').trim() || def);
  const baseOf = (name) => String(name || '').replace(/\.(snode|snproj|snui|snpack|json)$/i, '').replace(/\.snproj$/i, '');
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  // บันทึกเป็นไฟล์ → คืนชื่อไฟล์
  async function save(obj, kind, name) {
    const fname = cleanName(baseOf(name), 'soundnode') + EXT[kind];
    download(await encode(obj, kind), fname);
    return fname;
  }
  /* ---------- บันทึกทับไฟล์เดิม: จำตัวชี้ไฟล์ (handle) ต่อเอกสารไว้ใน IndexedDB → เปิดเว็บใหม่ก็ยังทับไฟล์เดิมได้ ---------- */
  const canOver = typeof window.showSaveFilePicker === 'function' && window.isSecureContext;
  const hdb = () => new Promise((res) => {
    try { const r = indexedDB.open('soundnode.handles', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
  });
  const hdo = async (mode, fn) => { const d = await hdb(); if (!d) return null; return new Promise((res) => { let q; const done = (v) => { d.close(); res(v); }; try { const t = d.transaction('h', mode); q = fn(t.objectStore('h')); t.oncomplete = () => done(q && q.result); t.onerror = t.onabort = () => done(null); } catch (e) { done(null); } }); };
  const handles = {
    get: (k) => hdo('readonly', (s) => s.get(k)),
    set: (k, h) => (h ? hdo('readwrite', (s) => s.put(h, k)) : handles.del(k)),
    del: (k) => hdo('readwrite', (s) => s.delete(k)),
  };
  const TYPE_TH = { graph: 'ไฟล์การทดลอง SoundNode', project: 'โปรเจกต์ SoundNode', ui: 'ไฟล์ UI ของ SoundNode', pack: 'ชุดส่งออก SoundNode' };
  const MIME = 'application/x-soundnode';
  // obj = ข้อมูล หรือฟังก์ชัน (ชื่อไฟล์ที่เลือก) => ข้อมูล
  // key = เอกสารไหน ('doc:…', 'project', 'ui', …) · opt.as = เลือกไฟล์ใหม่เสมอ
  // คืน { name, how: 'over' ทับไฟล์เดิม | 'new' ไฟล์ที่เพิ่งเลือก | 'download' } หรือ null เมื่อผู้ใช้ยกเลิก
  async function saveTo(obj, kind, name, key, opt = {}) {
    if (!canOver) return { name: await save(await (typeof obj === 'function' ? obj() : obj), kind, name), how: 'download' };
    let h = opt.as || !key ? null : await handles.get(key), how = 'over';
    if (h) {
      try {
        if (await h.queryPermission({ mode: 'readwrite' }) !== 'granted' && await h.requestPermission({ mode: 'readwrite' }) !== 'granted') return null;
        await h.getFile();                                         // ไฟล์ถูกย้าย/ลบไปแล้ว → เลือกที่เก็บใหม่
      } catch (e) { h = null; }
    }
    if (!h) {
      how = 'new';
      try { h = await window.showSaveFilePicker({ suggestedName: cleanName(baseOf(name), 'soundnode') + EXT[kind], types: [{ description: TYPE_TH[kind], accept: { [MIME]: [EXT[kind]] } }] }); }
      catch (e) { if (e && e.name === 'AbortError') return null; throw e; }
    }
    const blob = await encode(await (typeof obj === 'function' ? obj(h.name) : obj), kind);
    const w = await h.createWritable();                            // เขียนลงไฟล์ชั่วคราวก่อน ปิดแล้วจึงแทนที่ — ไฟดับกลางคันไฟล์เดิมไม่เสีย
    try { await w.write(blob); await w.close(); } catch (e) { try { await w.abort(); } catch (x) {} throw e; }
    if (key) await handles.set(key, h);
    return { name: h.name, how };
  }
  // เปิดไฟล์พร้อมตัวชี้ (บันทึกทับได้ทันที) → { file, handle } · null = ยกเลิก · undefined = เบราว์เซอร์ไม่รองรับ ให้ใช้ <input type=file>
  async function pick() {
    if (typeof window.showOpenFilePicker !== 'function' || !window.isSecureContext) return undefined;
    try {
      const [h] = await window.showOpenFilePicker({ types: [{ description: 'ไฟล์ SoundNode', accept: { [MIME]: ['.snode', '.snproj', '.snui', '.snpack'], 'application/json': ['.json'] } }] });
      return { file: await h.getFile(), handle: h };
    } catch (e) { if (e && e.name === 'AbortError') return null; throw e; }
  }
  const howText = (r) => (r.how === 'over' ? `บันทึกทับ ${r.name} แล้ว` : r.how === 'new' ? `บันทึกเป็น ${r.name} แล้ว — ครั้งต่อไปจะทับไฟล์นี้` : `ดาวน์โหลดไฟล์ ${r.name} แล้ว`);

  const errText = (e) => (e && e.message === 'newer' ? 'ไฟล์นี้มาจาก SoundNode รุ่นใหม่กว่า — อัปเดตแอปก่อน'
    : e && e.message === 'nozip' ? 'เบราว์เซอร์นี้แตกไฟล์บีบอัดไม่ได้ — ลองเปิดด้วย Chrome / Edge / Firefox รุ่นใหม่' : 'ไฟล์ไม่ถูกต้อง หรือไม่ใช่ไฟล์ SoundNode');

  window.SN_FILE = { EXT, ACCEPT, encode, decode, save, saveTo, pick, handles, canOver, howText, baseOf, errText, download };
})();
