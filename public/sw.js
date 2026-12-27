const CACHE = 'pulpito-offline-v1'
const STATIC = [
  '/',
  '/login',
  '/manifest.webmanifest',
  '/bible/almeida-1693.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/icon-maskable-512x512.png',
  '/brand/logo.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(STATIC)).catch(() => undefined).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
  if (event.data && event.data.type === 'PREPARE_URLS' && Array.isArray(event.data.urls)) {
    event.waitUntil(
      caches.open(CACHE).then((cache) => Promise.allSettled(event.data.urls.map((u) => cache.add(u)))),
    )
  }
})

function isStaticAsset(pathname) {
  return pathname.startsWith('/_next/static')
    || pathname.startsWith('/icons/')
    || pathname.startsWith('/brand/')
    || pathname.startsWith('/bible/')
    || pathname === '/manifest.webmanifest'
    || pathname === '/favicon-32x32.png'
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Nunca armazenar respostas autenticadas da API no cache HTTP do Service Worker.
  if (url.pathname.startsWith('/api/')) return

  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })),
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      }).catch(async () => {
        const cached = await caches.match(request)
        return cached || (await caches.match('/')) || Response.redirect('/offline', 302)
      }),
    )
  }
})
