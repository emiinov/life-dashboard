// 日日 Hibi 離線與快速開啟（Service Worker）
// 網頁：先連網路，3 秒沒回應就先用上次的版本
// 資料：先連網路，4 秒沒回應或沒網路就用上次讀到的資料
// 圖示、外部程式庫：先用快取，背景再更新
const SHELL = 'hibi-shell-v1', DATA = 'hibi-data-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SHELL).then(c => c.addAll(['./', './index.html', './manifest.json']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => ![SHELL, DATA].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'clear-data') caches.delete(DATA); });

function timeout(ms){ return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }
async function networkFirst(req, cacheName, ms, key){
  const cache = await caches.open(cacheName);
  const net = fetch(req).then(res => { if (res && res.ok) cache.put(key || req, res.clone()); return res; });
  try { return await Promise.race([net, timeout(ms)]); }
  catch (e) { const hit = await cache.match(key || req); if (hit) { net.catch(() => {}); return hit; } return net; }
}
async function staleWhileRevalidate(req){
  const cache = await caches.open(SHELL); const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/auth/')) return;                                  // 登入相關不快取
  if (url.pathname.includes('/rest/v1/')) {                                     // Supabase 資料
    e.respondWith(networkFirst(req, DATA, 4000, new Request(req.url))); return; }
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) {        // 網頁本身
    e.respondWith(networkFirst(req, SHELL, 3000, './index.html')); return; }
  if (url.origin === location.origin || /cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith(staleWhileRevalidate(req)); }
});
