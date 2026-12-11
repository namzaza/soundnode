/* SoundNode — โหนดกลุ่มควบคุม UI
 * ควบคุมหน้าจอที่ออกแบบในไฟล์ “การจัดการ กลุ่มควบคุม UI” (มีได้ไฟล์เดียวต่อโปรเจกต์ ทุกไฟล์กราฟใช้ร่วมกัน)
 * ช่องดัชนีเลือกจากรายการได้ หรือต่อเส้น ◆ จำนวนเต็ม (ดัชนีเลขยาว เช่น 1073741826)
 */
(() => { 'use strict';
  const { DEFS, esc, annotate } = window.SN_KIT;
  const hub = () => { try { const s = window.parent && window.parent !== window && window.parent.SN_SHELL; return s && s.uiDoc ? s : null; } catch (e) { return null; } };
  const nameOf = (idx) => { const H = hub(), d = H && H.uiDoc(), f = d && window.SN_UI && window.SN_UI.find(d, idx); return f ? (f.c || f.set).name : null; };
  const label = (idx) => { const nm = nameOf(idx); return nm ? `${esc(nm)} <span class="na">(${idx})</span>` : `ดัชนี ${idx}`; };
  // ส่งคำสั่งไปจอ UI · ไม่พบไฟล์ UI หรือไม่พบดัชนี → เตือนใน Log
  function send(n, env, fn, what) {
    const H = hub(), idx = Math.round(+n.pe.idx || 0);
    if (!H) { n._st = 'ไม่มีตัวจัดการแท็บ'; env.log(`${n.title}: เปิดผ่านแอปหลักเท่านั้น`, 'warn', n); return 0; }
    if (!H.uiDoc()) { n._st = 'ยังไม่มีไฟล์ UI'; env.log(`${n.title}: ยังไม่มีไฟล์ “การจัดการ กลุ่มควบคุม UI” — กด + ที่แถบแท็บเพื่อสร้าง`, 'warn', n); return 0; }
    if (!fn(H, idx)) { n._st = `ไม่พบดัชนี ${idx}`; env.log(`${n.title}: ไม่พบ${what} ดัชนี ${idx}`, 'warn', n); return 0; }
    n._ok = idx; n._st = null; n._cnt = (n._cnt || 0) + 1;
    return 0;
  }
  const IDX = (what, label) => ({ key: 'idx', label: label || 'ดัชนีกลุ่มควบคุม UI', kind: 'uisel', ui: what, def: 0, port: true, type: 'int' });
  const ro = (msg) => (n) => (n._st ? `<span class="no">${esc(n._st)}</span>` : n._ok != null ? `${msg(n)} · ${n._cnt} ครั้ง` : '<span class="na">รอเส้นดำเนินการ</span>');

  DEFS.ev_ui = {
    title: 'เมื่อกลุ่มควบคุม UI เกิดผล', cat: 'event',
    desc: 'ทำงานเมื่อผู้ใช้กดปุ่มบนจอ UI (คลิก หรือกดปุ่มลัดแป้นพิมพ์) — ได้ดัชนีของปุ่มและชุดที่ปุ่มนั้นอยู่',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    vouts: ['ID โหนดกราฟที่เกิดผล', 'ดัชนีชุดกลุ่มการควบคุม UI', 'ดัชนีกลุ่มควบคุม UI'], vtypes: ['int', 'int', 'int'],
    params: [{ key: 'only', label: 'เฉพาะ (0 = ทุกปุ่ม)', kind: 'uisel', ui: 'any', any: true, def: 0 }],
    on: 'uigroup',
    handle(n, d) {
      const only = Math.round(+n.params.only || 0);
      if (only && only !== d.ctrl && only !== d.set) return null;
      n.vout = [+(String(n.id).replace(/\D/g, '')) || 0, d.set, d.ctrl]; n._got = (n._got || 0) + 1;
      return 0;
    },
    readout(n) { return n._got ? `<b>กด</b> ${label(n.vout[2])} · ${n._got} ครั้ง` : '<span class="na">รอกดปุ่มบนจอ UI</span>'; },
  };

  DEFS.ui_state = {
    title: 'ตั้งค่าสถานะกลุ่มควบคุม UI', cat: 'action',
    desc: 'เปิด ปิด หรือซ่อนกลุ่มควบคุม UI (ชิ้นเดียว ทั้งเลย์เอาต์ หรือทั้งกลุ่มในคลัง)',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      IDX('any', 'ดัชนี (กลุ่ม) ควบคุม UI'),
      { key: 'state', label: 'แสดงสถานะ', kind: 'select', def: 'on', options: [['off', 'สถานะของกลุ่มควบคุม UI_ปิด'], ['on', 'สถานะของกลุ่มควบคุม UI_เปิด'], ['hide', 'สถานะของกลุ่มควบคุม UI_ซ่อน']] },
    ],
    run(n, env) { return send(n, env, (H, idx) => H.uiSet(idx, n.pe.state), 'กลุ่มควบคุม UI'); },
    readout: ro((n) => `${label(n._ok)} → <b>${{ on: 'เปิด', off: 'ปิด', hide: 'ซ่อน' }[n.pe.state]}</b>`),
  };

  DEFS.ui_libon = {
    title: 'เปิดใช้งานกลุ่มควบคุม UI ในไลบรารีกลุ่มควบคุม', cat: 'action',
    desc: 'นำกลุ่มจาก “คลังกลุ่มควบคุม UI” ขึ้นมาแสดงบนจอ (เช่น แผงผลการทดลอง หน้าต่างคำถาม)',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [IDX('lib')],
    run(n, env) { return send(n, env, (H, idx) => H.uiActivate(idx, true), 'กลุ่มในคลังกลุ่มควบคุม'); },
    readout: ro((n) => `<b>เปิดใช้งาน</b> ${label(n._ok)}`),
  };

  DEFS.ui_liboff = {
    title: 'ลบกลุ่มควบคุม UI ออกจากไลบรารีกลุ่มควบคุม', cat: 'action',
    desc: 'นำกลุ่มที่เปิดใช้งานจากคลังออกจากจอ (เปิดใหม่ได้ด้วยโหนด “เปิดใช้งาน…”)',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [IDX('lib')],
    run(n, env) { return send(n, env, (H, idx) => H.uiActivate(idx, false), 'กลุ่มในคลังกลุ่มควบคุม'); },
    readout: ro((n) => `<b>ลบออกจากจอ</b> ${label(n._ok)}`),
  };

  DEFS.ui_layout = {
    title: 'เปลี่ยนเทมเพลตกลุ่มควบคุม UI', cat: 'action',
    desc: 'สลับจอ UI ไปใช้เลย์เอาต์อื่น (เทมเพลตหน้าจอ) เช่น หน้าเมนู → หน้าทดลอง → หน้าสรุปผล',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [IDX('layout', 'ดัชนีเทมเพลต (เลย์เอาต์)')],
    run(n, env) { return send(n, env, (H, idx) => H.uiLayout(idx), 'เลย์เอาต์'); },
    readout: ro((n) => `<b>เปลี่ยนเป็น</b> ${label(n._ok)}`),
  };

  DEFS.ui_text = {
    title: 'ตั้งข้อความ / ค่าของกลุ่มควบคุม UI', cat: 'action',
    desc: 'เปลี่ยนข้อความบนกล่องข้อความหรือปุ่ม หรือค่าของแถบความคืบหน้า — เช่น แสดงความถี่ที่วัดได้บนจอ',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [
      IDX('ctrl'),
      { key: 'mode', label: 'ตั้ง', kind: 'select', def: 'text', options: [['text', 'ข้อความ'], ['value', 'ค่าแถบความคืบหน้า']] },
      { key: 'text', label: 'ข้อความ ({x} = ค่า)', kind: 'text', def: 'ความถี่ {x} Hz', port: true },
      { key: 'x', label: 'ค่า x', kind: 'num', def: 0, port: true, anyval: true },
      { key: 'dec', label: 'ทศนิยม', kind: 'num', def: 1, type: 'int' },
    ],
    run(n, env) {
      const x = n.pe.x, d = Math.max(0, Math.min(6, Math.round(+n.pe.dec || 0)));
      const xs = typeof x === 'number' ? x.toFixed(d) : Array.isArray(x) ? x.join(', ') : String(x ?? '');
      if (n.pe.mode === 'value') return send(n, env, (H, idx) => H.uiValue(idx, +x || 0), 'กลุ่มควบคุม UI');
      n._txt = String(n.pe.text ?? '').replace(/\{x\}/g, xs);
      return send(n, env, (H, idx) => H.uiText(idx, n._txt), 'กลุ่มควบคุม UI');
    },
    readout: ro((n) => (n.pe.mode === 'value' ? `${label(n._ok)} = <b>${esc(String(n.pe.x))}</b>` : `${label(n._ok)}: “${esc(n._txt || '')}”`)),
  };

  annotate({
    ev_ui: { sub: 'กลุ่มควบคุม UI' },
    ui_state: { sub: 'กลุ่มควบคุม UI' },
    ui_libon: { sub: 'กลุ่มควบคุม UI' },
    ui_liboff: { sub: 'กลุ่มควบคุม UI' },
    ui_layout: { sub: 'กลุ่มควบคุม UI' },
    ui_text: { sub: 'กลุ่มควบคุม UI' },
  });
})();
