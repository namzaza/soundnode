/* SoundNode — Service Worker: ให้ติดตั้งเป็นแอปและใช้งานได้แม้ไม่มีอินเทอร์เน็ต
 * ไฟล์ของแอป: ลองโหลดจากเว็บก่อน (ได้รุ่นล่าสุดเสมอเมื่อออนไลน์) → ออฟไลน์ใช้สำเนาในเครื่อง
 * ฟอนต์จาก Google Fonts: ใช้สำเนาในเครื่องก่อน (ไม่ค่อยเปลี่ยน)
 * เพิ่มไฟล์ใหม่ในแอป → เพิ่มชื่อใน FILES และเปลี่ยน VERSION
 */
const VERSION = 'soundnode-v12';
const FONTS = 'soundnode-fonts';
const FILES = [
  './', 'index.html', 'ui.html', 'manifest.webmanifest',
  'css/style.css', 'css/ui.css',
  'js/nodes/core.js', 'js/nodes/source.js', 'js/nodes/event.js', 'js/nodes/flow.js', 'js/nodes/action.js',
  'js/nodes/query.js', 'js/nodes/calc.js', 'js/nodes/process.js', 'js/nodes/analyze.js', 'js/nodes/output.js',
  'js/nodes/ui.js', 'js/nodes/device.js', 'js/nodes/board.js', 'js/nodes/macro.js', 'js/nodes/help.js',
  'js/presets.js', 'js/snfile.js', 'js/ui-runtime.js', 'js/board.js', 'js/boardfw.js', 'js/boardvm.js', 'js/devices.js', 'js/shell.js', 'js/hub.js', 'js/perf.js', 'js/app.js', 'js/ui-editor.js', 'js/pwa.js', 'js/export-app.js', 'js/player.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // ทีละไฟล์: ไฟล์ไหนโหลดไม่ได้ (เช่น ยังไม่ได้อัปโหลด) ไม่ทำให้ติดตั้งล้มทั้งหมด
    await Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== FONTS) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(FONTS), hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; } catch (err) { return new Response('', { status: 504 }); }
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    try {
      const r = await fetch(req);
      if (r.ok && r.type === 'basic') c.put(stripQuery(req, url), r.clone());   // index.html?embed=… เก็บเป็น index.html
      return r;
    } catch (err) {
      const hit = (await c.match(req)) || (await c.match(req, { ignoreSearch: true }));
      if (hit) return hit;
      if (req.mode === 'navigate') return (await c.match('index.html')) || (await c.match('./'));
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});

function stripQuery(req, url) {
  if (!url.search) return req;
  return new Request(url.origin + url.pathname);
}
