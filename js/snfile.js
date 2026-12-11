/* SoundNode — รูปแบบไฟล์ของแอป (ไฟล์เลขฐานสองแบบบีบอัด)
 *   .snode  = ไฟล์การทดลอง (กราฟ 1 แท็บ)
 *   .snproj = โปรเจกต์ (ทุกแท็บ + ไฟล์เสียง)
 *   .snui   = ไฟล์ “การจัดการ กลุ่มควบคุม UI”
 * โครงไฟล์: "SNOD" · รุ่น(1) · ชนิด(1) · แฟล็ก(1) · สำรอง(1) · ข้อมูล JSON ที่บีบอัด gzip แล้วสลับไบต์ด้วยกุญแจคงที่
 * — เปิดด้วยโปรแกรมแก้ข้อความหรือโปรแกรมแตกไฟล์ zip ไม่ได้ (ไม่ใช่การเข้ารหัสลับ แค่ไม่ให้เปิดดู/แก้ได้ง่าย)
 * อ่านไฟล์ .json แบบเก่าได้ตามเดิม
 */
(() => { 'use strict';
  const MAGIC = [0x53, 0x4e, 0x4f, 0x44];                       // "SNOD"
  const VER = 1, F_GZIP = 1, F_MASK = 2;
  const KINDS = { graph: 1, project: 2, ui: 3 };
  const KIND_OF = { 1: 'graph', 2: 'project', 3: 'ui' };
  const EXT = { graph: '.snode', project: '.snproj', ui: '.snui' };
  const ACCEPT = '.snode,.snproj,.snui,.json,application/json';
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
  const kindOf = (d) => (d && d.kind === 'project' ? 'project' : d && d.kind === 'ui' ? 'ui' : 'graph');

  const cleanName = (s, def) => (String(s || '').replace(/[\\/:*?"<>|]+/g, '-').trim() || def);
  const baseOf = (name) => String(name || '').replace(/\.(snode|snproj|snui|json)$/i, '').replace(/\.snproj$/i, '');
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
  const errText = (e) => (e && e.message === 'newer' ? 'ไฟล์นี้มาจาก SoundNode รุ่นใหม่กว่า — อัปเดตแอปก่อน'
    : e && e.message === 'nozip' ? 'เบราว์เซอร์นี้แตกไฟล์บีบอัดไม่ได้ — ลองเปิดด้วย Chrome / Edge / Firefox รุ่นใหม่' : 'ไฟล์ไม่ถูกต้อง หรือไม่ใช่ไฟล์ SoundNode');

  window.SN_FILE = { EXT, ACCEPT, encode, decode, save, baseOf, errText, download };
})();
