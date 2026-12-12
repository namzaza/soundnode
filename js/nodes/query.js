/* SoundNode — ค้นหาจุดเชื่อม (สีน้ำเงินอมม่วง)
 * ไฟล์นี้เติมนิยามโหนดลงใน DEFS ที่ js/nodes/core.js สร้างไว้ (โหลดหลัง core.js ก่อน app.js)
 */
(() => {
  'use strict';
  const { DEFS, CATS, TYPES, I, esc, nowS, ramp, FONT, fmtV, fmtHz, buildWave, noiseBuffer, COL, clearView, AudioStore, clamp, fmtT, nice, notYet, LIST, ID, isNumText, val, same, findIdx, VALUE, outOf, lname, listDo, listRO, itemParams, SIG_TYPES, SIG_MAX, sigTypeName, sigCoerce, sigParamLabel, TZ, TH_MONTH, TH_DAY, p2, tsParts, tsText, durParts, TIMER, NOTE, noteOf, logPeak, midiHz, hzMidi, toType, isList, sigType, annotate, monoBuf, rmsOf, detectPitch, parseNote, noteName, midiHub, midiStart, midiStop } = window.SN_KIT;

  /* ---------------- ค้นหาจุดเชื่อม (สีน้ำเงินอมม่วง) ---------------- */
  DEFS.getvar = {
    title: 'รับตัวแปรโหนดกราฟ', cat: 'query',
    desc: 'อ่านค่าตัวแปรกราฟ (เมนู ☰ → การจัดการตัวแปร)',
    inputs: [], outputs: [], vouts: ['ค่าตัวแปร'],
    params: [{ key: 'name', label: 'ชื่อตัวแปร', kind: 'varselect', def: '', port: true, anyval: true, type: 'str' }],
    compute(n, t, env) { const v = env.vars().find((x) => x.name === n.pe.name); return [v ? (Array.isArray(v.value) || typeof v.value === 'string' ? v.value : +v.value) : null]; },
    readout(n) { return `<b>${esc(n.pe.name) || '—'}</b> = ${nice(n.vout[0])}`; },
  };

  DEFS.getlocal = {
    title: 'รับตัวแปรเฉพาะที่', cat: 'query',
    desc: 'อ่านตัวแปรเฉพาะที่โดยไม่ต้องลากเส้น',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [{ key: 'name', label: 'ชื่อ', kind: 'localselect', def: 'x' }],
    compute(n, t, env) { return [env.locals.has(n.pe.name) ? env.locals.get(n.pe.name) : null]; },
    readout(n) { return n.vout[0] == null ? `<b>${esc(n.pe.name)}</b> ยังไม่ถูกตั้งค่า` : `<b>${esc(n.pe.name)}</b> = ${nice(n.vout[0])}`; },
  };

  DEFS.random = {
    title: 'รับจำนวนเต็มแบบสุ่ม', cat: 'query',
    desc: 'สุ่มจำนวนเต็มใหม่ทุกครั้งที่โหนดดำเนินการขอค่า',
    inputs: [], outputs: [], vouts: ['ผลลัพธ์'],
    params: [
      { key: 'lo', label: 'ขั้นต่ำ', kind: 'num', def: 1, port: true },
      { key: 'hi', label: 'ขีดจำกัด', kind: 'num', def: 10, port: true },
    ],
    compute(n, t, env) {
      if (env.pulling || n._v == null) {
        const a = Math.ceil(Math.min(+n.pe.lo, +n.pe.hi)), b = Math.floor(Math.max(+n.pe.lo, +n.pe.hi));
        n._v = a + Math.floor(Math.random() * (b - a + 1));
      }
      return [n._v];
    },
    readout(n) { return `<b>ล่าสุด</b> ${nice(n.vout[0])}`; },
  };

  DEFS.time = {
    title: 'รับเวลา', cat: 'query',
    desc: 'เวลาที่ผ่านไปตั้งแต่เปิดหน้า (วินาที)',
    inputs: [], outputs: [], vouts: ['วินาที'],
    params: [],
    compute() { return [nowS()]; },
    readout(n) { return `<b>t</b> = ${n.vout[0].toFixed(1)} s`; },
  };


  DEFS.list_get = {
    title: 'รับค่าที่สอดคล้องกับรายการ', cat: 'query',
    desc: 'อ่านค่าที่ตำแหน่ง ID (เริ่มจาก 0)',
    inputs: [], outputs: [], vouts: ['ค่า'],
    params: [LIST, { key: 'index', label: 'ID (เริ่มจาก 0)', kind: 'num', def: 0, port: true }],
    compute(n, t, env) {
      const a = env.listOf(n.pe.list), i = ID(n.pe.index);
      n._a = a; n._i = i;
      return [a && i >= 0 && i < a.length ? a[i] : null];
    },
    readout(n) { return !n._a ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : n.vout[0] == null ? `<span class="na">${esc(outOf(n._i, n._a))}</span>` : `<b>ID ${n._i}</b> = ${nice(n.vout[0])}`; },
  };

  DEFS.list_find = {
    title: 'ค้นหาและส่งคืนรายการ ID', cat: 'query',
    desc: 'หาทุก ID ที่มีค่านี้ ส่งคืนเป็นรายการ ID (ไม่พบ = รายการว่าง) พร้อม ID แรกที่พบ (ไม่พบ = −1)',
    inputs: [], outputs: [], vouts: ['รายการ ID', 'ID แรก'],
    params: [LIST, VALUE()],
    compute(n, t, env) {
      const a = env.listOf(n.pe.list); if (!a) return [null, null];
      const ids = []; a.forEach((x, i) => { if (same(x, n.pe.value)) ids.push(i); });
      if (n._ids && n._ids.length === ids.length && n._ids.every((x, i) => x === ids[i])) return [n._ids, ids.length ? ids[0] : -1];   // ผลเดิม → รายการเดิม
      n._ids = ids;
      return [ids, ids.length ? ids[0] : -1];
    },
    readout(n) {
      const ids = n.vout[0];
      return ids == null ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : !ids.length ? `ไม่พบ ${esc(nice(n.pe.value))} → <b>[ ]</b> · ID แรก −1` : `พบที่ <b>ID ${nice(ids)}</b> · ID แรก ${ids[0]}`;
    },
  };

  DEFS.list_has = {
    title: 'รายการนี้มีค่าหรือไม่', cat: 'query',
    desc: 'ตรวจว่ามีค่านี้ในรายการไหม ได้ 1 (มี) หรือ 0 (ไม่มี)',
    inputs: [], outputs: [], vouts: ['มีค่า'],
    params: [LIST, VALUE()],
    compute(n, t, env) { const a = env.listOf(n.pe.list); return [a ? (findIdx(a, n.pe.value) >= 0 ? 1 : 0) : null]; },
    readout(n) { return n.vout[0] == null ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : n.vout[0] ? `<b class="yes">มี</b> ${nice(n.pe.value)}` : `<b class="no">ไม่มี</b> ${nice(n.pe.value)}`; },
  };

  DEFS.list_len = {
    title: 'รับความยาวรายการ', cat: 'query',
    desc: 'จำนวนค่าในรายการ (ID สุดท้าย = ความยาว − 1)',
    inputs: [], outputs: [], vouts: ['ความยาว'],
    params: [LIST],
    compute(n, t, env) { const a = env.listOf(n.pe.list); return [a ? a.length : null]; },
    readout(n) { return n.vout[0] == null ? '<span class="na">ยังไม่ได้เลือกรายการ</span>' : `<b>ยาว</b> ${n.vout[0]} ค่า`; },
  };

  DEFS.ts_now = {
    title: 'รับประทับเวลาปัจจุบัน (UTC+7)', cat: 'query',
    desc: 'ประทับเวลาตอนนี้ = วินาทีนับจาก 1 ม.ค. 1970 (Unix) แสดงตามเวลาประเทศไทย',
    inputs: [], outputs: [], vouts: ['ประทับเวลา'],
    params: [{ key: 'whole', label: 'ปัดเป็นวินาทีเต็ม', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่ (มีทศนิยม)'] }],
    compute(n) { const t = Date.now() / 1000; return [n.pe.whole ? Math.floor(t) : t]; },
    readout(n) { return `<b>${esc(tsText(n.vout[0]))}</b><br><span class="na">${Math.floor(n.vout[0])}</span>`; },
  };

  DEFS.timer_state = {
    title: 'รับสถานะตัวจับเวลา', cat: 'query',
    desc: 'ดูว่าตัวจับเวลากำลังทำงานไหม อยู่ลำดับไหน รอบที่เท่าไร เหลืออีกกี่วินาที',
    inputs: [], outputs: [], vouts: ['ทำงานอยู่ (1/0)', 'ลำดับถัดไป', 'ค่าวนซ้ำปัจจุบัน', 'เหลือ (วินาที)'],
    params: [TIMER],
    compute(n, t, env) {
      const s = env.timerInfo(String(n.pe.name));
      return s ? [s.paused ? 0 : 1, s.i, s.round, Math.max(0, s.left)] : [0, -1, 0, 0];
    },
    readout(n) { return n.vout[1] < 0 ? '<span class="na">ไม่ได้ทำงาน</span>' : `${n.vout[0] ? '▶' : '❚❚'} ลำดับ ${n.vout[1]} · รอบ ${n.vout[2]} · <b>เหลือ ${n.vout[3].toFixed(1)} s</b>`; },
  };
  /* ---------------- สุ่มทศนิยม / สุ่มจากรายการ ---------------- */
  const listElem = (n, env) => { const t = (env && (env.srcType(n, 'list') || env.varType(n.params.list))) || 'list'; return (TYPES[t] && TYPES[t].list) || 'any'; };
  DEFS.random2 = {
    title: 'สุ่มทศนิยม / สุ่มจากรายการ', cat: 'query',
    desc: 'สุ่มเลขทศนิยมในช่วง หรือสุ่มหยิบหนึ่งค่าจากรายการ (สุ่มคำถาม สุ่มโน้ต สุ่มด่าน) — สุ่มใหม่ทุกครั้งที่โหนดดำเนินการขอค่า',
    inputs: [], outputs: [], vouts: ['ค่าที่สุ่มได้', 'ID ที่สุ่มได้'], rebuildOn: ['mode', 'list'],
    vtypes: (n, env) => (n.params.mode === 'pick' ? [listElem(n, env), 'int'] : ['num', 'int']),
    params: [
      { key: 'mode', label: 'สุ่มแบบ', kind: 'select', def: 'float', options: [['float', 'ทศนิยมในช่วง'], ['pick', 'หยิบจากรายการ']] },
      { key: 'lo', label: 'ต่ำสุด', kind: 'num', def: 0, port: true },
      { key: 'hi', label: 'สูงสุด', kind: 'num', def: 1, port: true },
      LIST,
      { key: 'norep', label: 'ไม่ซ้ำครั้งก่อน', kind: 'toggle', def: true, labels: ['ใช่', 'ไม่'] },
    ],
    compute(n, t, env) {
      if (!(env.pulling || n._v == null)) return n._v;
      if (n.pe.mode === 'pick') {
        const a = env.listOf(n.pe.list);
        if (!a || !a.length) { n._v = [null, -1]; return n._v; }
        let i = Math.floor(Math.random() * a.length);
        if (n.pe.norep && a.length > 1 && n._v && i === n._v[1]) i = (i + 1 + Math.floor(Math.random() * (a.length - 1))) % a.length;
        n._v = [a[i], i];
      } else {
        const lo = +n.pe.lo, hi = +n.pe.hi;
        n._v = [lo + Math.random() * (hi - lo), -1];
      }
      return n._v;
    },
    readout(n) { return n.vout[0] == null ? (n.pe.mode === 'pick' ? '<span class="na">รายการว่าง / ยังไม่ได้เลือก</span>' : notYet) : `<b>ล่าสุด</b> ${nice(n.vout[0])}${n.pe.mode === 'pick' ? ` · ID ${n.vout[1]}` : ''}`; },
  };

  /* ---------------- พจนานุกรม / ตารางข้อมูล (CSV หรือ JSON) ----------------
   * คอลัมน์แรก = คีย์ · เลือกคอลัมน์ผลลัพธ์ด้วยชื่อหัวตาราง หรือเลขคอลัมน์ (เริ่ม 1) */
  function parseCSV(s) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === '\t') { row.push(cell.trim()); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell.trim()); if (row.some((x) => x !== '')) rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    row.push(cell.trim()); if (row.some((x) => x !== '')) rows.push(row);
    return rows;
  }
  function parseTable(src) {
    const s = String(src || '').trim();
    if (/^[[{]/.test(s)) {
      try {
        const j = JSON.parse(s);
        if (Array.isArray(j)) {
          const objs = j.filter((o) => o && typeof o === 'object' && !Array.isArray(o));
          if (objs.length) { const head = Object.keys(objs[0]); return { head, rows: objs.map((o) => head.map((k) => (o[k] == null ? '' : typeof o[k] === 'object' ? JSON.stringify(o[k]) : String(o[k])))) }; }
          return { head: ['ค่า'], rows: j.map((x) => [String(x)]) };
        }
        return { head: ['คีย์', 'ค่า'], rows: Object.entries(j).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]) };
      } catch (e) { return { head: [], rows: [], err: 'JSON ไม่ถูกต้อง' }; }
    }
    const all = parseCSV(s);
    return { head: all[0] || [], rows: all.slice(1) };
  }
  DEFS.table = {
    title: 'พจนานุกรม / ตารางข้อมูล', cat: 'query',
    desc: 'เก็บข้อมูลชุดใหญ่เป็นตาราง CSV หรือ JSON แล้วค้นค่าด้วยคีย์ (คอลัมน์แรก) — ฐานข้อมูลสถานี โน้ตเพลง โจทย์ควิซ',
    inputs: [], outputs: [], vouts: ['ค่า', 'ค่าเป็นตัวเลข', 'พบคีย์', 'แถวที่ (เริ่ม 0)', 'ทั้งคอลัมน์', 'คีย์ทั้งหมด'],
    vtypes: ['str', 'num', 'bool', 'int', 'list_str', 'list_str'],
    params: [
      { key: 'data', label: 'ข้อมูล', kind: 'area', def: 'สถานี,ไฟล์ประกาศ,นาที\nสยาม,audio/station/01-siam.wav,0\nชิดลม,audio/station/02-chidlom.wav,2\nเพลินจิต,audio/station/03-phloenchit.wav,4\nนานา,audio/station/04-nana.wav,6\nอโศก,audio/station/05-asok.wav,8' },
      { key: 'load', label: 'ไฟล์', kind: 'button', text: '📂 โหลด CSV / JSON…', act: 'load' },
      { key: 'key', label: 'คีย์', kind: 'text', def: 'สยาม', port: true },
      { key: 'col', label: 'คอลัมน์ (ชื่อ/เลข)', kind: 'text', def: '2', port: true },
    ],
    // ปุ่ม 📂 (act: 'load') → อ่านไฟล์จากเครื่องลงช่องข้อมูล
    load(n, env) {
      const fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.csv,.json,.txt,.tsv,text/csv,application/json';
      fi.addEventListener('change', () => {
        const f = fi.files[0]; if (!f) return;
        f.text().then((txt) => { env.setParam(n, 'data', txt); env.toast(`โหลด ${f.name} แล้ว (${parseTable(txt).rows.length} แถว)`); });
      });
      fi.click();
    },
    compute(n) {
      if (n._src !== n.pe.data) { n._src = n.pe.data; n._tb = parseTable(n.pe.data); }
      const tb = n._tb, c = String(n.pe.col == null ? '' : n.pe.col).trim();
      let ci = tb.head.indexOf(c);
      if (ci < 0 && isFinite(c) && c !== '') ci = Math.round(+c) - 1;
      if (ci < 0 || ci >= Math.max(1, tb.head.length)) ci = Math.min(1, Math.max(0, tb.head.length - 1));
      n._ci = ci;
      const key = String(n.pe.key == null ? '' : n.pe.key).trim();
      const r = tb.rows.findIndex((row) => row[0] === key);
      const v = r >= 0 ? row(tb, r)[ci] || '' : '';
      const num = parseFloat(v);
      const colAll = tb.rows.map((x) => x[ci] || ''), keys = tb.rows.map((x) => x[0]);
      if (!n._colA || n._colA.join('\u0001') !== colAll.join('\u0001')) n._colA = colAll;   // ข้อมูลเดิม → ส่งรายการเดิม
      if (!n._keyA || n._keyA.join('\u0001') !== keys.join('\u0001')) n._keyA = keys;
      return [v, isFinite(num) ? num : 0, r >= 0 ? 1 : 0, r, n._colA, n._keyA];
    },
    readout(n) {
      const tb = n._tb; if (!tb) return notYet;
      if (tb.err) return `<span class="na">${tb.err}</span>`;
      const col = tb.head[n._ci] || `คอลัมน์ ${n._ci + 1}`;
      return `${tb.rows.length} แถว · ${tb.head.length} คอลัมน์<br>${n.vout[2] ? `<b>${esc(n.pe.key)}</b> → ${esc(col)} = <b>${esc(n.vout[0])}</b>` : `<span class="na">ไม่พบคีย์ “${esc(n.pe.key)}”</span>`}`;
    },
  };
  const row = (tb, r) => tb.rows[r] || [];

  annotate({
    getvar: { sub: 'ตัวแปร', rebuildOn: ['name'], vtypes: (n, env) => [(env && !env.srcType(n, 'name') && n.params.name && env.varType(n.params.name)) || 'any'] },
    getlocal: { sub: 'ตัวแปร', vtypes: ['any'] },
    list_get: { sub: 'รายการ', rebuildOn: ['list'], vtypes: (n, env) => [listElem(n, env)], p: { index: { type: 'int' } } },
    list_find: { sub: 'รายการ', vtypes: ['list_int', 'int'] },
    list_has: { sub: 'รายการ', vtypes: ['bool'] },
    list_len: { sub: 'รายการ', vtypes: ['int'] },
    random: { sub: 'สุ่ม', vtypes: ['int'], p: { lo: { type: 'int' }, hi: { type: 'int' } } },
    random2: { sub: 'สุ่ม' },
    time: { sub: 'เวลา' },
    ts_now: { sub: 'เวลา' },
    timer_state: { sub: 'เวลา', vtypes: ['bool', 'int', 'int', 'num'] },
    table: { sub: 'ข้อมูล' },
  });
})();
