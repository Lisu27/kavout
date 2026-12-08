// Carnet des recruteurs : gardé sur l'appareil (jamais envoyé sur GitHub), partagé par compte (compte.js) ou par fichier.
const CLE = 'kavout.v1';
export const TYPES = ['joueur', 'obs', 'eval', 'liste', 'feuille', 'match', 'suivi'];
let db = vide(), profil = null, ecouteurs = [], minuterie = null;

function vide() { const d = { recs: {} }; TYPES.forEach(t => d.recs[t] = Object.create(null)); return d; }
const idValide = id => typeof id === 'string' && id.length > 0 && id.length < 300 && !['__proto__', 'constructor', 'prototype'].includes(id);
const estObjet = o => o && typeof o === 'object' && !Array.isArray(o);

export function ouvrir() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) || 'null');
    if (d) fusionner(d, true);
    profil = JSON.parse(localStorage.getItem(CLE + '.profil') || 'null');
  } catch (e) { console.error('Lecture du carnet', e); }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  // Deux onglets ouverts : on reprend ce que l'autre vient d'écrire.
  addEventListener('storage', e => { if (e.key === CLE + '.profil') location.reload(); if (e.key === CLE && e.newValue) { try { fusionner(JSON.parse(e.newValue), true); signaler(); } catch (_) { /* ignoré */ } } });
  addEventListener('pagehide', ecrire);
  document.addEventListener('visibilitychange', () => document.hidden && ecrire());
}
function ecrire() {
  clearTimeout(minuterie); minuterie = null;
  try { localStorage.setItem(CLE, JSON.stringify(db)); return true; }
  catch (e) { dispatchEvent(new CustomEvent('kavout-plein')); return false; }
}
function signaler() { ecouteurs.forEach(f => f()); }
export const surChangement = f => ecouteurs.push(f);

export const moi = () => profil;
export function definirProfil(nom) {
  nom = nom.trim().slice(0, 60);
  profil = { id: profil?.id || slug(nom) || 'recruteur', nom };
  localStorage.setItem(CLE + '.profil', JSON.stringify(profil));
}
export const tous = t => Object.values(db.recs[t]).filter(r => !r.suppr);
export const lire = (t, id) => { const r = db.recs[t][id]; return r && !r.suppr ? r : null; };
export function poser(t, id, valeurs) {
  if (!idValide(id)) return null;
  const avant = db.recs[t][id];
  const base = avant && !avant.suppr ? avant : { cree: Date.now(), par: profil?.id, parNom: profil?.nom };
  db.recs[t][id] = { ...base, ...valeurs, id, maj: Math.max(Date.now(), (avant?.maj || 0) + 1), majPar: profil?.nom };
  delete db.recs[t][id].suppr;
  clearTimeout(minuterie); minuterie = setTimeout(ecrire, 250); ecrits.forEach(f => f());
  return db.recs[t][id];
}
export function retirer(t, id, vers) {
  const r = db.recs[t][id]; if (!r) return;
  db.recs[t][id] = { id, suppr: true, maj: Math.max(Date.now(), (r.maj || 0) + 1), ...(vers ? { vers } : {}) };
  ecrire(); ecrits.forEach(f => f());
}
/* ---------- pour la synchronisation des comptes */
const ecrits = [];
export const surEcriture = f => ecrits.push(f);
export function* chaque() { for (const t of TYPES) for (const r of Object.values(db.recs[t])) yield [t, r]; }
/** Version du serveur imposée (écriture refusée) ou élément inconnu du serveur à oublier (r = null). */
export function imposer(t, id, r) { if (!TYPES.includes(t) || !idValide(id)) return; if (r) db.recs[t][id] = r; else delete db.recs[t][id]; }
/** Date corrigée par le serveur, sans toucher au contenu. */
export function dater(t, id, maj) { const r = db.recs[t]?.[id]; if (r) r.maj = maj; }
export const enregistrer = () => { ecrire(); signaler(); };
export function compte(m) { profil = m ? { id: m.id, nom: m.nom, uid: m.uid, role: m.role } : null; m ? localStorage.setItem(CLE + '.profil', JSON.stringify(profil)) : localStorage.removeItem(CLE + '.profil'); }
export function effacerAppareil() { clearTimeout(minuterie); minuterie = null; db = vide(); profil = null; for (const k of Object.keys(localStorage)) if (k.startsWith('kavout.') && k !== 'kavout.eco') localStorage.removeItem(k); }
/** Notes prises avant les comptes : elles passent au nom du compte. */
export function adopter(ancien, m) {
  for (const t of ['obs', 'eval', 'suivi']) for (const r of tous(t)) {
    const b = r.id.split('|'); if (b.at(-1) !== ancien) continue;
    b[b.length - 1] = m.id; const id = b.join('|'), deja = lire(t, id), neuf = { ...r, ...(deja || {}), par: m.id, parNom: m.nom };
    if (ancien !== m.id) { delete db.recs[t][r.id]; }
    db.recs[t][id] = { ...neuf, id, maj: Math.max(Date.now(), (r.maj || 0) + 1) };
  }
  for (const t of ['joueur', 'liste', 'match']) for (const r of tous(t)) if (r.par === ancien) { r.par = m.id; r.parNom = m.nom; }
  ecrire();
}
/** Fusion : pour chaque élément, la version la plus récente gagne. Renvoie le nombre d'éléments repris. */
export function fusionner(d, silencieux) {
  let n = 0;
  if (!estObjet(d) || !estObjet(d.recs)) throw new Error('Ce fichier ne vient pas de Kavout.');
  for (const t of TYPES) {
    if (!estObjet(d.recs[t])) continue;
    for (const [id, r] of Object.entries(d.recs[t])) {
      if (!idValide(id) || !estObjet(r) || r.id !== id || typeof r.maj !== 'number') continue;
      if (r.maj > Date.now() + 864e5) r.maj = Date.now();
      const a = db.recs[t][id];
      if (!a || r.maj > a.maj) { db.recs[t][id] = r; n++; }
    }
  }
  if (!silencieux) { ecrire(); signaler(); }
  return n;
}
export const taille = () => JSON.stringify(db).length;
export const exporter = () => ({ application: 'kavout', version: 1, exporte: new Date().toISOString(), par: profil?.nom, recs: db.recs });
/** Deux avis réunis : aucun texte, point ou étiquette ne se perd. */
const reunis = (a, b, textes) => ({ tags: { ...a.tags, ...b.tags }, etiquettes: [...new Set([...(a.etiquettes || []), ...(b.etiquettes || [])])],
  ...Object.fromEntries(textes.map(k => [k, [...new Set([a[k], b[k]].filter(Boolean))].join('\n')])) });
/** Regroupe deux joueurs (ex. saisi à la main au stade, puis arrivé par la feuille officielle). */
export function regrouper(ancien, nouveau, infos) {
  if (!ancien || ancien === nouveau || !idValide(nouveau)) return;
  const ja = lire('joueur', ancien), jn = lire('joueur', nouveau);
  if (ja || jn) { poser('joueur', nouveau, { ...(ja || {}), ...(jn || {}), ...(infos || {}) }); if (ja) retirer('joueur', ancien, nouveau); }
  for (const o of tous('obs')) if (o.joueur === ancien) {
    const id = [o.match, nouveau, o.par].join('|'), deja = lire('obs', id);
    poser('obs', id, deja ? { ...o, ...deja, ...reunis(o, deja, ['texte']), notes: [...(o.notes || []), ...(deja.notes || [])], joueur: nouveau } : { ...o, joueur: nouveau, de: o.id });
    retirer('obs', o.id, id);
  }
  for (const e of tous('eval')) if (e.joueur === ancien) {
    const id = [nouveau, e.par].join('|'), deja = lire('eval', id);
    poser('eval', id, { ...e, ...(deja || {}), ...(deja ? reunis(e, deja, ['forces', 'faiblesses', 'synthese']) : {}), joueur: nouveau, de: e.id }); retirer('eval', e.id, id);
  }
  for (const l of tous('liste')) if ((l.items || []).some(i => i.joueur === ancien)) {
    const items = new Map();
    for (const i of l.items) { const k = i.joueur === ancien ? nouveau : i.joueur, a = items.get(k); items.set(k, a ? { ...i, ...a, note: [...new Set([a.note, i.note].filter(Boolean))].join(' · ') } : { ...i, joueur: k }); }
    poser('liste', l.id, { items: [...items.values()] });
  }
  for (const f of tous('feuille')) for (const c of ['dom', 'ext']) if (f[c]?.joueurs?.some(j => j.id === ancien))
    poser('feuille', f.id, { [c]: { ...f[c], joueurs: f[c].joueurs.map(j => j.id === ancien ? { ...j, id: nouveau } : j) } });
}
export function slug(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
export const nouvelId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
