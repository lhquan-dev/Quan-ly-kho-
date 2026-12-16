/* Service Worker - Quản Lý Kho Củ Sen Tươi (v52)
 * Nguyên tắc an toàn:
 * 1. Bỏ qua 100% mọi kết nối ngoài (Firebase Firestore/Auth, Google Fonts, CDN) -> tuyệt đối không gây lệch đồng bộ.
 * 2. Không chặn đường dẫn thiếu dấu "/" cuối để trình duyệt tự chuyển hướng chuẩn trên GitHub Pages.
 * 3. Dùng cache: 'no-cache' (kiểm tra ETag tức thì) cho index.html & manifest.json -> vừa tải đè lên GitHub là máy nhận ngay bản mới, không bị kẹt 10 phút bộ nhớ đệm.
 * 4. Khi mất mạng vẫn mở được vỏ ứng dụng từ bộ nhớ đệm cục bộ.
 */

const CACHE_NAME = 'kho-cu-sen-shell-v52';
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
              if (res && res.ok && !res.redirected) return cache.put(url, res);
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

  // Trang chính (chỉ bắt đường dẫn đã có dấu "/" cuối hoặc "/index.html" để tránh lỗi redirect trên GitHub Pages)
  const isMainDoc = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isMainDoc) {
    event.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          if (res && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', copy).catch(() => {});
            });
          }
          return res;
        })
        .catch(() =>
          caches.match('./index.html').then((hit) => hit || caches.match('./') || caches.match(req))
        )
    );
    return;
  }

  // manifest.json: kiểm tra ETag ngay khi có mạng, dự phòng từ bộ nhớ đệm khi mất mạng
  if (url.pathname.endsWith('/manifest.json')) {
    event.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          if (res && res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./manifest.json', copy).catch(() => {}));
          }
          return res;
        })
        .catch(() => caches.match('./manifest.json').then((hit) => hit || caches.match(req)))
    );
    return;
  }

  // Biểu tượng ứng dụng: trả nhanh từ đệm và âm thầm làm mới nền
  if (/\/icon-\d+\.png$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
          .then((res) => {
            if (res && res.ok && !res.redirected) {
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
