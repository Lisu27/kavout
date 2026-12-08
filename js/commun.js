// Référentiels du club et petits outils d'affichage.
// Notes communes avec app_scout : niveau actuel et potentiel, toutes deux facultatives.
export const NOTES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-'];
export const COULEURS = { A: 'var(--a1)', B: 'var(--a3)', C: 'var(--a2)', D: 'var(--a5)' };
export const rangNote = n => NOTES.includes(n) ? NOTES.indexOf(n) : 99;
export const ETIQUETTES = ['à suivre', 'bien', 'blessures', 'polyvalent', 'prioritaire'];
export const OBSERVATION = { none: 'Aucun statut', identified: 'Identifié', to_observe: 'À observer', seen: 'Vu', to_review: 'À revoir', complete: 'Connaissance complète' };
export const INTERET = { none: 'Aucun', validated: 'Intérêt validé', in_contact: 'En contact', confirmed: 'Validé', rejected: 'Rejeté' };
// Anciennes échelles et anciens statuts de liste : plus saisis, toujours lus.
const AVIS = { recruter: ['À recruter', 'var(--a1)'], suivre: ['À suivre', 'var(--a2)'], revoir: ['À revoir', 'var(--a3)'], moyen: ['Moyen', 'var(--a4)'], sanssuite: ['Sans suite', 'var(--a5)'] };
const QUALITES = { excellent: 'Excellent', tresbon: 'Très bon', bon: 'Bon', moyen: 'Moyen', faible: 'Faible' };
const STATUTS = { 'Identifié': ['observation', 'identified'], 'En observation': ['observation', 'to_observe'], 'Validé par la cellule': ['interet', 'confirmed'], 'Contact pris': ['interet', 'in_contact'], 'Écarté': ['interet', 'rejected'] };
export const ancienStatut = (statut, quoi) => STATUTS[statut]?.[0] === quoi ? STATUTS[statut][1] : '';
export const ancienAvis = x => [AVIS[x?.avis]?.[0], QUALITES[x?.qualite]].filter(Boolean).join(' · ');
export const CRITERES = {
  Technique: ['Première touche', 'Passe courte', 'Jeu long', 'Conduite', 'Dribble', 'Finition', 'Centre', 'Jeu de tête', 'Coups de pied arrêtés'],
  Tactique: ['Placement', 'Lecture du jeu', "Prise d'information", 'Appels', 'Pressing', 'Repli défensif'],
  Athlétique: ['Vitesse', 'Explosivité', 'Puissance', 'Endurance', 'Duel au sol', 'Duel aérien'],
  Mental: ['Leadership', 'Agressivité', 'Concentration', 'Calme', 'Régularité', 'Communication'],
};
export const POSTES = { GB: 'Gardien', DC: 'Défenseur central', DD: 'Latéral droit', DG: 'Latéral gauche', PD: 'Piston droit', PG: 'Piston gauche',
  MDF: 'Milieu défensif', MC: 'Milieu relayeur', MO: 'Milieu offensif', AD: 'Ailier droit', AG: 'Ailier gauche', ATT: 'Attaquant', DEF: 'Défenseur', MIL: 'Milieu' };
export const SYSTEMES = ['4-3-3', '4-2-3-1', '4-4-2', '4-1-4-1', '4-3-1-2', '3-4-3', '3-5-2', '3-4-2-1', '5-3-2', '5-4-1'];
export const EVTS = { but: 'But', pen: 'But sur penalty', csc: 'But contre son camp', jaune: 'Carton jaune', rouge: 'Carton rouge', chg: 'Changement' };

export const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const urlSure = u => /^https:\/\//.test(u || '') ? u : '';
const F = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o });
const fJ = F({ weekday: 'long', day: 'numeric', month: 'long' }), fC = F({ day: '2-digit', month: '2-digit', year: '2-digit' }), fH = F({ hour: '2-digit', minute: '2-digit' }), fI = F({ year: 'numeric', month: '2-digit', day: '2-digit' });
export const jour = d => d ? fJ.format(new Date(d)).replace(/^./, c => c.toUpperCase()) : 'Date à fixer';
export const court = d => d ? fC.format(new Date(d)) : '';
export const heure = d => d ? fH.format(new Date(d)).replace(':', 'h') : '';
export const cleJour = d => d ? fI.format(new Date(d)).split('/').reverse().join('-') : '9999';
export function ilya(d) {
  const m = Math.round((Date.now() - new Date(d)) / 6e4);
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`;
}
export const triskell = (c = '') => `<svg class="tri ${c}" viewBox="0 0 641 600" aria-hidden="true"><g transform="matrix(.103 0 0 -.103 7 703.5)"><path fill="currentColor" d="${window.TRI_D || ''}"/></g></svg>`;
const notee = n => NOTES.includes(n) ? n : '';
/** Couleur d'un avis : celle de sa note, sinon celle de l'ancien avis. */
export const couleur = x => COULEURS[(notee(x?.niveau) || notee(x?.potentiel))[0]] || AVIS[x?.avis]?.[1] || 'transparent';
export function pastille(x, vide = '') {
  const t = [notee(x?.niveau) && `Niv. ${x.niveau}`, notee(x?.potentiel) && `Pot. ${x.potentiel}`].filter(Boolean).join(' · ') || ancienAvis(x);
  return t ? `<span class="pastille" style="--c:${couleur(x) === 'transparent' ? 'var(--a4)' : couleur(x)}">${t}</span>` : vide;
}
const petitLogo = u => /^https:\/\/r2\.thesportsdb\.com\//.test(u) ? u + '/tiny' : u;
export const logo = (eq, t = '') => `<span class="logo ${t}">${urlSure(eq?.logo) ? `<img src="${e(petitLogo(urlSure(eq.logo)))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<b>${e((eq?.nom || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 3).toUpperCase())}</b></span>`;
export const options = (obj, sel, vide) => (vide !== undefined ? `<option value="">${vide}</option>` : '') + (Array.isArray(obj) ? obj.map(v => [v, v]) : Object.entries(obj)).map(([k, v]) => `<option value="${e(k)}" ${k === sel ? 'selected' : ''}>${e(v)}</option>`).join('');
export function telecharger(nom, contenu, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenu], { type })); a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Photos des effectifs d'app_scout (id → adresse), remplies par effectifs.js. */
export const PHOTOS = new Map();
const DATA_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** Photo ajoutée par le recruteur, sinon celle des effectifs, Wikimedia Commons, API-Football ou BSD, sinon les initiales. */
export function urlPhoto(j) {
  if (j?.photo && DATA_IMG.test(j.photo)) return j.photo;
  if (localStorage.getItem('kavout.eco')) return '';
  if (PHOTOS.has(j?.id)) return PHOTOS.get(j.id);
  if (/^[^/\\?#<>]+\.(jpe?g|png|webp)$/i.test(j?.wph || '')) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(j.wph)}?width=160`;
  const m = /^(af|bsd)-(\d+)$/.exec(j?.id || '');
  return !m ? '' : m[1] === 'af' ? `https://media.api-sports.io/football/players/${m[2]}.png` : `https://sports.bzzoiro.com/img/player/${m[2]}/`;
}
export const initiales = n => String(n || '?').split(/[\s.-]+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
export const photo = (j, t = '') => { const u = urlPhoto(j); return `<span class="ph ${t}"><b>${e(initiales(j?.nom))}</b>${u ? `<img src="${e(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>`; };
/** Photo choisie ou prise au téléphone : recadrée en carré et allégée (quelques Ko). */
export async function reduirePhoto(fichier, cote = 200) {
  const url = URL.createObjectURL(fichier);
  try {
    const im = await new Promise((ok, non) => { const i = new Image(); i.onload = () => ok(i); i.onerror = non; i.src = url; });
    const c = document.createElement('canvas'), m = Math.min(im.naturalWidth, im.naturalHeight); c.width = c.height = cote;
    c.getContext('2d').drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) * .2, m, m, 0, 0, cote, cote);
    return c.toDataURL('image/jpeg', .78);
  } finally { URL.revokeObjectURL(url); }
}
