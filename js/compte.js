// Comptes de la cellule et partage automatique des avis (serveur privé Supabase, sans bibliothèque).
// Hors ligne : tout se lit et s'écrit sur l'appareil, puis part au serveur dès que le réseau revient.
import { CONFIG } from './config.js';
import * as S from './store.js';
import * as E from './effectifs.js';
const SESS = 'kavout.session', SYNC = 'kavout.sync', URLS = CONFIG.url.trim().replace(/\/+$/, ''), CLE = CONFIG.cle.trim();
const JOURS_SANS_CONTACT = 30;
let ses = lire(SESS), sync = lire(SYNC) || { seq: 0, vus: {} }, enCours = null, minuterie = null, ecouteurs = [], erreurs = 0;
export const etat = { texte: '', bloque: '', dernier: sync.dernier || 0 };
function lire(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (_) { return null; } }
const garder = () => { sync.dernier = etat.dernier; try { localStorage.setItem(SYNC, JSON.stringify(sync)); } catch (_) { dispatchEvent(new CustomEvent('kavout-plein')); } };
const garderSes = () => ses ? localStorage.setItem(SESS, JSON.stringify(ses)) : localStorage.removeItem(SESS);
export const actif = () => !!(URLS && CLE);
export const connecte = () => !!(ses?.membre && ses.membre.actif);
export const membre = () => ses?.membre || null;
export const admin = () => !actif() || ses?.membre?.role === 'admin';
export const perime = () => connecte() && Date.now() - (ses.contact || 0) > JOURS_SANS_CONTACT * 864e5;
export const surEtat = f => ecouteurs.push(f);
const dire = t => { etat.texte = t; ecouteurs.forEach(f => f()); };
class Refus extends Error { constructor(m, code) { super(m); this.code = code; } }

async function appel(chemin, { methode = 'GET', corps, jeton, signal } = {}) {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 20000); signal?.addEventListener('abort', () => ab.abort());
  try {
    return await fetch(URLS + chemin, { method: methode, signal: ab.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      headers: { apikey: CLE, ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...(corps !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: corps !== undefined ? JSON.stringify(corps) : undefined });
  } finally { clearTimeout(t); }
}
const json = async r => { if (!/json/.test(r.headers.get('content-type') || '')) throw new Error('réponse inattendue'); return r.json(); };   // portail Wi-Fi
function poserJetons(d) { ses = { ...(ses || {}), acces: d.access_token, suite: d.refresh_token, fin: Date.now() + (d.expires_in || 3600) * 1000 }; garderSes(); }
let renouvellement = null;
async function jeton(force) {
  if (!ses?.suite) throw new Refus('session', 401);
  if (!force && ses.acces && Date.now() < ses.fin - 60000) return ses.acces;
  return renouvellement ||= (async () => {
    const faire = async () => {
      const l = lire(SESS); if (l?.suite && l.suite !== ses?.suite) { ses = l; if (Date.now() < ses.fin - 60000) return ses.acces; }   // un autre onglet vient de le faire
      const r = await appel('/auth/v1/token?grant_type=refresh_token', { methode: 'POST', corps: { refresh_token: ses.suite } });
      if ([400, 401, 403].includes(r.status)) { await json(r); throw new Refus('session', 401); }
      if (!r.ok) throw new Error('serveur ' + r.status);
      poserJetons(await json(r)); return ses.acces;
    };
    try { return navigator.locks ? await navigator.locks.request('kavout-jeton', faire) : await faire(); } finally { renouvellement = null; }
  })();
}
async function avecJeton(chemin, o = {}) {
  let r = await appel(chemin, { ...o, jeton: await jeton() });
  if (r.status === 401) r = await appel(chemin, { ...o, jeton: await jeton(true) });
  return r;
}
export const relais = (chemin, signal) => avecJeton('/functions/v1/kavout?bsd=' + encodeURIComponent(chemin), { signal });

/* ---------- connexion */
async function lireMembre() {
  const r = await avecJeton('/rest/v1/membres?select=uid,id,nom,role,actif,doit_changer,email');
  if (r.status === 401) throw new Refus('session', 401);
  if (!r.ok) throw new Error('serveur ' + r.status);
  const l = await json(r); if (!Array.isArray(l)) throw new Error('réponse inattendue');
  const uid = jwt(ses.acces)?.sub, m = l.find(x => x.uid === uid) || null;
  equipe = l; return m;
}
export let equipe = [];
const jwt = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (_) { return null; } };
/** Renvoie '' si tout va bien, sinon la raison à afficher. `reprendre(nom)` demande l'accord pour les notes déjà présentes. */
export async function connexion(email, passe, reprendre) {
  let r; const avant = S.moi();
  try { r = await appel('/auth/v1/token?grant_type=password', { methode: 'POST', corps: { email: email.trim().toLowerCase(), password: passe } }); } catch (_) { return 'Pas de réseau : la première connexion demande internet.'; }
  if (r.status === 429) return 'Trop d\'essais : attends quelques minutes.';
  if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 422) return 'Adresse ou mot de passe incorrect, ou compte coupé.';
  if (!r.ok) return 'Le serveur de la cellule ne répond pas. Réessaie dans un instant.';
  const ancienne = ses;
  try {
    poserJetons(await json(r)); const m = await lireMembre();
    if (!m || !m.actif) { ses = null; garderSes(); return 'Ce compte n\'a pas accès à Kavout. Vois avec l\'administrateur.'; }
    if (avant && avant.uid && avant.uid !== m.uid) { S.effacerAppareil(); sync = { seq: 0, vus: {} }; }   // l'appareil servait à un autre compte
    else if (avant && !avant.uid) { if (reprendre(avant.nom)) S.adopter(avant.id, m); else S.effacerAppareil(); sync = { seq: 0, vus: {} }; }
    ses.membre = m; ses.contact = Date.now(); garderSes(); etat.bloque = ''; S.compte(m); garder();
    synchroniser(); return '';
  } catch (_) { ses = ancienne; garderSes(); return 'Le serveur de la cellule ne répond pas. Réessaie dans un instant.'; }
}
export async function changerPasse(nouveau) {
  try {
    const r = await avecJeton('/auth/v1/user', { methode: 'PUT', corps: { password: nouveau } });
    if (!r.ok) { const d = await json(r).catch(() => ({})); return /same/i.test(d.error_code || d.msg || '') ? 'Choisis un mot de passe différent de l\'ancien.' : /reauth/i.test(d.error_code || d.msg || '') ? 'Déconnecte-toi, reconnecte-toi, puis recommence.' : 'Mot de passe refusé : plus long ou plus varié.'; }
    await avecJeton('/rest/v1/rpc/mot_de_passe_change', { methode: 'POST', corps: {} });
    ses.membre.doit_changer = false; garderSes(); return '';
  } catch (_) { return 'Pas de réseau : réessaie plus tard.'; }
}
/* ---------- mot de passe oublié : un lien par e-mail, valable une fois */
let recup = null, retourErreur = '';
export const EXPIRE = 'expire';
/** Le lien du courrier revient sur le site avec ses jetons après le « # » : on les garde en mémoire seulement et on les retire de l'adresse. */
(function lireRetour() {
  if (!actif() || !/(^#|&)(access_token|error)=/.test(location.hash)) return;
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('type') === 'recovery' && p.get('access_token')) recup = { acces: p.get('access_token'), email: jwt(p.get('access_token'))?.email || '', fin: Date.now() + (+p.get('expires_in') || 3600) * 1000 };
  else if (p.get('error')) retourErreur = 'Ce lien a expiré ou a déjà servi. Demande-en un nouveau.';
  else return;
  history.replaceState(null, '', location.pathname + location.search);
})();
export const recuperation = () => recup && Date.now() < recup.fin ? recup : null;
export const retourEnErreur = () => { const t = retourErreur; retourErreur = ''; return t; };
/** Demande le courrier. Le serveur répond pareil que l'adresse ait un compte ou non : on ne le devine pas. */
export async function demanderRecuperation(email) {
  try {
    const r = await appel('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.origin + location.pathname), { methode: 'POST', corps: { email: email.trim().toLowerCase() } });
    if (r.status === 429) return 'Trop de demandes : attends quelques minutes.';
    return r.ok ? '' : 'Le serveur de la cellule ne répond pas. Réessaie dans un instant.';
  } catch (_) { return 'Pas de réseau : la demande a besoin d\'internet.'; }
}
/** Enregistre le nouveau mot de passe avec le jeton du lien. Ne connecte pas : on se connecte ensuite normalement. */
export async function nouveauPasseRecup(nouveau) {
  const r0 = recuperation(); if (!r0) return EXPIRE;
  try {
    const r = await appel('/auth/v1/user', { methode: 'PUT', corps: { password: nouveau }, jeton: r0.acces });
    if (r.status === 401 || r.status === 403) { recup = null; return EXPIRE; }
    if (!r.ok) { const d = await json(r).catch(() => ({})); return /same/i.test(d.error_code || d.msg || '') ? 'Choisis un mot de passe différent de l\'ancien.' : 'Mot de passe refusé : plus long ou plus varié.'; }
    recup = null; return '';
  } catch (_) { return 'Pas de réseau : réessaie plus tard.'; }
}
/** Données privées gardées sur l'appareil : feuilles BSD et effectifs. */
async function oublierFeuilles() { E.oublier(); try { const c = await caches.open('kavout-donnees'); for (const k of await c.keys()) if (/\/data\/(bsd|prive)\//.test(k.url)) await c.delete(k); } catch (_) { /* ignoré */ } }
/** Efface tout de l'appareil. */
export async function deconnexion() {
  const s = ses; ses = null; sync = { seq: 0, vus: {} }; etat.dernier = 0; clearTimeout(minuterie); S.effacerAppareil(); await oublierFeuilles();
  if (s?.acces) appel('/auth/v1/logout?scope=local', { methode: 'POST', jeton: s.acces }).catch(() => {});
}
function verrouiller(raison, effacer) {
  etat.bloque = raison; clearTimeout(minuterie);
  if (effacer) { ses = null; sync = { seq: 0, vus: {} }; S.effacerAppareil(); oublierFeuilles(); } else if (ses) { delete ses.acces; delete ses.suite; if (ses.membre) ses.membre = { ...ses.membre, actif: false }; garderSes(); }
  dire('Accès fermé');
}

/* ---------- partage automatique */
const k = (t, id) => t + '/' + id;
export function enAttente() { let n = 0; if (connecte()) for (const [t, r] of S.chaque()) if (!local(t, r) && sync.vus[k(t, r.id)] !== r.maj) n++; return n; }
/** Le match d'exemple reste sur l'appareil, comme les entrées seulement affichées d'après l'ancien format (« repris »). */
const local = (t, r) => r.repris || r.id.startsWith('perso-exemple') || r.id.startsWith('m-exemple-') || /(^|\|)m-exemple-/.test(r.id);
const envoyable = r => r.id.length < 300 && JSON.stringify(r).length < 390000;
export function synchroniser() { if (!actif() || !connecte() || !ses.suite) return Promise.resolve(); return enCours ||= tour().finally(() => { enCours = null; }); }
async function tour() {
  if (navigator.onLine === false) { dire(attente()); return; }
  try {
    const m = await lireMembre();
    if (!m) return verrouiller('Ce compte n\'a plus accès à Kavout.', false);
    if (!m.actif) return verrouiller('Ce compte a été coupé par l\'administrateur. Les données de cet appareil ont été effacées.', true);
    if (m.nom !== ses.membre.nom || m.role !== ses.membre.role) S.compte(m);
    ses.membre = m; ses.contact = Date.now(); garderSes();
    let recus = 0, refuses = 0;
    const envoyer = async sale => {
      for (let i = 0; i < sale.length;) {
        const lot = []; let o = 0; while (i < sale.length && lot.length < 200 && o < 1500000) { o += JSON.stringify(sale[i][1]).length; lot.push(sale[i++]); }
        const copies = lot.map(([type, r]) => ({ type, data: JSON.parse(JSON.stringify(r)) })), r = await avecJeton('/rest/v1/rpc/pousser', { methode: 'POST', corps: { p: copies } });
        if (!r.ok) throw new Error('serveur ' + r.status);
        const d = await json(r), envoye = new Map(copies.map(x => [k(x.type, x.data.id), x.data.maj]));
        for (const x of d.pris || []) { const c = k(x.type, x.id); sync.vus[c] = x.maj; for (const [t, q] of lot) if (t === x.type && q.id === x.id && q.maj === envoye.get(c) && q.maj !== x.maj) S.dater(t, q.id, x.maj); }
        // Liste prise : relue au prochain tour, car le serveur tranche « membres ». Les changements de partage appliqués ne se rejouent pas.
        for (const { type, data } of copies) if (type === 'liste' && (d.pris || []).some(x => x.type === type && x.id === data.id)) {
          sync.listes = sync.listes?.filter(i => i !== data.id);
          const r = S.brut(type, data.id); if (!data.partage || !r?.partage) continue;
          for (const [m, v] of Object.entries(data.partage)) if (r.partage[m] === v) delete r.partage[m];
          if (!Object.keys(r.partage).length) delete r.partage;
          recus++;
        }
        for (const x of d.refus || []) { const id = x.data?.id || x.id; refuses++; S.imposer(x.type, id, x.data); if (x.data) sync.vus[k(x.type, id)] = x.data.maj; recus++; }
      }
    };
    const aEnvoyer = () => [...S.chaque()].filter(([t, r]) => !local(t, r) && sync.vus[k(t, r.id)] !== r.maj && envoyable(r));
    const lignes = async chemin => { const out = []; for (;;) {
      const r = await avecJeton(`${chemin}&limit=1000&offset=${out.length}`); if (!r.ok) throw new Error('serveur ' + r.status);
      const l = await json(r); if (!Array.isArray(l)) throw new Error('réponse inattendue'); out.push(...l); if (l.length < 1000) return out;
    } };
    // Saisies d'une version d'avant (« liste.items ») : envoyées avant de lire, sinon une version plus récente de la liste les remplacerait.
    const vieilles = aEnvoyer().filter(([t, r]) => t === 'liste' && r.items?.length);
    await envoyer(vieilles); for (const [, r] of vieilles) { r.items = []; recus++; }
    // Listes visibles à cet instant : une liste retirée s'efface de l'appareil ; une qui apparaît se lit en entier (ses « seq » sont passés).
    const vues = (await lignes('/rest/v1/recs?select=id&type=eq.liste&order=id.asc')).map(x => x.id), connues = new Set(sync.listes);
    const perdues = new Set([...S.chaque()].filter(([t, r]) => t === 'liste' && !vues.includes(r.id) && (connues.has(r.id) || sync.vus[k(t, r.id)] !== undefined)).map(([, r]) => r.id));
    if (perdues.size) {
      for (const [t, r] of [...S.chaque()]) if ((t === 'liste' || t === 'entree') && perdues.has(r.id.split('|')[0])) { S.imposer(t, r.id, null); delete sync.vus[k(t, r.id)]; }
      S.enregistrer();
    }
    for (const id of vues) if (!connues.has(id)) {
      const q = encodeURIComponent(id);
      for (const { type, data } of await lignes(`/rest/v1/recs?select=type,data&type=in.(liste,entree)&or=(id.eq.${q},id.like.${q}%7C*)&order=type.asc,id.asc`)) {
        const c = k(type, data.id), a = S.brut(type, data.id);
        if (a && !a.repris && sync.vus[c] !== a.maj && a.maj > data.maj) continue;   // saisie d'ici, plus récente : elle partira
        S.imposer(type, data.id, data); sync.vus[c] = data.maj; recus++;
      }
    }
    sync.listes = vues;
    const recevoir = async () => { for (;;) {
      const r = await avecJeton(`/rest/v1/recs?select=type,data,seq&seq=gt.${sync.seq}&order=seq.asc&limit=500`);
      if (!r.ok) throw new Error('serveur ' + r.status);
      const l = await json(r); if (!Array.isArray(l)) throw new Error('réponse inattendue'); if (!l.length) break;
      const d = { recs: {} }; for (const x of l) { const v = x.data; if (!v?.id) continue; (d.recs[x.type] ||= {})[v.id] = v; sync.vus[k(x.type, v.id)] = v.maj; sync.seq = Math.max(sync.seq, x.seq); }
      recus += S.fusionner(d, true); if (l.length < 500) break;
    } };
    await recevoir();
    try { await E.recevoir(async c => { const r = await avecJeton(c); if (!r.ok) throw new Error('serveur ' + r.status); return json(r); }); }
    catch (err) { if (err.code === 401) throw err; /* table pas encore en place, ou réseau coupé : la copie de l'appareil reste */ }
    if (m.role === 'admin' || m.role === 'recruteur') recus += E.reunir(m.role === 'admin', m.id);
    const sale = aEnvoyer();
    // Les nouvelles places avant les effacements, et une liste avant ses entrées.
    sale.sort((a, b) => !!a[1].suppr - !!b[1].suppr || (b[0] === 'liste') - (a[0] === 'liste'));
    await envoyer(sale);
    if (sale.length) await recevoir();
    etat.dernier = Date.now(); erreurs = 0; garder();
    if (recus) S.enregistrer();
    if (refuses) dispatchEvent(new CustomEvent('kavout-refus', { detail: refuses }));
    dire('À jour avec la cellule');
  } catch (err) {
    if (err.code === 401) return verrouiller('Ta session a expiré : reconnecte-toi. Tes notes sont gardées sur cet appareil.', false);
    garder(); erreurs++; dire(attente());
  }
}
const attente = () => { const n = enAttente(); return n ? `${n} élément${n > 1 ? 's' : ''} à envoyer dès que possible` : 'Cellule : hors ligne'; };
/** Quelques secondes après une note, pas à chaque lettre. */
export function bientot() { if (!actif() || !connecte()) return; clearTimeout(minuterie); minuterie = setTimeout(synchroniser, Math.min(60000, 4000 * (1 + erreurs))); }

/* ---------- gestion des comptes (administrateur) */
export async function chargerEquipe() { try { await lireMembre(); return equipe; } catch (_) { return equipe; } }
export async function gerer(corps) {
  try { const r = await avecJeton('/functions/v1/kavout', { methode: 'POST', corps }); const d = await json(r).catch(() => ({})); return r.ok ? '' : d.erreur || 'Le serveur a refusé.'; }
  catch (_) { return 'Pas de réseau, ou fonction « kavout » pas encore installée sur le serveur.'; }
}
/** Bouton « Synchroniser » : demande au service d'app_scout d'envoyer tout de suite (admin et recruteur). Renvoie le message à afficher. */
export const peutDemanderSynchro = () => connecte() && ['admin', 'recruteur'].includes(ses.membre.role);
export async function demanderSynchro() {
  try {
    const r = await avecJeton('/rest/v1/rpc/demander_synchro', { methode: 'POST', corps: {} });
    if (r.status === 404) return 'Pas encore disponible : le serveur n\'est pas à jour.';
    if (!r.ok) return 'Le serveur a refusé la demande.';
    return (await json(r)).deja ? 'Déjà demandé, envoi dans la minute' : 'Demandé, envoi dans la minute';
  } catch (_) { return 'Pas de réseau : réessaie plus tard.'; }
}
export async function verifierRelais() { const r = await relais('/api/v2/leagues/?limit=200'); return r.status; }
/** Mot de passe de départ lisible, donné une fois à la personne, qui doit le changer. */
export function passeDepart() { const a = 'abcdefghjkmnpqrstuvwxyz23456789', n = crypto.getRandomValues(new Uint32Array(15)); return [...n].map((x, i) => a[x % a.length] + (i % 5 === 4 && i < 14 ? '-' : '')).join(''); }
if (actif()) {
  S.surEcriture(bientot);
  addEventListener('online', synchroniser); document.addEventListener('visibilitychange', () => synchroniser());   // aussi en quittant l'appli
  addEventListener('storage', e => { if (e.key === SESS) { const l = lire(SESS); if (!l || l.membre?.uid !== ses?.membre?.uid) location.reload(); else ses = l; } });
  setInterval(() => !document.hidden && synchroniser(), 45000);
}
