/* สถาบันนักรังสรรค์ — สร้าง academy/data/nodes.js จากนิยามโหนดจริงของแอป (../js/nodes/*.js)
 *
 * ใช้เมื่อเพิ่มหรือแก้โหนดในแอป:   node academy/tools/build-nodes.js
 * ข้อความไทยมาจากแอปโดยตรง · คำแปลอังกฤษอยู่ใน academy/tools/en.json
 * ถ้ามีข้อความใหม่ที่ยังไม่มีคำแปล ตัวสร้างจะพิมพ์รายชื่อให้ → เติมใน en.json แล้วรันใหม่
 */
'use strict';
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', '..', 'js'), OUT = path.join(__dirname, '..', 'data', 'nodes.js');
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, 'en.json'), 'utf8'));

/* ---------- โหลดนิยามโหนดโดยไม่ต้องมีเบราว์เซอร์ ---------- */
global.window = global;
global.localStorage = { getItem: () => null, setItem() {} };
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub()), set: () => true, apply: () => stub(), construct: () => stub() });
try { Object.defineProperty(global, 'navigator', { value: {}, configurable: true }); } catch (e) {}
global.document = stub();
for (const f of ['board', 'nodes/core', 'nodes/source', 'nodes/event', 'nodes/flow', 'nodes/action', 'nodes/query', 'nodes/calc', 'nodes/process', 'nodes/analyze', 'nodes/output', 'nodes/ui', 'nodes/device', 'nodes/board', 'nodes/macro', 'nodes/help', 'presets']) {
  (0, eval)(fs.readFileSync(path.join(APP, f + '.js'), 'utf8'));
}
const DEFS = window.SN_DEFS, CATS = window.SN_CATS, TYPES = window.SN_TYPES;

/* ---------- ภาษา ---------- */
const missing = new Set(), hasThai = (s) => /[ก-๙]/.test(s);
const tr = (s) => {
  if (s == null || s === '') return '';
  s = String(s);
  if (!hasThai(s)) return s;                       // ไม่มีอักษรไทย → ใช้ข้อความเดียวกันทั้งสองภาษา
  if (!EN[s]) { missing.add(s); return s; }
  return [s, EN[s]];
};

/* ---------- โหนด ---------- */
const exText = {};
for (const p of window.SN_PRESETS) for (const g of [p, p.board]) for (const n of (g && g.nodes) || []) (exText[n.type] = exText[n.type] || new Set()).add(p.id);

function typesOf(d) {
  if (typeof d.vtypes !== 'function') return d.vtypes || [];
  const params = {}; d.params.forEach((p) => { params[p.key] = p.def; });
  try { return d.vtypes({ params }, null) || []; } catch (e) { return []; }
}
function param(p) {
  const r = { k: p.key, n: tr(p.label), kind: p.kind, ty: window.SN_paramType(p) };
  if (p.port) r.port = 1;
  if (p.min != null && p.max != null && p.kind !== 'counter') r.range = [p.min, p.max];
  if (Array.isArray(p.options)) r.opts = p.options.map((o) => tr(o[1]));
  if (p.labels) r.opts = p.labels.map(tr);
  if (p.text) r.text = tr(p.text);
  if (p.hint) r.hint = tr(p.hint);
  if (p.kind === 'select' && Array.isArray(p.options)) { const o = p.options.find((x) => x[0] === p.def); if (o) r.def = tr(o[1]); }
  else if (p.kind === 'toggle' && p.labels) r.def = tr(p.labels[p.def ? 0 : 1]);
  else if (p.kind === 'toggle') r.def = p.def ? '1' : '0';
  else if (p.kind === 'area') r.def = tr(p.def);
  else if (p.def != null && p.def !== '' && typeof p.def !== 'object' && p.kind !== 'counter') r.def = tr(p.def);
  return r;
}
const NODES = {};
for (const id of Object.keys(DEFS)) {
  const d = DEFS[id]; if (d.hidden) continue;
  const ex = d.exec || {}, vt = typesOf(d);
  const n = { cat: d.cat, t: tr(d.title), sub: tr(d.sub), d: tr(d.desc), help: [].concat(d.help || []).map(tr) };
  if (d.board) n.board = 1; else if (window.SN_BOARDNODES.OK.has(id)) n.bk = 1;
  n.xi = Array.isArray(ex.ins) ? ex.ins.map(tr) : ex.in ? [''] : [];
  n.xo = (ex.outs || []).map(tr);
  n.ai = (d.inputs || []).map(tr);
  n.ao = (d.outputs || []).map(tr);
  n.vo = (d.vouts || []).map((v, i) => [tr(v), vt[i] || 'num']);
  n.p = d.params.filter((p) => p.kind !== 'hidden').map(param);
  if (d.view) { n.view = d.view; n.vh = d.viewH || 60; }
  const used = [...(exText[id] || [])]; if (used.length) n.ex = used;
  NODES[id] = n;
}
/* ---------- โหนดที่จำนวนช่องเปลี่ยนได้: ย่อช่องซ้ำ แล้วบอกเป็นข้อความแทน (more) ---------- */
const cut = (id, re, keep, more) => { const n = NODES[id]; let k = 0; n.p = n.p.filter((p) => !re.test(p.k) || k++ < keep); n.more = more; };
cut('list_make', /^i\d+$/, 3, ['กด + เพิ่มช่องค่าได้ สูงสุด 16 ช่อง', 'Press + to add more values, up to 16']);
cut('signal', /^[a-z]+\d+$/, 2, ['ช่องพารามิเตอร์ขึ้นตามสัญญาณที่เลือก สูงสุด 8 ช่อง', 'Parameter boxes follow the chosen signal, up to 8']);
NODES.ev_signal.vo = NODES.ev_signal.vo.slice(0, 2).map((v) => [v[0], 'any']);
NODES.ev_signal.more = ['จุด ◆ ออกขึ้นตามพารามิเตอร์ของสัญญาณที่เลือก สูงสุด 8 จุด', '◆ outputs follow the parameters of the chosen signal, up to 8'];
NODES.multi.xo = [['ค่า 1', 'Value 1'], ['ค่า 2', 'Value 2'], ...NODES.multi.xo];
NODES.multi.more = ['แต่ละสาขามีช่องใส่ค่าของตัวเอง กด + เพิ่มสาขา หรือ − ลบสาขา', 'Every branch has its own value box. Press + to add a branch or − to remove one'];
NODES.statemachine.xo = [['เข้า: เมนู', 'Enter: Menu'], ['ออกจาก: เมนู', 'Leave: Menu']];
NODES.statemachine.more = ['ทุกสถานะได้ทางออก 2 ทาง คือ “เข้า” และ “ออกจาก” ภาพแสดงแค่สถานะแรก', 'Every state gets two paths, “Enter” and “Leave”. The picture shows only the first state'];
for (const n of Object.values(NODES)) n.p = n.p.filter((p) => p.kind !== 'cases' && p.kind !== 'counter');
/* ---------- การทดลอง: เอาเฉพาะชื่อไทยและสูตรจากแอป (คำอธิบายสองภาษาอยู่ใน data/lessons.js) ---------- */
const EXPS = window.SN_PRESETS.map((p) => ({ id: p.id, t: p.title }));
const cats = {};
for (const k of Object.keys(CATS)) cats[k] = { c: CATS[k].color, ink: CATS[k].ink || '#fff', icon: CATS[k].icon, th: CATS[k].name };
const types = {};
for (const k of Object.keys(TYPES)) types[k] = { c: TYPES[k].color, th: TYPES[k].name, list: TYPES[k].list ? 1 : undefined };

if (missing.size) { console.error('ยังไม่มีคำแปลใน en.json:'); for (const s of missing) console.error('  ' + JSON.stringify(s)); process.exitCode = 1; }
fs.writeFileSync(OUT, '/* สร้างโดย academy/tools/build-nodes.js — อย่าแก้ไฟล์นี้ด้วยมือ */\n'
  + 'window.AC_NODES = ' + JSON.stringify(NODES) + ';\n'
  + 'window.AC_CATS = ' + JSON.stringify(cats) + ';\n'
  + 'window.AC_TYPES = ' + JSON.stringify(types) + ';\n'
  + 'window.AC_EXPS = ' + JSON.stringify(EXPS) + ';\n');
console.log(`${Object.keys(NODES).length} โหนด · ${EXPS.length} การทดลอง → ${path.relative(process.cwd(), OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
