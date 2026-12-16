/* Service Worker - Quản Lý Kho Củ Sen Tươi (v51)
 * Nguyên tắc an toàn:
 * 1. Bỏ qua 100% mọi kết nối ngoài (Firebase Firestore/Auth, Google Fonts, CDN) -> tuyệt đối không gây lệch đồng bộ.
 * 2. Luôn ưu tiên mạng trước (Network-First) cho trang HTML -> mỗi lần cập nhật index.html lên GitHub Pages là máy nhận ngay bản mới.
 * 3. Khi mất mạng vẫn mở được vỏ ứng dụng từ bộ nhớ đệm cục bộ.
 */

const CACHE_NAME = 'kho-cu-sen-shell-v51';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        SHELL_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' }))
            .then((res) => {
              if (res && res.ok) return cache.put(url, res);
            })
            .catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('kho-cu-sen-shell-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Tuyệt đối không can thiệp vào Firebase, Google Auth, CDN hay các tên miền khác
  if (url.origin !== self.location.origin) return;

  // Trang chính (index.html / điều hướng): luôn ưu tiên tải bản mới nhất từ mạng trước
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', copy).catch(() => {});
            });
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match('./index.html') || caches.match('./'))
        )
    );
    return;
  }

  // Tài nguyên tĩnh cùng tên miền (manifest.json, icon-*.png): ưu tiên mạng cho manifest, đệm nhanh cho icon
  if (url.pathname.endsWith('/manifest.json')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => {}));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  if (/\/icon-\d+\.png$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy).catch(() => {}));
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
  }
});
