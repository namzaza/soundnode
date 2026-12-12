/* SoundNode — ติดตั้งเป็นแอป (PWA)
 * หน้าหลัก (ไม่อยู่ในกรอบ): ลงทะเบียน sw.js · จับเหตุการณ์ “ติดตั้งได้” · รับไฟล์ที่เปิดจากเครื่อง (ดับเบิลคลิก .snode/.snproj/.snui)
 * ทุกหน้า: ปุ่ม “ติดตั้งแอป” ที่แถบบน — แสดงเมื่อติดตั้งได้ ซ่อนเมื่อติดตั้งแล้ว
 */
(() => {
  'use strict';
  const isTop = window.parent === window;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  if (isTop) {
    const P = {
      evt: null, subs: new Set(), installed: standalone(),
      ios: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
      // installed = เปิดเป็นแอปอยู่ · ready = กดติดตั้งได้ · ios = ต้องติดตั้งเองจากเมนูแชร์ · none = เบราว์เซอร์นี้ติดตั้งไม่ได้
      state() { return this.installed ? 'installed' : this.evt ? 'ready' : this.ios ? 'ios' : 'none'; },
      on(fn) { this.subs.add(fn); fn(this.state()); return () => this.subs.delete(fn); },
      emit() { for (const f of [...this.subs]) { try { f(this.state()); } catch (e) { this.subs.delete(f); } } },
      async install() {
        if (!this.evt) return this.state();
        this.evt.prompt();
        const r = await this.evt.userChoice.catch(() => ({ outcome: 'dismissed' }));
        this.evt = null; this.emit();
        return r.outcome;
      },
    };
    addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); P.evt = e; P.emit(); });
    addEventListener('appinstalled', () => { P.installed = true; P.evt = null; P.emit(); });
    window.SN_PWA = P;

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }

    // แอปที่ติดตั้งแล้ว: ดับเบิลคลิกไฟล์ .snode / .snproj / .snui ในเครื่อง → เปิดในแอป (Chrome / Edge บนคอมพิวเตอร์)
    if ('launchQueue' in window) {
      window.launchQueue.setConsumer(async (p) => {
        if (!p.files || !p.files.length) return;
        for (let i = 0; i < 100 && !(window.SN_SHELL && window.SN_SHELL.openFile); i++) await new Promise((r) => setTimeout(r, 50));
        for (const h of p.files) { try { await window.SN_SHELL.openFile(await h.getFile(), h); } catch (e) {} }
      });
    }
  }

  // ปุ่ม “ติดตั้งแอป” ในแถบบนของหน้านี้
  function mount() {
    let P = null;
    try { P = window.parent.SN_PWA || window.SN_PWA; } catch (e) { P = window.SN_PWA; }
    const top = document.querySelector('#top');
    if (!P || !top) return;
    const b = document.createElement('button');
    b.className = 'pill pwa'; b.hidden = true;
    b.innerHTML = '<svg viewBox="0 0 20 20" width="13" height="13"><path d="M10 3 V12 M6 8 L10 12 L14 8 M4 15 H16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg> ติดตั้งแอป';
    const anchor = top.querySelector('#power, .umode');
    if (anchor) top.insertBefore(b, anchor); else top.appendChild(b);
    const off = P.on((st) => {
      b.hidden = !(st === 'ready' || st === 'ios');
      b.title = st === 'ios' ? 'iPhone / iPad: กดปุ่มแชร์ ⬆ ใน Safari แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”'
        : 'ติดตั้ง SoundNode เป็นแอปบนเครื่องนี้ — มีไอคอนของตัวเอง ใช้ได้แม้ไม่มีอินเทอร์เน็ต';
    });
    addEventListener('pagehide', off);
    b.addEventListener('click', async () => {
      if (P.state() === 'ios') { alert('ติดตั้ง SoundNode บน iPhone / iPad\n\n1. เปิดเว็บนี้ใน Safari\n2. กดปุ่มแชร์ ⬆ (ด้านล่างจอ)\n3. เลือก “เพิ่มไปยังหน้าจอโฮม”'); return; }
      await P.install();
    });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mount); else mount();
})();
