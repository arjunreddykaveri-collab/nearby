self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<meta name="viewport" content="width=device-width"><h2>You are offline</h2><p>Connect to the internet to use Nearby.</p>',
    { headers: { 'Content-Type': 'text/html' } })));
});
