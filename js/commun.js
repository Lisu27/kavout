// Référentiels du club et petits outils d'affichage.
export const AVIS = [
  { id: 'recruter', nom: 'À recruter', aide: 'Cible prioritaire : à présenter à la cellule', c: 'var(--a1)' },
  { id: 'suivre', nom: 'À suivre', aide: 'Profil intéressant : à revoir régulièrement', c: 'var(--a2)' },
  { id: 'revoir', nom: 'À revoir', aide: 'Pas assez d\'éléments pour trancher', c: 'var(--a3)' },
  { id: 'moyen', nom: 'Moyen', aide: 'Dans la moyenne, sans plus-value immédiate', c: 'var(--a4)' },
  { id: 'sanssuite', nom: 'Sans suite', aide: 'Ne correspond pas à nos besoins', c: 'var(--a5)' },
];
export const avis = id => AVIS.find(a => a.id === id);
export const QUALITES = [
  { id: 'excellent', nom: 'Excellent', n: 5 }, { id: 'tresbon', nom: 'Très bon', n: 4 }, { id: 'bon', nom: 'Bon', n: 3 },
  { id: 'moyen', nom: 'Moyen', n: 2 }, { id: 'faible', nom: 'Faible', n: 1 },
];
export const qualite = id => QUALITES.find(q => q.id === id);
export const CRITERES = {
  Technique: ['Première touche', 'Passe courte', 'Jeu long', 'Conduite', 'Dribble', 'Finition', 'Centre', 'Jeu de tête', 'Coups de pied arrêtés'],
  Tactique: ['Placement', 'Lecture du jeu', "Prise d'information", 'Appels', 'Pressing', 'Repli défensif'],
  Athlétique: ['Vitesse', 'Explosivité', 'Puissance', 'Endurance', 'Duel au sol', 'Duel aérien'],
  Mental: ['Leadership', 'Agressivité', 'Concentration', 'Calme', 'Régularité', 'Communication'],
};
export const POSTES = { GB: 'Gardien', DC: 'Défenseur central', DD: 'Latéral droit', DG: 'Latéral gauche', PD: 'Piston droit', PG: 'Piston gauche',
  MDF: 'Milieu défensif', MC: 'Milieu relayeur', MO: 'Milieu offensif', AD: 'Ailier droit', AG: 'Ailier gauche', ATT: 'Attaquant', DEF: 'Défenseur', MIL: 'Milieu' };
export const STATUTS = ['Identifié', 'En observation', 'Validé par la cellule', 'Contact pris', 'Écarté'];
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
export const HERMINE = '<path d="M12 1.2a1.7 1.7 0 110 3.4 1.7 1.7 0 010-3.4zM8 4.1a1.7 1.7 0 110 3.4 1.7 1.7 0 010-3.4zm8 0a1.7 1.7 0 110 3.4 1.7 1.7 0 010-3.4zM12 6.5c1 4.500 3.600 7.800 5.800 13.300-2.200-1-3.700-.6-4.500 1L12 23.500l-1.300-2.700c-.8-1.600-2.300-2-4.500-1C8.400 14.300 11 11 12 6.500z"/>';
export const hermines = n => `<span class="hermines" role="img" aria-label="${n} sur 5">${[1, 2, 3, 4, 5].map(i => `<svg viewBox="0 0 24 24" class="${i <= n ? 'on' : ''}">${HERMINE}</svg>`).join('')}</span>`;
export const triskell = (c = '') => `<svg class="tri ${c}" viewBox="0 0 641 600" aria-hidden="true"><g transform="matrix(.103 0 0 -.103 7 703.5)"><path fill="currentColor" d="${window.TRI_D || ''}"/></g></svg>`;
export const pastille = (id, vide = '') => { const a = avis(id); return a ? `<span class="pastille" style="--c:${a.c}">${a.nom}</span>` : vide; };
const petitLogo = u => /^https:\/\/r2\.thesportsdb\.com\//.test(u) ? u + '/tiny' : u;
export const logo = (eq, t = '') => `<span class="logo ${t}">${urlSure(eq?.logo) ? `<img src="${e(petitLogo(urlSure(eq.logo)))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<b>${e((eq?.nom || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 3).toUpperCase())}</b></span>`;
export const options = (obj, sel, vide) => (vide !== undefined ? `<option value="">${vide}</option>` : '') + (Array.isArray(obj) ? obj.map(v => [v, v]) : Object.entries(obj)).map(([k, v]) => `<option value="${e(k)}" ${k === sel ? 'selected' : ''}>${e(v)}</option>`).join('');
export function telecharger(nom, contenu, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenu], { type })); a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const DATA_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
/** Photo ajoutée par le recruteur, sinon Wikimedia Commons, API-Football ou BSD, sinon les initiales. */
export function urlPhoto(j) {
  if (j?.photo && DATA_IMG.test(j.photo)) return j.photo;
  if (localStorage.getItem('kavout.eco')) return '';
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
