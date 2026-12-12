/* SoundNode — โหนดอุปกรณ์: เมาส์/นิ้ว · การเอียงเครื่อง · บอร์ดผ่าน USB · อุปกรณ์ออนไลน์ (MQTT)
 * ตัวอุปกรณ์จัดการที่หน้าหลัก (js/devices.js) · โหนดรับแค่ (ชื่ออุปกรณ์, ชื่อสัญญาณ, ค่า) แล้วให้ผู้ใช้ตรวจเองในกราฟ
 */
(() => {
  'use strict';
  const { DEFS, esc, nice, annotate } = window.SN_KIT;
  const hub = () => { try { const s = window.parent && window.parent !== window && window.parent.SN_SHELL; return (s && s.devices) || null; } catch (e) { return null; } };
  const DEV = (extra) => ({ key: 'dev', label: 'อุปกรณ์', kind: 'devsel', def: '', port: true, anyval: true, type: 'str', ...extra });
  const SIG = (extra) => ({ key: 'sig', label: 'ชื่อสัญญาณ', kind: 'devsig', def: '', port: true, anyval: true, type: 'str', ...extra });
  const sigOf = (n) => String(n.pe.sig ?? '').trim();
  const devOf = (n) => { const H = hub(); return H && H.find(n.pe.dev); };
  const ST = { off: 'ยังไม่ได้เชื่อมต่อ', wait: 'กำลังเชื่อมต่อ…', on: 'เชื่อมต่อแล้ว', error: 'เชื่อมต่อไม่ได้' };
  // เหตุผลที่โหนดขึ้นสีแดงขณะกราฟทำงาน (null = ปกติ)
  function check(n) {
    const H = hub(); if (!H) return 'เปิดผ่านแอปหลักเท่านั้น';
    if (n.pe.dev == null || n.pe.dev === '') return n.type === 'ev_device' ? null : 'ยังไม่ได้เลือกอุปกรณ์';
    const d = H.find(n.pe.dev); if (!d) return 'ไม่พบอุปกรณ์' + (n.driven.has('dev') ? ` “${String(n.pe.dev).slice(0, 24)}”` : 'ที่เลือกไว้');
    if (d.kind === 'pointer' || d.kind === 'tilt') return null;
    const s = H.state(d.id); return s.st === 'on' ? null : s.msg || ST[s.st];
  }
  const shown = (v) => (v === '' ? '<span class="na">(ไม่มีค่า)</span>' : `<b>${esc(nice(v))}</b>`);

  DEFS.ev_device = {
    title: 'เมื่อได้รับสัญญาณอุปกรณ์', cat: 'event',
    desc: 'ทำงานเมื่ออุปกรณ์ส่งสัญญาณเข้ามา ได้ชื่ออุปกรณ์ ชื่อสัญญาณ และค่า — นำไปตรวจต่อด้วย “เปรียบเทียบ” และ “สองสาขา”',
    inputs: [], outputs: [], exec: { in: false, outs: [''] },
    vouts: ['ชื่ออุปกรณ์', 'ชื่อสัญญาณ', 'ค่า'], vtypes: ['str', 'str', 'any'],
    params: [DEV({ any: true }), SIG({ label: 'เฉพาะสัญญาณ (ว่าง = ทุกสัญญาณ)' })],
    on: 'device', check,
    poll(n) { const d = devOf(n); if (d) hub().need(d.id); return null; },      // มีโหนดรอฟัง → เปิดเซนเซอร์ไว้
    handle(n, e) {
      if (n.pe.dev == null || n.pe.dev === '') { if (e.kind === 'pointer' || e.kind === 'tilt') return null; }
      else { const d = devOf(n); if (!d || d.id !== e.id) return null; }
      const s = sigOf(n); if (s && s !== e.sig) return null;
      n.vout = [e.name, e.sig, e.val]; n._got = (n._got || 0) + 1;
      return 0;
    },
    readout(n) { return n._got ? `<b>${esc(n.vout[0])}</b> · ${esc(n.vout[1] || '(ไม่มีชื่อ)')} = ${shown(n.vout[2])} · ${n._got} ครั้ง` : '<span class="na">รอสัญญาณจากอุปกรณ์</span>'; },
  };

  DEFS.dev_get = {
    title: 'รับค่าจากอุปกรณ์', cat: 'query',
    desc: 'อ่านค่าล่าสุดของสัญญาณจากอุปกรณ์ — ต่อเข้าโหนดที่มีเส้นขาว ▶ จะอ่านเฉพาะตอนโหนดนั้นทำงาน · ต่อเข้าเสียงจะอ่านตามตลอด',
    inputs: [], outputs: [], vouts: ['ค่า', 'มีค่าแล้ว'], vtypes: ['any', 'bool'],
    params: [DEV({ def: 'mouse' }), SIG({ def: 'X' })], check,
    compute(n, t, env) {
      const d = devOf(n), used = !env.usedBy || env.usedBy(n);   // usedBy: null = ไม่ได้ต่อ · 'run' = ต่อกับเส้นขาวเท่านั้น · 'live' = ต้องใช้ต่อเนื่อง
      n._use = env.usedBy ? used : 'live';
      if (!d || !used) return [null, 0];
      const H = hub(); H.need(d.id);
      if (used === 'run' && !env.pulling) return n.vout.length === 2 && n._read ? n.vout : [null, 0];
      const v = H.value(d.id, sigOf(n)); n._read = true;
      return [v, v == null ? 0 : 1];
    },
    readout(n) {
      if (!n._use) return '<span class="na">ยังไม่ได้ต่อ — ไม่อ่านค่า</span>';
      if (n._use === 'run' && !n._read) return '<span class="na">อ่านเมื่อเส้นขาว ▶ มาถึงโหนดที่ต่อไว้</span>';
      if (n.vout[0] != null) return shown(n.vout[0]) + (n._use === 'run' ? ' <span class="na">(ครั้งล่าสุดที่อ่าน)</span>' : '');
      const d = devOf(n), s = d && hub().state(d.id); return `<span class="na">${esc((s && s.msg) || 'ยังไม่มีค่าเข้ามา')}</span>`;
    },
  };

  DEFS.dev_send = {
    title: 'ส่งสัญญาณไปยังอุปกรณ์', cat: 'action',
    desc: 'ส่งชื่อสัญญาณและค่าไปยังอุปกรณ์ เช่น เปิดไฟที่บอร์ด ส่งไป SoundNode อีกเครื่อง หรือสั่งมือถือสั่น',
    inputs: [], outputs: [], exec: { in: true, outs: [''] },
    params: [DEV(), SIG({ def: 'led' }), { key: 'val', label: 'ค่า', kind: 'anyval', def: 1, port: true, anyval: true }], check,
    run(n, env) {
      const H = hub(), err = H ? H.send(n.pe.dev, n.pe.sig, n.pe.val) : 'เปิดผ่านแอปหลักเท่านั้น';
      if (err && err !== n._err) env.log(`${n.title}: ${err}`, 'warn', n);      // เหตุผลเดิมซ้ำ ๆ ไม่ต้องบันทึกทุกครั้ง
      n._err = err; if (!err) { n._cnt = (n._cnt || 0) + 1; n._sent = [sigOf(n), n.pe.val]; }
      return 0;
    },
    readout(n) { return n._err ? `<span class="no">${esc(n._err)}</span>` : n._sent ? `<b>ส่งแล้ว</b> ${esc(n._sent[0])}${n._sent[1] === '' ? '' : ' = ' + esc(nice(n._sent[1]))} · ${n._cnt} ครั้ง` : '<span class="na">รอเส้นดำเนินการ</span>'; },
  };

  annotate({ ev_device: { sub: 'อุปกรณ์' }, dev_get: { sub: 'อุปกรณ์' }, dev_send: { sub: 'อุปกรณ์' } });
})();
