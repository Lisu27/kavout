// Kavout hors ligne.
// Appli : servie depuis l'appareil (ouverture immédiate), remplacée d'un bloc à chaque nouvelle version.
// Feuilles et calendriers : réseau d'abord mais jamais plus de 5 s d'attente, sinon dernière version reçue.
// Photos des joueurs et logos : gardés après le premier affichage (1 500 au plus).
const V = 'kavout-appli-dev';            // « dev » est remplacé à la mise en ligne par l'empreinte des fichiers
const DONNEES = 'kavout-donnees', IMAGES = 'kavout-images', MAX_IMAGES = 1500;
const BASE = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'js/app.js', 'js/store.js', 'js/commun.js', 'js/donnees.js', 'js/lecteur.js', 'js/source.js', 'js/compte.js', 'js/effectifs.js', 'js/config.js', 'js/triskell.js', 'assets/eag.png',
  'icons/icon-192.png', 'icons/apple-touch-icon.png', 'fonts/Barlow-400.woff2', 'fonts/Barlow-500.woff2', 'fonts/Barlow-600.woff2', 'fonts/Barlow-700.woff2', 'fonts/BarlowCondensed-500.woff2',
  'fonts/BarlowCondensed-600.woff2', 'fonts/BarlowCondensed-700.woff2', 'fonts/BigShouldersDisplay-800.woff2', 'fonts/BigShouldersDisplay-900.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kavout-') && ![V, DONNEES, IMAGES].includes(x)).map(x => caches.delete(x)))).then(() => self.clients.claim())));

async function donnees(e) {
  const c = await caches.open(DONNEES), cle = new URL(e.request.url).pathname, garde = await c.match(cle);
  const reseau = fetch(e.request).then(async r => {
    // Un portail Wi-Fi (hôtel, stade) répond une page web à la place des données : on ne l'enregistre pas.
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('réponse inattendue');
    await c.put(cle, r.clone()); return r;
  });
  if (!garde) return reseau.catch(() => Response.error());
  e.waitUntil(reseau.catch(() => {}));
  const marque = () => new Response(garde.clone().body, { headers: { 'content-type': 'application/json', 'x-kavout': 'garde' } });
  return Promise.race([reseau, new Promise(ok => setTimeout(ok, 5000))]).then(r => r || marque(), marque);
}
async function image(e) {
  const c = await caches.open(IMAGES), garde = await c.match(e.request.url);
  if (garde) return garde;
  const r = await fetch(e.request.url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => null);
  if (!r) return fetch(e.request).catch(() => Response.error());   // site sans partage : affichée mais pas gardée
  if (r.ok) { await c.put(e.request.url, r.clone()).catch(() => {}); if (Math.random() < .02) { const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - MAX_IMAGES))) await c.delete(x); } }
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin !== location.origin) { if (['media.api-sports.io', 'r2.thesportsdb.com', 'upload.wikimedia.org'].includes(u.hostname) || (['commons.wikimedia.org', 'fr.wikipedia.org'].includes(u.hostname) && u.pathname.startsWith('/wiki/Special:FilePath/')) || (u.hostname === 'sports.bzzoiro.com' && u.pathname.startsWith('/img/'))) e.respondWith(image(e)); return; }
  if (u.pathname.includes('/data/')) { e.respondWith(donnees(e)); return; }
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request).catch(() => Response.error())));
});
