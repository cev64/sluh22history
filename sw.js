/* Service worker for the League History record book.
   Strategy:
     - navigations (the season pages): network first, cached copy as fallback
     - box score data (boxscores/*.json): network first, like the pages
     - the weekly reports (newsletters/): network first too, index and PDFs
     - the site's own stylesheets and scripts: network first as well, so a
       new page never runs with last version's CSS or JS
     - other same-origin assets: cache first, refreshed in the background
     - Google Fonts: stale-while-revalidate in a separate cache
   Bump CACHE_VERSION whenever the precache list or these rules change. */

const CACHE_VERSION = 'v98';
const SHELL_CACHE = `league-history-shell-${CACHE_VERSION}`;
const FONT_CACHE = `league-history-fonts-${CACHE_VERSION}`;

const PRECACHE = [
  './',
  './index.html',
  './alltime.html',
  './2021.html',
  './2022.html',
  './2023.html',
  './2024.html',
  './2025.html',
  './2026.html',
  './trophy.html',
  './keepers.html',
  './keepers.js',
  './draft.html',
  './draft-picks.js',
  './league-data.js',
  './allplay.js',
  './team-logos.js',
  './player-card.js?v=2',
  './rivalry.js?v=2',
  './rivalry.css?v=2',
  './pwa.js',
  './ui.js',
  './ui.css?v=2',
  './design.css?v=2',
  './chat.js',
  './chat.css',
  // The trophy room's modules and its copy of three.js. Precaching them keeps
  // the hall openable offline, the same as every other page here.
  './trophy/app.js',
  './trophy/accolades.js',
  './trophy/textures.js',
  './trophy/models.js',
  './trophy/hall.js',
  './trophy/locker.js',
  './trophy/tucker.js',
  './vendor/three.module.min.js',
  './vendor/three.core.min.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/crest.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // Tolerate individual misses so one bad entry can't fail the whole install.
    await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('league-history-') && key !== SHELL_CACHE && key !== FONT_CACHE)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

function isFontRequest(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    // Only a page falls back to the live season; a data file, stylesheet or
    // script just misses.
    const isPage = request.mode === 'navigate' || new URL(request.url).pathname.endsWith('.html');
    const cached = await cache.match(request) || (isPage ? await cache.match('./2026.html') : undefined);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  if (cached) {
    // Refresh in the background; failures here are irrelevant to the response.
    fetch(request).then((response) => {
      if (response && response.ok) cache.put(request, response.clone());
    }).catch(() => {});
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    // Opaque font responses are fine to store; they replay verbatim.
    if (response && (response.ok || response.type === 'opaque')) cache.put(request, response.clone());
    return response;
  }).catch(() => null);
  return cached || network || fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (isFontRequest(url)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Pages come from the network first, both when opened and when another page
  // reads one (the all-time page reads the live season's scores off its page),
  // so a posted week shows everywhere at once.
  if (request.mode === 'navigate' || url.pathname.endsWith('.html')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // Box scores change every week: index.json gains the new week, and the
  // roster and player files are rebuilt. Cache-first kept serving last week's
  // index, so a new week's scores never became tappable. Network first here
  // too, with the cached copy for offline.
  if (url.pathname.includes('/boxscores/')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // The weekly report PDFs and the index that says which weeks have one.
  // A new week's report is added to the index every week, and a report can
  // be rebuilt in place; cache-first would hide both until a second visit.
  if (url.pathname.includes('/newsletters/')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // The site's own CSS and JS go with the pages: served from the cache first,
  // a page fresh off the network ran with the last version's stylesheets
  // until a second load (a back button drawn as a bare grey box). Network
  // first, with the cached copy for offline. (The ?v= on the shared files'
  // links gets past a worker installed before this rule.)
  if (/\.(css|js)$/.test(url.pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});
