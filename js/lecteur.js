// Lit le texte d'une feuille de match : copié d'une page, ou reconnu sur une photo par le téléphone.
// Aucun accès au réseau : le recruteur apporte le texte, Kavout le range.
import { slug } from './store.js';
const VIDES = new Set(['fc', 'ac', 'as', 'sc', 'us', 'es', 'ea', 'sm', 'rc', 'ogc', 'cs', 'fco', 'aj', 'stade', 'de', 'du', 'la', 'le', 'les', 'club', 'football', 'foot', 'olympique', 'racing', 'union', 'sporting', 'sportive']);
const mots = t => slug(t).split('-').filter(Boolean);
const forts = t => mots(t).filter(x => x.length > 2 && !VIDES.has(x));
/** Un titre d'équipe : le nom du club, avec très peu d'autres mots autour. */
export function estClub(ligne, club) {
  const l = forts(ligne), c = forts(club); if (!l.length || !c.length) return false;
  const communs = l.filter(x => c.some(y => x === y || (x.length > 4 && y.length > 4 && (x.startsWith(y) || y.startsWith(x))))).length;
  return communs > 0 && communs >= Math.min(c.length, 2) && l.length - communs <= 1 && mots(ligne).length <= communs + 3;
}
const MAJ = /^[\p{Lu}'’.-]+$/u;
const titre = m => m.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
/** « DUPONT Jean » et « Jean DUPONT » deviennent « Jean Dupont ». */
export function nomPropre(brut) {
  let t = String(brut).replace(/\b\d{6,}\b|\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/g, ' ')
    .replace(/[([]\s*(?:c|cap\.?|capitaine|g|gb|gk|k)\s*[)\]]/gi, ' ').replace(/[^\p{L}\p{M}'’. -]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s.'’-]+|[\s'’-]+$/g, '').trim();
  let p = t.split(' ').filter(Boolean);
  if (p.length > 2 && /^(c|cap\.?)$/i.test(p.at(-1)) && p.at(-1) === p.at(-1).toLowerCase()) p.pop();
  const haut = p.map(x => MAJ.test(x) && x.replace(/[^\p{L}]/gu, '').length > 1);
  const n = haut.indexOf(false);
  if (p.length > 1 && haut[0] && n > 0 && haut.slice(n).every(x => !x) && !/^\p{Lu}\.?$/u.test(p[n])) p = [...p.slice(n), ...p.slice(0, n)];   // NOM Prénom
  return p.map((x, i) => MAJ.test(x) && x.length > 1 ? titre(x) : x).join(' ').slice(0, 80);
}
const BANC = /^(?:les\s+)?(?:rempla[cç]ants?|banc|substitutes?|subs)\b/i, TIT = /^(?:les\s+)?(?:titulaires?|joueurs titulaires|onze de d[ée]part|starting)\b/i;
const FIN = /^(?:lieu de la rencontre|d[ée]tail de l.installation|arbitres?|arbitrage|d[ée]l[ée]gu|officiels|signature|r[ée]serves|observations|autres matchs|voir sur la carte)/i;
const BRUIT = /^(?:le match|statistiques|r[ée]sum[ée]|composition|compositions?|n°|num[ée]ro|nom|pr[ée]nom|licence|type|feuille de match|d[ée]but du match|fin du match|mi-temps|score|journ[ée]e|stade|date|capitaine)\b/i;
const COACH = /^(?:entra[iî]neur(?:e)?(?:\s+principal)?|coach|[ée]ducateur)\s*[:\-]?\s*(.*)$/i;
const STAFF = /^(?:adjoint|entra[iî]neur adjoint|dirigeant|m[ée]decin|kin[ée]|soigneur|pr[ée]parateur|intendant)\b/i;
const estNom = t => { const p = nomPropre(t).split(' '); return p.length >= 1 && p.length <= 6 && /\p{L}{2}/u.test(p.join('')) && !/\d/.test(t.replace(/\b\d{6,}\b/g, '')); };
const OCR = t => t.replace(/^[lI|](?=\s+\p{L})/u, '1').replace(/^[lI|]([0-9])(?=\s)/, '1$1').replace(/^([0-9])[oO](?=\s)/, '$10').replace(/^O([0-9])(?=\s)/, '$1');
/** Renvoie { dom, ext, evts, une } ; `une` vrai si une seule équipe a été trouvée. */
export function lireFeuille(texte, dom = '', ext = '') {
  const L = String(texte).replace(/ /g, ' ').split(/\r?\n|;/).map(x => OCR(x.replace(/[•·\t|]+/g, ' ').replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').trim()));
  const eqs = [neuve(), neuve()], evts = [], rejets = []; let k = 0, banc = false, num = null, minute = null, chg = null, fini = false, apresTitre = false, staff = false;
  function neuve() { return { club: null, coach: '', joueurs: [], rubrique: false }; }
  const numerotee = L.filter(x => /^\d{1,2}\b/.test(x)).length >= 5 || L.filter(x => /^\d{1,2}$/.test(x)).length >= 5;
  const ajouter = (q, n, t, poste = '', doute = false) => {
    const nom = nomPropre(t); if (!/\p{L}{2}/u.test(nom)) return;
    const e = eqs[q]; if (e.joueurs.some(j => (n && j.num === n) || (slug(j.nom) === slug(nom) && (!n || !j.num)))) { if (!e.joueurs.some(j => slug(j.nom) === slug(nom))) rejets.push(`${n || ''} ${nom}`.trim()); return; }
    e.joueurs.push({ num: n, nom, poste, ...(doute ? { doute: true } : {}), tit: !e.banc && e.joueurs.filter(j => j.tit).length < 11 });
  };
  const passer = q => { k = q; banc = !!eqs[q].banc; num = null; staff = false; };
  for (let i = 0; i < L.length; i++) {
    const l = L[i], suite = L.slice(i + 1).find(Boolean) || '';
    if (!l) { if (!numerotee && eqs[k].joueurs.length >= 11) eqs[k].banc = true; continue; }
    const mn = l.match(/^(\d{1,3})(?:\s*\+\s*(\d{1,2}))?\s*['’′`]$/); if (mn) { minute = [+mn[1], mn[2] ? +mn[2] : null]; continue; }
    const cp = l.match(/^changement pour\s+(.+)$/i);
    if (cp) { chg = { min: minute?.[0] ?? null, plus: minute?.[1] ?? null, club: cp[1], noms: [] }; continue; }
    if (chg) { if (/^remplace$/i.test(l)) continue; chg.noms.push(nomPropre(l)); if (chg.noms.length === 2) { evts.push(chg); chg = null; } continue; }
    if (FIN.test(l)) { fini = eqs.some(e => e.joueurs.length); num = null; if (fini && eqs[1].joueurs.length) break; staff = true; continue; }
    if (TIT.test(l)) { if (eqs[k].rubrique && eqs[k].joueurs.length && k === 0) passer(1); eqs[k].rubrique = true; eqs[k].banc = false; staff = false; continue; }
    if (BANC.test(l)) { eqs[k].banc = true; staff = false; num = null; continue; }
    const c2 = l.match(/^entra[iî]neur\s*:?\s*(.+?)\s+entra[iî]neur\s*:?\s*(.+)$/i); if (c2) { eqs[0].coach = nomPropre(c2[1]); eqs[1].coach = nomPropre(c2[2]); continue; }
    const co = l.match(COACH); if (co) { const n = nomPropre(co[1] || ''); if (n && !STAFF.test(l) && !/adjoint/i.test(l)) eqs[k].coach = n; else if (!co[1]) { staff = true; } continue; }
    if (STAFF.test(l)) { staff = true; continue; }
    // titre d'équipe
    if (!/^\d/.test(l) && (TIT.test(suite) || estClub(l, dom) || estClub(l, ext)) && !/ - .* - /.test(l)) {
      const deux = estClub(l.split(/\s(?:-|–|vs|contre)\s/)[0] || '', dom) && /\s(?:-|–|vs|contre)\s/.test(l);
      if (!deux) {
        const d = estClub(l, dom), x = estClub(l, ext), q = d && !x ? 'dom' : x && !d ? 'ext' : null;
        if (eqs[k].joueurs.length && k === 0 && eqs[0].club !== l) passer(1);
        eqs[k].club = l; eqs[k].cote = q || eqs[k].cote; staff = false;
      }
      continue;
    }
    if (/^\d{1,2}$/.test(l)) { if (+l === 0) continue; if (k === 0 && eqs[0].joueurs.length >= 7 && eqs[0].joueurs.some(j => j.num === +l) && !eqs[0].rubrique) passer(1); num = +l; staff = false; continue; }
    // deux équipes côte à côte sur la même ligne
    const semi = numerotee && l.match(/^(\d{1,2})[ .)-]+(\p{Lu}[^\d]{3,40}?)\s+(\p{Lu}{3,}[\p{Lu}'’ -]*\s\p{Lu}\p{Ll}[^\d]*)$/u);
    if (semi && /\p{Lu}{3,}.*\p{Ll}/u.test(semi[2])) { ajouter(0, +semi[1], semi[2]); ajouter(1, +semi[1], semi[3], '', true); continue; }   // numéro de droite non lu
    const dc = l.match(/^(\d{1,2})[ .)-]+(\D{3,60}?)\s+(\d{1,2})[ .)-]+(\D{3,60})$/);
    if (dc && estNom(dc[2]) && estNom(dc[4])) { if (eqs[0].banc) eqs[1].banc = true; ajouter(0, +dc[1], dc[2]); ajouter(1, +dc[3], dc[4]); continue; }
    const m = l.match(/^(?:n°\s*)?(\d{1,2})\s*[-.:)]?\s*(.+?)\s*(?:[([]\s*([A-Za-z]{2,3})\s*[)\]])?$/);
    if (m && /\p{L}{2}/u.test(m[2]) && estNom(m[2])) {
      const n = +m[1]; if (!n) continue; if (BRUIT.test(m[2]) || /^(?:h|min|e|er|[èe]me)\b/i.test(m[2])) continue;
      if (k === 0 && !eqs[0].rubrique && eqs[0].joueurs.length >= 7 && eqs[0].joueurs.some(j => j.num === n)) passer(1);
      staff = false; ajouter(k, n, m[2], (m[3] || '').toUpperCase()); num = null; continue;
    }
    if (num) { if (estNom(l) && !BRUIT.test(l)) ajouter(k, num, l.replace(/[([]\s*([A-Za-z]{2,3})\s*[)\]]$/, ''), ''); num = null; continue; }
    if (staff || BRUIT.test(l)) continue;
    if (numerotee) {   // nom lu sans son numéro : gardé et signalé, numéro déduit des voisins quand c'est sûr
      const e = eqs[k]; if (!(e.rubrique || e.banc || e.joueurs.length) || !/\p{Lu}{2,}/u.test(l) || l.split(' ').length < 2 || l.split(' ').length > 5 || !estNom(l)) continue;
      const av = e.joueurs.at(-1)?.num || 0, ap = +(suite.match(/^(\d{1,2})\b/)?.[1] || 0);
      ajouter(k, ap - av === 2 ? av + 1 : null, l, '', true); continue;
    }
    const s = l.match(/^(.+?)\s*(?:[([]\s*([A-Za-z]{2,3})\s*[)\]])?$/);
    if (estNom(s[1])) ajouter(k, null, s[1], (s[2] || '').toUpperCase());
  }
  let [a, b] = eqs; if (!a.joueurs.length && b.joueurs.length) [a, b] = [b, a];
  if (a.cote === 'ext' || (b.cote === 'dom' && !a.cote)) [a, b] = [b, a];
  const cotes = { dom: a, ext: b };
  for (const c of evts) { c.cote = [a, b].findIndex(e => e.club && slug(e.club) === slug(c.club)) === 1 || estClub(c.club, ext) && !estClub(c.club, dom) ? 'ext' : 'dom'; }
  return { ...cotes, rejets, une: !a.joueurs.length || !b.joueurs.length,
    evts: evts.map(c => ({ type: 'chg', min: c.min, ...(c.plus ? { plus: c.plus } : {}), cote: c.cote, joueur: c.noms[0], autre: c.noms[1] })) };
}
/** Retrouve un joueur déjà connu : mêmes mots dans n'importe quel ordre, ou « Nathan H. » s'il n'y a qu'un seul candidat. */
export function reconnaitre(nom, connus) {
  const A = mots(nom); if (!A.length) return null;
  const meme = connus.filter(j => mots(j.nom).sort().join() === [...A].sort().join()); if (meme.length) return meme[0];
  if (A.length < 2) { const x = connus.filter(j => mots(j.nom).at(-1) === A[0]); return x.length === 1 ? x[0] : null; }
  const colle = (x, y) => x === y || (x.length === 1 && y.startsWith(x)) || (y.length === 1 && x.startsWith(y));
  const ok = connus.filter(j => { const B = mots(j.nom); return B.length > 1 && ((colle(A[0], B[0]) && colle(A.at(-1), B.at(-1))) || (colle(A[0], B.at(-1)) && colle(A.at(-1), B[0]))) && [A, B].some(z => z.some(w => w.length > 1)) && (A[0].length > 1 && A[0] === B[0] || A.at(-1).length > 1 && A.at(-1) === B.at(-1) || A[0] === B.at(-1) || A.at(-1) === B[0]); });
  if (ok.length === 1) return ok[0];
  // faute de lecture d'une lettre (photo) : accepté seulement s'il n'y a pas d'autre candidat
  const proche = connus.filter(j => ecart(mots(j.nom).sort().join(' '), [...A].sort().join(' ')) <= (A.join('').length > 9 ? 2 : 1));
  return proche.length === 1 ? proche[0] : null;
}
function ecart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; }
  return p[b.length];
}
