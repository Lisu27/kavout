// Effectifs d'app_scout (table privée « effectifs ») : gardés sur l'appareil pour le hors ligne, puis relus seulement quand ils changent.
import * as S from './store.js';
import { PHOTOS, urlSure } from './commun.js';
const COFFRE = 'kavout-donnees', place = () => new URL('data/prive/effectifs.json', location.href).pathname;
let lignes = new Map(), curseur = null, ouvert = null, generation = 0;
const alias = new Map();   // ancien id « bsd-… » ou « m-… » → « as-… » (null si deux joueurs le réclament)

function ranger() {
  alias.clear(); PHOTOS.clear();
  for (const x of lignes.values()) {
    for (const a of x.alias || []) if (a !== x.id) alias.set(a, alias.has(a) && alias.get(a) !== x.id ? null : x.id);
    if (urlSure(x.photo_url)) PHOTOS.set(x.id, x.photo_url);
  }
  dispatchEvent(new CustomEvent('kavout-effectifs'));
}
export const ouvrir = () => ouvert ||= (async () => {
  try { const r = await (await caches.open(COFFRE)).match(place()); if (r) { const d = await r.json(); curseur = d.curseur; lignes = new Map(d.lignes.map(x => [x.id, x])); ranger(); } } catch (_) { /* pas de copie sur l'appareil */ }
})();
/** `lire(chemin)` interroge le serveur de la cellule. Seules les lignes plus récentes que la dernière reçue sont demandées. */
// shortcut: curseur sur la date, sûr tant qu'un seul import écrit à la fois ; sinon, un numéro de série comme recs.seq.
export async function recevoir(lire) {
  await ouvrir(); const g = generation; let n = 0;
  for (;;) {
    const apres = curseur ? `&or=(maj.gt.${curseur.maj},and(maj.eq.${curseur.maj},id.gt.${curseur.id}))` : '';
    const l = await lire(`/rest/v1/effectifs?select=*&order=maj.asc,id.asc&limit=1000${apres}`);
    if (g !== generation) return;   // déconnexion pendant la lecture
    if (!Array.isArray(l) || !l.length) break;
    for (const x of l) lignes.set(x.id, x);
    curseur = { maj: l.at(-1).maj, id: l.at(-1).id }; n += l.length;
  }
  if (!n) return;
  ranger();
  try { await (await caches.open(COFFRE)).put(place(), new Response(JSON.stringify({ curseur, lignes: [...lignes.values()] }), { headers: { 'content-type': 'application/json' } })); } catch (_) { /* mémoire pleine : relus au prochain lancement */ }
}
export function oublier() { generation++; lignes = new Map(); curseur = null; ouvert = null; ranger(); }
export const connus = () => lignes.size > 0;
/** Joueurs présents, par club : Map nom de club simplifié → { nom, comp, joueurs }. */
export function clubs() {
  const out = new Map();
  for (const x of lignes.values()) if (!x.retire) {
    const nom = x.club || 'Sans club', k = S.slug(nom);
    (out.get(k) || out.set(k, { nom, comp: x.comp || '', joueurs: [] }).get(k)).joueurs.push({ id: x.id, nom: x.nom, poste: x.poste || '', num: x.num, nat: x.nationalite, ne: x.naissance, taille: x.taille, pied: x.pied });
  }
  return out;
}
/** L'id à utiliser pour un joueur vu sur une feuille. L'ancien reste tant que sa fiche n'a pas rejoint la nouvelle : les notes ne se cachent jamais. */
export const canon = id => (alias.get(id) && !S.lire('joueur', id)) ? alias.get(id) : id;
export const bsd = id => +((lignes.get(id)?.alias || []).map(a => /^bsd-(\d+)$/.exec(a)?.[1]).find(Boolean) || 0) || null;
const occupe = () => !!globalThis.document && (document.getElementById('panneau')?.hidden === false || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName));
/** Réunit les anciennes fiches avec la fiche « as-… ». Un recruteur ne déplace que ce qui est à lui (le serveur refuserait le reste).
    Jamais pendant une saisie. Renvoie le nombre de joueurs déplacés. */
export function reunir(admin, moi) {
  if (!alias.size || occupe()) return 0;
  const avis = [...S.tous('obs'), ...S.tous('eval')];
  const vus = new Set([...S.tous('joueur').map(j => j.id), ...avis.map(x => x.joueur), ...S.tous('entree').filter(x => S.peutEcrire(S.lire('liste', x.liste))).map(x => x.joueur),
    ...S.tous('feuille').flatMap(f => ['dom', 'ext'].flatMap(c => (f[c]?.joueurs || []).map(j => j.id)))]);
  let n = 0;
  for (const id of vus) {
    const neuf = alias.get(id); if (!neuf) continue;
    if (!admin && [S.lire('joueur', id), ...avis.filter(x => x.joueur === id)].some(x => x && x.par !== moi)) continue;
    S.regrouper(id, neuf); n++;
  }
  return n;
}
