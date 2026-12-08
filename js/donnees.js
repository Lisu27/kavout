// Feuilles et calendriers publiés par le robot (data/), relus régulièrement, + corrections du recruteur par-dessus.
import * as S from './store.js';
import * as B from './source.js';
import * as E from './effectifs.js';
export const D = { index: null, matchs: new Map(), comps: [], erreur: null, horsLigne: false, complet: false };
const feuilles = new Map(), directs = new Map();      // directs : scores reçus de la source en direct
let reserve = false;      // vrai si une réponse vient de la mise de côté et non du réseau
const charger = async u => {
  const r = await fetch(u, { cache: 'no-cache' });
  if (!r.ok) throw Object.assign(new Error(u), { statut: r.status });
  if (r.headers.get('x-kavout')) reserve = true;
  return r.json();
};
/** Dernière version gardée sur l'appareil, sans passer par le réseau. */
const garde = async u => { try { const c = await caches.open('kavout-donnees'), r = await c.match(new URL(u, location.href).pathname); return r ? await r.json() : null; } catch (_) { return null; } };
const ranger = (c, l) => { for (const [k, m] of D.matchs) if (m.comp === c.id) D.matchs.delete(k); l.forEach(m => D.matchs.set(m.id, { ...m, comp: c.id })); };
async function remplir(lire) {
  const idx = await lire('data/index.json');
  if (!idx) return false;
  if (D.index && D.complet && D.index.maj === idx.maj) return false;
  if (D.index && D.index.maj > idx.maj) return false;                 // jamais de retour en arrière
  const lots = await Promise.all(idx.comps.map(c => lire(`data/${c.id}.json`).then(d => d?.matchs, () => null)));
  idx.comps.forEach((c, i) => lots[i] && ranger(c, lots[i]));
  await chargerBase(lire);
  D.complet = lots.every(Boolean); D.index = idx; D.comps = idx.comps;
  return true;
}
/* ---------- base de joueurs : effectifs d'app_scout (privés, effectifs.js) ; data/joueurs.json (Wikipédia + Wikidata)
   pour les clubs pas encore repris, les logos, et l'appli sans compte. */
let indicatifs = null, base = null, publique = null, enLecture = null, parReseau = false;
function composer() {
  const repris = E.clubs(), clubs = {};
  for (const [n, c] of Object.entries(publique?.clubs || {})) {
    const x = repris.get(S.slug(n)); repris.delete(S.slug(n));
    // Moins de 11 joueurs repris : effectif incomplet, il s'ajoute à l'ancien au lieu de le remplacer.
    clubs[n] = !x ? c : { ...c, joueurs: x.joueurs.length >= 11 ? x.joueurs : [...x.joueurs, ...c.joueurs.filter(j => !x.joueurs.some(y => memeNom(y.nom, j.nom)))] };
  }
  for (const x of repris.values()) clubs[x.nom] = { comp: x.comp, joueurs: x.joueurs };
  base = publique || E.connus() ? { comps: publique?.comps, clubs } : null;
  indicatifs = new Map(Object.entries(clubs).map(([k, v]) => [S.slug(k), v]));
}
addEventListener('kavout-effectifs', composer);
async function chargerBase(lire) {
  const reseau = lire === charger;
  await E.ouvrir();
  if (publique && (parReseau || !reseau)) return publique;   // une seule relecture par le réseau à chaque ouverture
  return enLecture ||= (async () => {
    try { const d = await lire('data/joueurs.json'); if (d?.clubs) { publique = d; parReseau ||= reseau; composer(); } } catch (_) { /* facultatif */ }
    enLecture = null; return publique;
  })();
}
/** Pour l'écran de recherche : depuis l'appareil d'abord, sinon par le réseau. */
export const baseJoueurs = async () => { publique || await chargerBase(garde) || await chargerBase(charger); return base; };
export const indicatif = club => indicatifs?.get(S.slug(club)) || null;
/** L'id « as-… » d'un joueur du référentiel : exactement ce nom dans ce club, et un seul. */
export function idBase(nom, club) { const l = (indicatif(club)?.joueurs || []).filter(j => j.id && S.slug(j.nom) === S.slug(nom)); return l.length === 1 ? l[0].id : ''; }
const ajout = (j, club, c) => ({ ...j, club, comp: c.comp, logo: c.logo, wph: j.ph });
export const BASE = () => base;
/** Logo d'un championnat, s'il est connu. */
export const logoComp = id => base?.comps?.[id]?.logo || '';
export const sombreComp = id => base?.comps?.[id]?.fond === 'sombre';
/** Joueurs de la base dont le nom (ou le club) contient tous les mots tapés, les plus proches d'abord. */
export function chercherBase(q, club, comp, max = 60) {
  if (!base) return [];
  const mots = S.slug(q).split('-').filter(Boolean), out = [];
  for (const [n, c] of Object.entries(base.clubs)) {
    if ((club && n !== club) || (comp && c.comp !== comp)) continue;
    const sc = S.slug(n);
    for (const j of c.joueurs) {
      const sn = S.slug(j.nom), dn = sn.split('-');
      if (!mots.every(m => sn.includes(m) || sc.includes(m))) continue;
      const r = !mots.length ? 0 : mots.reduce((a, m) => a + (dn.includes(m) ? 0 : dn.some(x => x.startsWith(m)) ? 1 : sn.includes(m) ? 2 : 3), 0);
      out.push({ r, j: ajout(j, n, c) });
    }
  }
  return out.sort((a, b) => a.r - b.r || (club ? (a.j.num ?? 100) - (b.j.num ?? 100) : 0) || a.j.nom.localeCompare(b.j.nom)).slice(0, club ? 80 : max).map(x => x.j);
}
/** Le joueur de la base qui correspond à un nom vu sur une feuille, dans ce club. */
export function dansBase(nom, club) { const c = base?.clubs && Object.entries(base.clubs).find(([n]) => S.slug(n) === S.slug(club)); const j = c && c[1].joueurs.find(x => memeNom(x.nom, nom)); return j ? ajout(j, c[0], c[1]) : null; }
export const depuisAppareil = () => remplir(garde).catch(() => false);
let enCours = null;
export function chargerTout() {
  return enCours ||= (async () => {
    reserve = false;
    try { const n = await remplir(charger); D.erreur = null; D.horsLigne = reserve; return n; }
    catch (e) { D.erreur = e; D.horsLigne = true; return false; }
    finally { enCours = null; }
  })();
}
/** Met de côté les feuilles utiles au stade : mes déplacements, matchs observés, matchs d'hier, d'aujourd'hui et de demain. */
export async function preparer(ids, avance) {
  const file = ids.filter(i => { const m = D.matchs.get(i); return m && ((m.feuille && m.feuille !== 'absente') || (B.couvert(m) && Math.abs(new Date(m.date || 0) - Date.now()) < 15 * 864e5)); }), total = file.length; let faits = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { while (file.length && navigator.onLine !== false) { const i = file.shift(); await officielle(i, true); avance?.(++faits, total); } }));
  return faits;
}
export const comp = id => D.comps.find(c => c.id === id) || { id: 'perso', nom: 'Autre match', pays: '' };
/** Match complet : données du robot + corrections (score, stade, date) du recruteur. */
export function match(id) {
  const perso = S.lire('match', id); let m = perso ? { ...perso, comp: perso.comp || 'perso', perso: true } : D.matchs.get(id);
  if (!m) return null;
  const c = S.lire('feuille', id)?.infos, v = perso ? null : directs.get(id) || feuilles.get(id)?.score;
  if (v) { m = { ...m, st: v.st || m.st, ...(v.sd != null ? { sd: v.sd, se: v.se } : {}), ...(v.date && !m.date ? { date: v.date } : {}) }; }
  return c ? { ...m, ...c, corrige: true } : m;
}
export const matchs = () => [...[...D.matchs.keys()], ...S.tous('match').map(m => m.id)].map(match).filter(Boolean);

const robot = id => charger(`data/feuilles/${encodeURIComponent(id)}.json`).catch(() => null);
export async function officielle(id, force) {
  if (feuilles.has(id) && !force) return feuilles.get(id);
  const m = D.matchs.get(id); let f = feuilles.get(id) || null;
  if (!f) { f = (await B.gardee(id)) || (await garde(`data/feuilles/${encodeURIComponent(id)}.json`)); if (f) { feuilles.set(id, f); if (!force) return f; } }
  if (!m) return f;
  const direct = B.couvert(m) ? await B.demanderFeuille(m) : await B.gardee(id);
  if (direct) { f = direct; if (direct.score) directs.set(id, direct.score); }
  if ((!direct || direct.probable || direct.vide) && m.feuille && m.feuille !== 'absente') { const r = await robot(id); if (r) f = r; }
  feuilles.set(id, f);
  return f;
}
/** Scores en direct de la journée affichée. Vrai si quelque chose a changé. */
export async function scoresDirects(ms) {
  let n = false; for (const [id, v] of await B.scores(ms)) { if (JSON.stringify(directs.get(id)) !== JSON.stringify(v)) { directs.set(id, v); n = true; } }
  return n;
}
const VIDE = { systeme: '', coach: '', joueurs: [] };
const propre = q => ({ ...q, joueurs: q.joueurs.map(j => { const id = E.canon(j.id); return id === j.id ? j : { ...j, id }; }) });
export function feuille(id) {
  const o = feuilles.get(id), c = S.lire('feuille', id) || {};
  const partie = k => (c[k] && !(c[k].joueurs?.length === 0 && o?.[k]?.joueurs?.length) ? c[k] : o?.[k]) || VIDE;   // un dispositif choisi d'avance ne cache pas la feuille reçue
  return { dom: propre(partie('dom')), ext: propre(partie('ext')), evts: c.evts || o?.evts || [], arbitre: o?.arbitre, source: o?.source, maj: o?.maj, probable: !!o?.probable,
    corr: { dom: partie('dom') === c.dom ? c.dom : null, ext: partie('ext') === c.ext ? c.ext : null, evts: c.evts }, off: { dom: !!o?.dom, ext: !!o?.ext, evts: !!o?.evts?.length } , officielle: o };
}
/** Joueurs déjà vus sous le maillot d'un club : feuilles reçues ou saisies sur cet appareil, et fiches des recruteurs. */
export function effectif(club) {
  const cle = S.slug(club), vus = new Map(); if (!cle) return [];
  const ids = new Set([...feuilles.keys(), ...S.tous('feuille').map(f => f.id)]);
  for (const id of ids) {
    const m = match(id); if (!m || m.exemple) continue;
    for (const c of ['dom', 'ext']) if (S.slug(m[c]?.nom) === cle) for (const j of feuille(id)[c].joueurs) {
      const a = vus.get(j.id), d = m.date || '';
      vus.set(j.id, { id: j.id, nom: j.nom, poste: j.poste || a?.poste || '', num: !a || d >= a.date ? j.num : a.num, fois: (a?.fois || 0) + 1, date: a && a.date > d ? a.date : d });
    }
  }
  for (const j of S.tous('joueur')) if (S.slug(j.club) === cle && !vus.has(j.id)) vus.set(j.id, { id: j.id, nom: j.nom, poste: j.poste || '', num: null, fois: 0, date: '' });
  for (const j of indicatif(club)?.joueurs || []) if (!vus.has(j.id) && ![...vus.values()].some(x => !(j.id && x.id?.startsWith('as-')) && memeNom(x.nom, j.nom))) { const id = j.id || 'm-' + S.slug(j.nom) + '-' + cle; vus.set(id, { id, nom: j.nom, poste: j.poste, num: j.num, fois: 0, date: '', indicatif: !j.id }); }
  return [...vus.values()].sort((a, b) => (a.num || 100) - (b.num || 100) || a.nom.localeCompare(b.nom));
}
/** Place les titulaires sur le terrain : profondeur 0 (but) → 1, largeur 0 → 1. */
export function placer(eq) {
  const tit = eq.joueurs.filter(j => j.tit), out = new Map();
  if (!tit.length) return out;
  if (tit.every(j => /^\d+:\d+$/.test(j.grille || ''))) {
    const r = tit.map(j => j.grille.split(':').map(Number)), max = Math.max(...r.map(x => x[0]));
    tit.forEach((j, i) => { const n = r.filter(x => x[0] === r[i][0]).length; out.set(j.id, [(r[i][0] - 1) / Math.max(1, max - 1), (r[i][1] - .5) / n]); });
    return out;
  }
  const RANG = { GB: 0, DD: 1, PD: 1, DC: 1, DEF: 1, DG: 1, PG: 1, MDF: 2, MC: 3, MIL: 3, MO: 4, AD: 5, AG: 5, ATT: 6 }, LARG = { DD: 2, PD: 2, AD: 2, DG: -2, PG: -2, AG: -2 };
  const gb = tit.find(j => j.poste === 'GB') || tit[0];
  const reste = tit.filter(j => j !== gb), connus = reste.every(j => RANG[j.poste]);
  if (connus) reste.sort((a, b) => RANG[a.poste] - RANG[b.poste]);
  let lignes = String(eq.systeme || '').split('-').map(Number).filter(n => n > 0);
  if (lignes.reduce((a, b) => a + b, 0) !== reste.length) lignes = reste.length === 10 ? [4, 3, 3] : reste.length > 5 ? [4, Math.ceil((reste.length - 4) / 2), Math.floor((reste.length - 4) / 2)].filter(Boolean) : [reste.length];
  out.set(gb.id, [0, .5]);
  let i = 0;
  lignes.forEach((n, l) => {
    const lg = reste.slice(i, i + n); i += n;
    if (connus) lg.sort((a, b) => (LARG[a.poste] || 0) - (LARG[b.poste] || 0));
    lg.forEach((j, k) => out.set(j.id, [(l + 1) / lignes.length, (k + .5) / n]));
  });
  return out;
}
const simple = n => S.slug(n).split('-').filter(Boolean);
export function memeNom(a, b) {
  const A = simple(a), B = simple(b); if (!A.length || !B.length) return false;
  if (A.join() === B.join()) return true;
  if (A.at(-1) !== B.at(-1)) return false;
  return A.length === 1 || B.length === 1 || A[0][0] === B[0][0];
}
/** Lit une composition collée : une ligne par joueur, « 10 Nom Prénom (MO) », ligne vide ou « Remplaçants » = banc. */
export function lireCompo(texte) {
  let tit = true; const out = [];
  for (const brut of String(texte).split(/\r?\n|;/)) {
    const l = brut.replace(/[•·\t]+/g, ' ').trim();
    if (!l) { if (out.length >= 11) tit = false; continue; }
    if (/^(remplaçants?|remplacants?|banc|substitutes?|subs)\b/i.test(l)) { tit = false; continue; }
    if (/^(titulaires?|composition|entra[iî]neur|coach)\b/i.test(l)) continue;
    const m = l.match(/^(?:n°\s*)?(\d{1,2})?\s*[-.:)]?\s*(.+?)\s*(?:[([]\s*([A-Za-z]{2,3})\s*[)\]])?$/);
    if (!m || !/\p{L}/u.test(m[2])) continue;
    out.push({ num: m[1] ? +m[1] : null, nom: m[2].replace(/\s*\((?:c|cap\.?)\)\s*$/i, '').trim().slice(0, 80), poste: (m[3] || '').toUpperCase(), tit: tit && out.filter(x => x.tit).length < 11 });
  }
  return out;
}
