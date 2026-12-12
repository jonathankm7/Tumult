// Hexhold service worker: lets the game open offline, shows "your turn" alerts, and opens the right game when one is tapped.
const CACHE = 'hexhold-v1';
const SHELL = ['./', 'index.html', 'js/firebase-config.js', 'js/net.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first, so a new version shows up at once; fall back to the saved copy when offline.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});

// Push alerts sent by the Cloud Function in functions/index.js (only if you set that up).
try {
  importScripts('js/firebase-config.js');
  const cfg = self.HEXHOLD_FIREBASE || {};
  if (cfg.apiKey && !/^PASTE/.test(cfg.apiKey) && cfg.messagingSenderId) {
    importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
                  'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
    firebase.initializeApp(cfg);
    firebase.messaging().onBackgroundMessage(m => {
      const d = m.data || {};
      self.registration.showNotification(d.title || 'Your turn in Hexhold', {
        body: d.body || '', tag: d.tag || 'hexhold', icon: 'icons/icon-192.png', data: { url: d.url || './' }
      });
    });
  }
} catch (e) { /* alerts while Hexhold is open still work without this */ }

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) if (c.url.startsWith(self.registration.scope) && 'navigate' in c) return c.navigate(url).then(w => w && w.focus());
    return self.clients.openWindow(url);
  }));
});
