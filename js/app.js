import * as S from './store.js';
import { D, chargerTout, depuisAppareil, preparer, comp, match, matchs, officielle, feuille, placer, memeNom, lireCompo, effectif, indicatif, scoresDirects, baseJoueurs, chercherBase, baseParId, BASE, logoComp, sombreComp } from './donnees.js';
import * as B from './source.js';
import * as K from './compte.js';
import { lireFeuille, reconnaitre } from './lecteur.js';
import * as E from './effectifs.js';
import { NOTES, COULEURS, rangNote, ETIQUETTES, OBSERVATION, INTERET, ancienStatut, ancienAvis, couleur, CRITERES, POSTES, SYSTEMES, EVTS, e, jour, court, heure, cleJour, ilya, triskell, pastille, logo, options, telecharger, photo, urlPhoto, reduirePhoto, initiales } from './commun.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), panneau = $('#panneau');
const sansFiltre = () => ({ q: '', niveau: '', potentiel: '', observation: '', interet: '', poste: '' });
const retourLien = K.retourEnErreur();
const etat = { comp: 'l2', jour: null, q: '', mode: 'observer', cote: 'dom', pan: null, j: sansFiltre(), edition: null, attente: false, oubli: retourLien ? 'form' : null, info: retourLien };
const NAV = [['accueil', 'Accueil'], ['matchs', 'Matchs'], ['joueurs', 'Joueurs'], ['listes', 'Listes'], ['reglages', 'Réglages']];
const route = () => { const [p, ...r] = location.hash.slice(2).split('/'); return { p: p || 'accueil', id: r.map(decodeURIComponent).join('/') }; };
const lien = (p, id) => `#/${p}${id ? '/' + encodeURIComponent(id) : ''}`;
const moiId = () => S.moi()?.id;
const fichePhoto = j => ({ ...j, photo: S.lire('joueur', j.id)?.photo });
const parDate = (a, b) => (a.date || '9').localeCompare(b.date || '9');
const recent = (a, b) => b.maj - a.maj;
/** Du match le plus proche au plus lointain (date puis heure) ; sans date, à la fin. */
const parHeure = (a, b) => (Date.parse(a.date) || 8.64e15) - (Date.parse(b.date) || 8.64e15);
/** Mes matchs favoris : ceux que j'ai marqués « j'y vais » (même donnée que « Je vais à ce match »). */
const favoris = () => S.tous('suivi').filter(s => s.prevu && s.par === moiId()).map(s => match(s.id.split('|')[0])).filter(Boolean);

function toast(t) { const n = $('#toast'); n.textContent = t; n.classList.add('vu'); clearTimeout(toast.m); toast.m = setTimeout(() => n.classList.remove('vu'), 2600); }
addEventListener('kavout-plein', () => toast("Mémoire de l'appareil pleine : exporte ton carnet puis allège-le."));

/* ------------------------------------------------------------ joueurs et observations */
const obsId = (m, j) => [m, j, moiId()].join('|');
const monObs = (m, j) => S.lire('obs', obsId(m, j));
const obsDe = j => S.tous('obs').filter(o => o.joueur === j).sort((a, b) => (match(b.match)?.date || '').localeCompare(match(a.match)?.date || ''));
const evalsDe = j => S.tous('eval').filter(v => v.joueur === j).sort(recent);
/** Dernières notes données par la cellule, bilans et matchs confondus. */
function courant(j) {
  const l = [...evalsDe(j), ...S.tous('obs').filter(o => o.joueur === j)].sort(recent), de = k => l.find(x => x[k])?.[k] || '';
  return { niveau: de('niveau'), potentiel: de('potentiel'), avis: de('avis'), qualite: de('qualite') };
}
const observationDe = j => j.observation || S.tous('entree').filter(x => x.joueur === j.id).sort(recent).map(x => ancienStatut(x.statut, 'observation')).find(Boolean) || 'none';
const interetDe = j => j.interet || 'none';
const etiquettes = x => (x.etiquettes || []).map(t => `<span class="pastille note">${e(t)}</span>`).join(' ');
const choixNotes = (action, champ, val, nom) => `<h3>${nom}</h3><div class="choix n" role="group" aria-label="${nom}">${NOTES.map(n => `<button data-a="${action}" data-v="${champ}|${n}" aria-pressed="${val === n}" style="--c:${COULEURS[n[0]]}">${n}</button>`).join('')}</div>`;
/** Notes puis étiquettes d'une observation (« obs ») ou d'une évaluation (« ev »). */
const saisieNotes = (qui, x) => `${ancienAvis(x) && !x.niveau && !x.potentiel ? `<p class="aide">Ancien avis : ${ancienAvis(x)}</p>` : ''}${choixNotes(qui + 'Note', 'niveau', x.niveau, 'Niveau actuel')}${choixNotes(qui + 'Note', 'potentiel', x.potentiel, 'Potentiel')}`;
const saisieEtiquettes = (qui, x) => `<h3>Étiquettes</h3><div class="grille">${ETIQUETTES.map(t => `<button data-a="${qui}Etiq" data-v="${e(t)}" class="${x.etiquettes?.includes(t) ? 'e' : ''}" aria-pressed="${!!x.etiquettes?.includes(t)}">${e(t)}</button>`).join('')}</div>`;
const noter = (x, v) => { const [champ, n] = v.split('|'); return { [champ]: x?.[champ] === n ? '' : n }; };
const basculer = (l = [], t) => l.includes(t) ? l.filter(x => x !== t) : [...l, t];
/** Ce que la base de joueurs sait en plus (naissance, nationalité, taille, pied). */
/** Id provisoire d'une fiche sans id de la base : même nom et même club donnent le même id, rien d'autre. La fiche reste « à identifier ». */
const idProvisoire = (nom, club) => 'm-' + S.slug(nom) + (club ? '-' + S.slug(club) : '');
const enPlus = id => { const b = baseParId(id); return b ? { naissance: b.ne && String(b.ne), nationalite: b.nat, taille: b.taille && String(b.taille), pied: b.pied, wph: b.wph } : {}; };
function noterJoueur(id, infos) { infos = { ...enPlus(id), ...infos }; const j = S.lire('joueur', id); const v = Object.fromEntries(Object.entries(infos).filter(([k, x]) => x && !j?.[k])); if (!j || Object.keys(v).length) S.poser('joueur', id, v); }
function joueurDuMatch(mid, jid) {
  const m = match(mid), f = feuille(mid);
  for (const c of ['dom', 'ext']) { const j = f[c].joueurs.find(x => x.id === jid); if (j) return { ...j, cote: c, club: m[c].nom, logo: m[c].logo, comp: m.comp }; }
  return null;
}
const retenir = (mid, jid) => { const j = joueurDuMatch(mid, jid); if (j) noterJoueur(jid, { nom: j.nom, poste: j.poste, club: j.club, logo: j.logo, comp: j.comp }); };
function tagsCumules(jid) { const n = {}; for (const o of S.tous('obs')) if (o.joueur === jid) for (const [t, v] of Object.entries(o.tags || {})) { n[t] = n[t] || { p: 0, m: 0 }; v > 0 ? n[t].p++ : v < 0 && n[t].m++; } return n; }

/* ------------------------------------------------------------ chrono du recruteur */
const suiviId = m => [m, moiId()].join('|');
const suivi = m => S.lire('suivi', suiviId(m)) || {};
function minute(m) {
  const s = suivi(m), c = s.chrono; if (!c) return null;
  if (c.etat === 'pause') return { t: 45, txt: 'Mi-temps' };
  if (c.etat === 'fin') return { t: null, txt: 'Match terminé' };
  const base = c.etat === '2' ? 45 : 0, min = Math.floor((Date.now() - c.debut) / 6e4) + base + 1, borne = c.etat === '2' ? 90 : 45;
  return min > borne ? { t: borne, plus: min - borne, txt: `${borne}+${min - borne}'` } : { t: min, txt: `${min}'` };
}

/* ------------------------------------------------------------ structure de page */
const coupe = () => navigator.onLine === false || D.horsLigne;
const majTexte = () => !D.index ? (D.erreur ? 'Calendriers indisponibles' : 'Chargement…') : coupe() ? `Hors ligne, feuilles reçues ${ilya(D.index.maj)}` : `Feuilles actualisées ${ilya(D.index.maj)}`;
function majEtat() { const n = $('#etat'), b = $('#coupe'), d = $('#demandeSynchro'); if (d && !d.dataset.occupe) d.disabled = coupe(); if (n) n.textContent = majTexte(); const q = $('#partage'); if (q) q.textContent = partageTexte(); if (b) { b.hidden = !coupe(); b.textContent = D.index ? `Hors ligne : dernière version, reçue ${ilya(D.index.maj)}. Tes notes sont bien enregistrées.` : 'Hors ligne. Tes notes sont bien enregistrées.'; } }
const roleTexte = () => K.actif() ? (K.admin() ? 'Administrateur' : 'Recruteur') : 'Sans compte';
const partageTexte = () => !K.actif() ? 'Notes sur cet appareil' : K.etat.texte || 'Connexion à la cellule…';
function coquille(contenu, actif) {
  return `<nav class="rail" aria-label="Menu"><a class="marque" href="#/accueil"><img src="assets/eag.png" alt="En Avant Guingamp" width="44"><span><b>Kavout</b><i>Cellule recrutement</i></span></a>
    <div class="menu">${NAV.map(([p, n]) => `<a href="#/${p}" ${p === actif ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</div>
    <div class="rail-bas"><span class="qui"><i aria-hidden="true">${e(initiales(S.moi()?.nom))}</i><span><b>${e(S.moi()?.nom)}</b><small>${roleTexte()}</small></span></span>${K.peutDemanderSynchro() ? `<button class="b" id="demandeSynchro" data-a="demanderSynchro"${coupe() ? ' disabled' : ''}>Synchroniser</button>` : ''}<span id="etat">${e(majTexte())}</span><span id="partage">${e(partageTexte())}</span></div></nav>
  <main id="page"><p id="coupe" class="bandeau" role="status" hidden></p>${contenu}</main>`;
}
const entete = (sur, titre, droite = '') => `<header class="tete"><div><h1>${titre}</h1><p class="sur">${sur}</p></div><div class="actions">${droite}</div></header>`;
const vide = (t, a = '') => `<div class="vide">${triskell()}<p>${t}</p>${a}</div>`;

function ligneMatch(m) {
  const n = new Set(S.tous('obs').filter(o => o.match === m.id).map(o => o.joueur)).size;
  const score = m.sd != null && m.se != null ? `<b class="score">${m.sd}<i>-</i>${m.se}</b>` : `<b class="score h">${heure(m.date) || '–'}</b>`;
  const st = m.st === 'encours' ? '<span class="direct">En direct</span>' : m.st === 'reporte' ? '<span class="gris">Reporté</span>' : m.st === 'annule' ? '<span class="gris">Annulé</span>'
    : (m.feuille === 'complete' || S.lire('feuille', m.id)?.dom) ? '<span class="ok">Feuille prête</span>' : m.feuille === 'partielle' ? '<span class="ok">Feuille partielle</span>' : '';
  const fav = !!suivi(m.id).prevu;
  return `<div class="lmw"><a class="lm" href="${lien('match', m.id)}"><span class="eq d">${e(m.dom.nom)}${logo(m.dom)}</span>${score}<span class="eq">${logo(m.ext)}${e(m.ext.nom)}</span><span class="lm-info">${st}${n ? `<em>${n} joueur${n > 1 ? 's' : ''} observé${n > 1 ? 's' : ''}</em>` : ''}</span></a><button class="etoile" data-a="favori" data-v="${e(m.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}" title="${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${fav ? '★' : '☆'}</button></div>`;
}

/* ------------------------------------------------------------ ACCUEIL */
function pageAccueil() {
  const ms = matchs().sort(parDate), auj = cleJour(new Date());
  const avenir = ms.filter(m => cleJour(m.date) >= auj && m.date);
  const eag = ms.filter(m => [m.dom.nom, m.ext.nom].some(n => /guingamp/i.test(n)) && m.comp === 'l2');
  const prochain = eag.find(m => m.st !== 'fini' && m.date && new Date(m.date) > Date.now() - 108e5);
  const mesSuivis = favoris().filter(m => cleJour(m.date) >= auj).sort(parHeure);
  const toutes = S.tous('obs').sort(recent), obs = toutes.slice(0, 5), joueurs = S.tous('joueur');
  const niveaux = joueurs.map(j => courant(j.id).niveau[0]), compte = Object.keys(COULEURS).map(l => [l, niveaux.filter(x => x === l).length]), n = l => compte.find(x => x[0] === l)[1];
  const max = Math.max(1, ...compte.map(x => x[1])), mois = toutes.filter(o => o.maj > Date.now() - 2592e6).length;
  // une petite journée (un ou deux matchs) laisse la place au jour suivant
  const jours = []; for (const m of avenir) { const k = cleJour(m.date); if (!jours.includes(k)) { if (jours.length && avenir.filter(x => jours.includes(cleJour(x.date))).length > 3) break; if (jours.length > 2) break; jours.push(k); } }
  const bloc = k => { const g = {}, l = avenir.filter(m => cleJour(m.date) === k); l.forEach(m => (g[m.comp] ||= []).push(m)); return `<section><h2>${k === auj ? "Matchs d'aujourd'hui" : jour(l[0].date)}</h2>${Object.entries(g).sort((a, b) => (comp(a[0]).ordre || 99) - (comp(b[0]).ordre || 99)).map(([c, x]) => `<div class="carte"><h3>${e(comp(c).nom)}<small>${e(comp(c).pays)}</small></h3>${x.map(ligneMatch).join('')}</div>`).join('')}</section>`; };
  const kpi = (v, t, x, h) => `<a class="kpi" href="${h}" ${x}><b>${v}</b><span>${t}</span></a>`;
  return `${astuce()}<header class="tete"><div><h1>Degemer mat, ${e(S.moi().nom.split(' ')[0])}</h1><p class="sur">${jour(new Date())}</p></div><div class="actions"><a class="b" href="#/matchs">Ouvrir un match</a><button class="b rouge" data-a="nouveauJoueur">Nouvelle fiche joueur</button></div></header>
  <div class="une">
    ${prochain ? `<a class="prochain" href="${lien('match', prochain.id)}"><span class="pr-t">Prochain match d'En Avant</span><span class="pr-a"><span>${logo(prochain.dom, 'g')}<b>${e(prochain.dom.nom)}</b></span><i>${heure(prochain.date) || '–'}</i><span>${logo(prochain.ext, 'g')}<b>${e(prochain.ext.nom)}</b></span></span><span class="pr-d">${jour(prochain.date)} · ${e(comp(prochain.comp).nom)}${prochain.j ? `, journée ${prochain.j}` : ''}</span></a>` : ''}
    <div class="kpis">${kpi(joueurs.length, joueurs.length > 1 ? 'joueurs suivis' : 'joueur suivi', 'data-a="filtreNiveau" data-v=""', '#/joueurs')}${kpi(n('A'), 'de niveau A', 'data-a="filtreNiveau" data-v="A"', '#/joueurs')}${kpi(mois, 'observations en 30 jours', '', '#/matchs')}${kpi(mesSuivis.length, mesSuivis.length > 1 ? 'matchs favoris' : 'match favori', 'data-a="voirFavoris"', '#/matchs')}</div>
  </div>
  <div class="deux"><div>
    ${mesSuivis.length ? `<section><h2>Mes matchs favoris</h2><div class="carte">${mesSuivis.slice(0, 6).map(m => `<p class="date-mini">${jour(m.date)} · ${heure(m.date) ? heure(m.date) + ' · ' : ''}${e(comp(m.comp).nom)}</p>${ligneMatch(m)}`).join('')}</div>${mesSuivis.length > 6 ? `<p class="aide"><a href="#/matchs" data-a="voirFavoris">Voir mes ${mesSuivis.length} matchs favoris</a></p>` : ''}</section>` : ''}
    ${jours.map(bloc).join('') || `<section><h2>Prochains matchs</h2>${vide(D.erreur ? 'Les calendriers ne sont pas encore disponibles. Ton carnet, lui, fonctionne.' : 'Aucun match à venir.')}</section>`}
  </div><aside>
    <section><h2>Niveaux vus par la cellule</h2><div class="carte barres">${compte.map(([l, n]) => `<a href="#/joueurs" data-a="filtreNiveau" data-v="${l}"><span>Niveau ${l}</span><i><u style="width:${n / max * 100}%;background:${COULEURS[l]}"></u></i><b>${n}</b></a>`).join('')}</div></section>
    <section><h2>Dernières observations</h2>${obs.length ? `<div class="carte">${obs.map(o => ligneObs(o, true)).join('')}</div>` : vide("Aucune observation pour l'instant. Ouvre un match et appuie sur un joueur.")}</section>
  </aside></div>`;
}
function ligneObs(o, avecNom) {
  const j = S.lire('joueur', o.joueur), m = match(o.match);
  const pos = Object.entries(o.tags || {}).filter(x => x[1] > 0).map(x => x[0]), neg = Object.entries(o.tags || {}).filter(x => x[1] < 0).map(x => x[0]);
  return `<article class="lo">${avecNom ? `<a class="lo-nom" href="${lien('joueur', o.joueur)}">${e(j?.nom || 'Joueur')}</a>` : ''}${pastille(o)} ${etiquettes(o)}
    <p class="lo-m">${m ? `<a href="${lien('match', m.id)}">${e(m.dom.nom)} – ${e(m.ext.nom)}</a> · ${court(m.date)}` : 'Match retiré'} · ${e(o.parNom || '')}</p>
    ${pos.length ? `<p class="plus">${pos.map(e).join(', ')}</p>` : ''}${neg.length ? `<p class="moins">${neg.map(e).join(', ')}</p>` : ''}
    ${(o.notes || []).length ? `<ul class="notes">${o.notes.map(n => `<li><b>${e(n.min || '')}</b>${e(n.t)}</li>`).join('')}</ul>` : ''}${o.texte ? `<p class="texte">${e(o.texte)}</p>` : ''}</article>`;
}

/* ------------------------------------------------------------ MATCHS */
function pageMatchs() {
  const ms = matchs().sort(parDate);
  const nbFav = favoris().filter(m => cleJour(m.date) >= cleJour(new Date())).length;
  const pays = {}; D.comps.forEach(c => (pays[c.pays] ||= []).push(c));
  const onglets = Object.entries(pays).map(([p, l]) => `<div class="pays"><span>${e(p)}</span><div>${l.map(c => `<button data-a="comp" data-v="${c.id}" aria-pressed="${etat.comp === c.id}">${logoComp(c.id) ? `<img class="lc ${sombreComp(c.id) ? 'sombre' : ''}" src="${e(logoComp(c.id))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${e(c.nom)}</button>`).join('')}</div></div>`).join('')
    + `<div class="pays"><span>Mes matchs</span><div><button data-a="comp" data-v="favoris" aria-pressed="${etat.comp === 'favoris'}">★ Favoris${nbFav ? ` (${nbFav})` : ''}</button></div></div><div class="pays"><span>Autres</span><div><button data-a="comp" data-v="perso" aria-pressed="${etat.comp === 'perso'}">Matchs ajoutés</button></div></div>`;
  let corps;
  if (etat.q.trim().length > 1) {
    const q = S.slug(etat.q), l = ms.filter(m => S.slug(m.dom.nom + ' ' + m.ext.nom).includes(q));
    const passes = l.filter(m => m.st === 'fini').slice(-12).reverse(), suite = l.filter(m => m.st !== 'fini').slice(0, 12);
    corps = [['À venir', suite], ['Joués', passes]].filter(x => x[1].length).map(([t, x]) => `<h2>${t}</h2><div class="carte">${x.map(m => `<p class="date-mini">${jour(m.date)} · ${e(comp(m.comp).nom)}</p>${ligneMatch(m)}`).join('')}</div>`).join('') || vide('Aucune équipe de ce nom.');
  } else {
    const l = ms.filter(m => m.comp === etat.comp), js = [...new Set(l.map(m => m.j).filter(Boolean))].sort((a, b) => a - b);
    if (etat.comp === 'favoris') {
      const f = favoris().sort(parHeure), auj = cleJour(new Date()), avenir = f.filter(m => m.date && cleJour(m.date) >= auj), passes = f.filter(m => !avenir.includes(m)).reverse(), jours = {};
      avenir.forEach(m => (jours[cleJour(m.date)] ||= []).push(m));
      corps = f.length ? Object.values(jours).map(x => `<div class="carte"><h3>${jour(x[0].date)}</h3>${x.map(m => `<p class="date-mini">${heure(m.date) ? heure(m.date) + ' · ' : ''}${e(comp(m.comp).nom)}</p>${ligneMatch(m)}`).join('')}</div>`).join('') + (passes.length ? `<h2>Déjà joués</h2><div class="carte">${passes.map(m => `<p class="date-mini">${jour(m.date)} · ${e(comp(m.comp).nom)}</p>${ligneMatch(m)}`).join('')}</div>` : '')
        : vide('Appuie sur l\'étoile d\'un match pour le retrouver ici, classé par date et par heure.');
    } else if (etat.comp === 'perso') corps = l.length ? `<div class="carte">${l.map(m => `<p class="date-mini">${jour(m.date)}</p>${ligneMatch(m)}`).join('')}</div>` : vide('Coupe, jeunes, match amical : ajoute ici les matchs qui ne sont pas au calendrier.');
    else {
      if (etat.jour == null || !js.includes(etat.jour)) etat.jour = journeeActuelle(l) ?? js[0];
      const i = js.indexOf(etat.jour), par = {};
      l.filter(m => m.j === etat.jour).forEach(m => (par[cleJour(m.date)] ||= []).push(m));
      const c = comp(etat.comp);
      corps = !js.length ? vide('Calendrier en attente : le robot ne l\'a pas encore chargé.') : `<div class="journee"><button data-a="jour" data-v="${js[i - 1] ?? ''}" ${i <= 0 ? 'disabled' : ''}>Précédente</button><h2>Journée ${etat.jour}</h2><button data-a="jour" data-v="${js[i + 1] ?? ''}" ${i >= js.length - 1 ? 'disabled' : ''}>Suivante</button></div>
      ${Object.entries(par).sort().map(([, x]) => `<div class="carte"><h3>${jour(x[0].date)}</h3>${x.map(ligneMatch).join('')}</div>`).join('')}
      <p class="aide">${B.LIGUES[c.id] ? (B.pret() ? 'Compositions probables les jours d\'avant, officielles dans l\'heure avant le match.' : 'Ajoute ta clé BSD dans Réglages pour recevoir les compositions.') : c.compos === false ? 'La source ne publie pas de compositions pour ce championnat : à saisir ou coller au stade.' : c.compos ? 'Compositions publiées automatiquement autour du coup d\'envoi.' : 'Calendrier et scores automatiques. Compositions : à lire ou saisir au stade, la source directe ne couvre pas ce championnat.'}</p>`;
    }
  }
  return entete('Calendriers et feuilles', 'Matchs', `<input type="search" id="q" placeholder="Chercher une équipe" value="${e(etat.q)}" data-i="qMatch" aria-label="Chercher une équipe"><button class="b" data-a="nouveauMatch">Ajouter un match</button>`)
    + `<div class="comps">${onglets}</div><div id="corps">${corps}</div>`;
}
function journeeActuelle(l) {
  const d = l.filter(m => m.date).map(m => [Math.abs(new Date(m.date) - Date.now() + (new Date(m.date) < Date.now() - 1728e5 ? 1728e5 : 0)), m.j]).sort((a, b) => a[0] - b[0]);
  return d[0]?.[1];
}

/* ------------------------------------------------------------ FEUILLE DE MATCH */
function pageMatch(id) {
  const m = match(id); if (!m) return vide(D.index ? 'Match introuvable.' : 'Chargement…');
  const f = feuille(id), s = suivi(id), mn = minute(id), c = s.chrono?.etat, edition = etat.mode === 'corriger';
  const nbObs = S.tous('obs').filter(o => o.match === id).length;
  const etapes = !c ? [['1', "Coup d'envoi"]] : c === '1' ? [['pause', 'Mi-temps']] : c === 'pause' ? [['2', 'Reprise']] : c === '2' ? [['fin', 'Fin du match']] : [['', 'Remettre à zéro']];
  return `<header class="tableau"><div class="tableau-haut"><a href="#/matchs">${e(comp(m.comp).nom)}${m.j ? ` · Journée ${m.j}` : ''}</a><span>${jour(m.date)}${heure(m.date) ? ', ' + heure(m.date) : ''}${m.stade ? ' · ' + e(m.stade) : ''}</span></div>
    <div class="affiche"><span class="eq d"><b>${e(m.dom.nom)}</b>${logo(m.dom, 'g')}</span>${m.sd == null && m.se == null ? `<strong class="hr">${heure(m.date) || '–'}</strong>` : `<strong>${m.sd ?? '–'}<i>${m.st === 'encours' ? 'direct' : ''}</i>${m.se ?? '–'}</strong>`}<span class="eq">${logo(m.ext, 'g')}<b>${e(m.ext.nom)}</b></span></div>
    <div class="chrono"><span id="minute">${mn ? mn.txt : ''}</span>${etapes.map(([v, n]) => `<button class="b ajonc" data-a="chrono" data-v="${v}">${n}</button>`).join('')}
      <button class="b clair" data-a="prevu" aria-pressed="${!!s.prevu}">${s.prevu ? '★ Dans mes favoris' : '☆ Ajouter aux favoris'}</button></div></header>
  <div class="barre"><div class="seg" role="group" aria-label="Mode">${[['observer', 'Observer'], ['terrain', 'Terrain'], ['forme', 'À surveiller'], ['bilan', `Bilan${nbObs ? ` (${nbObs})` : ''}`], ['corriger', 'Corriger la feuille']].map(([v, n]) => `<button data-a="mode" data-v="${v}" aria-pressed="${etat.mode === v}">${n}</button>`).join('')}</div>
    ${f.source && !f.probable && f.dom.joueurs.length && !Object.values(f.corr).some(Boolean) ? `<span class="aide">Composition officielle reçue ${ilya(f.maj)}</span>` : ''}</div>
  ${f.probable && !f.corr.dom && !f.corr.ext ? '<p class="bandeau">Composition probable, estimée par la source. L\'officielle la remplace dans l\'heure avant le match.</p>' : ''}${B.couvert(m) && B.etat.erreur ? `<p class="bandeau">${e(B.etat.erreur)}</p>` : ''}
  ${majOff(id, m, f)}
  ${etat.mode === 'observer' ? phares(id, m, f) : ''}
  ${edition ? edFeuille(id, m, f) : etat.mode === 'terrain' ? vueTerrain(id, m, f) : etat.mode === 'forme' ? vueForme(id, m, f) : etat.mode === 'bilan' ? vueBilan(id) : vueObserver(id, m, f)}`;
}
function majOff(id, m, f) {
  return ['dom', 'ext', 'evts'].filter(k => f.corr[k] && f.off[k]).map(k => `<p class="bandeau">${k === 'evts' ? 'Les faits de match ont été corrigés' : `La composition de ${e(m[k].nom)} a été corrigée`} par ${e(S.lire('feuille', id)?.majPar || 'un recruteur')}. <button class="lien" data-a="officiel" data-v="${k}">Reprendre la version officielle</button></p>`).join('');
}
function evtsJoueur(f, cote, nom) {
  return f.evts.filter(v => v.cote === cote && (v.joueur === nom || (v.type === 'chg' && v.autre === nom))).map(v => {
    const t = `${v.min ?? ''}${v.plus ? '+' + v.plus : ''}'`;
    return v.type === 'chg' ? `<span class="ev ${v.joueur === nom ? 'in' : 'out'}">${v.joueur === nom ? 'Entré' : 'Sorti'} ${t}</span>` : `<span class="ev ${v.type}">${v.type === 'jaune' ? 'Jaune' : v.type === 'rouge' ? 'Rouge' : v.type === 'csc' ? 'CSC' : 'But'} ${t}</span>`;
  }).join('');
}
function ligneJoueur(id, f, c, j) {
  const o = monObs(id, j.id), autres = S.tous('obs').filter(x => x.match === id && x.joueur === j.id && x.par !== moiId()).length;
  return `<button class="lj" data-a="ouvrirJoueur" data-v="${e(j.id)}" style="--c:${couleur(o)}"><i class="num">${j.num ?? ''}</i>${photo(fichePhoto(j))}<span class="lj-nom"><b>${e(j.nom)}</b><small>${e(POSTES[j.poste] || '')}${autres ? ` · ${autres} autre${autres > 1 ? 's' : ''} avis` : ''}</small></span><span class="evs">${evtsJoueur(f, c, j.nom)}</span>${o ? pastille(o, '<span class="pastille note">Note</span>') : ''}</button>`;
}
function vueObserver(id, m, f) {
  const bloc = c => { const q = f[c], t = q.joueurs.filter(j => j.tit), r = q.joueurs.filter(j => !j.tit);
    return `<section class="equipe ${etat.cote === c ? 'on' : ''}"><h2>${logo(m[c])}${e(m[c].nom)}</h2><p class="dispo">${f.off[c] && q.systeme ? `<b>${e(q.systeme)}</b>` : `<label>Dispositif <select data-c="edEq" data-v="${c}|systeme">${options([...new Set([...SYSTEMES, q.systeme].filter(Boolean))], q.systeme, 'À préciser')}</select></label>`}${q.coach ? `<span>Entraîneur : ${e(q.coach)}</span>` : ''}</p>
    ${q.joueurs.length ? `<div class="carte serre">${t.map(j => ligneJoueur(id, f, c, j)).join('')}${r.length ? `<h3>Remplaçants</h3>${r.map(j => ligneJoueur(id, f, c, j)).join('')}` : ''}</div>`
      : vide(m.st === 'avenir' ? 'Composition pas encore publiée.' : 'Composition non fournie par la source.', `<button class="b rouge" data-a="coller" data-v="${c}">Lire une feuille (photo ou texte)</button>`)}
    <div class="rapide"><input placeholder="Ajouter un joueur vu (n° et nom)" data-k="ajoutRapide" data-v="${c}" aria-label="Ajouter un joueur à ${e(m[c].nom)}" list="connus"></div>${blocEffectif(m, f, c)}</section>`; };
  return `<div class="seg mob" role="group" aria-label="Équipe">${['dom', 'ext'].map(c => `<button data-a="cote" data-v="${c}" aria-pressed="${etat.cote === c}">${e(m[c].nom)}</button>`).join('')}</div>
    <div class="deux egal">${bloc('dom')}${bloc('ext')}</div>${datalist()}
    <section class="contexte"><h2>Mon contexte de match</h2><div class="carte champs"><label>Vu<select data-c="suivi" data-v="vu">${options(['Au stade', 'En vidéo', 'En direct TV'], suivi(id).vu, 'À préciser')}</select></label><label class="large">Remarque générale<textarea rows="2" data-c="suivi" data-v="note" placeholder="Météo, pelouse, rythme, enjeu">${e(suivi(id).note)}</textarea></label></div></section>`;
}
function blocEffectif(m, f, c) {
  if (f[c].joueurs.filter(j => j.tit).length >= 11 && f[c].joueurs.length >= 16) return '';
  const l = effectif(m[c].nom).filter(j => !f[c].joueurs.some(x => x.id === j.id)).slice(0, 40);
  return l.length ? `<details class="effectif" open><summary>Effectif connu de ${e(m[c].nom)}</summary><p class="aide">Un appui met le joueur sur la feuille : les 11 premiers sont titulaires.${l.some(j => j.indicatif) ? ` Liste indicative tirée de Wikipédia (CC BY-SA, page modifiée le ${court(indicatif(m[c].nom).maj)}) : vérifie les numéros.` : ''}</p><div class="puces">${l.map(j => `<button class="puce" data-a="effectif" data-v="${c}|${e(j.id)}">${j.num ? `<i>${j.num}</i>` : ''}${e(j.nom)}</button>`).join('')}</div></details>` : '';
}
/* ---------- lecture d'une feuille : photo lue par l'appareil ou texte copié, puis aperçu à valider */
const aideLecture = () => apple() ? "Photographie la feuille, ouvre la photo, appuie longuement sur le texte, « Tout sélectionner », « Copier », puis colle ici. Ou touche la zone puis « Scanner du texte »."
  : /Android/.test(navigator.userAgent) ? "Photographie la feuille, ouvre la photo avec Lens, « Texte », « Tout sélectionner », « Copier », puis colle ici."
  : /Mac/.test(navigator.platform) ? "Ouvre la photo dans Aperçu ou Photos, sélectionne le texte à la souris, copie-le, puis colle-le ici."
  : "Ouvre la photo dans l'application Photos ou l'Outil Capture, choisis « Copier le texte », puis colle-le ici.";
function lecture(id, texte, cote, inverse) {
  const m = match(id), r = lireFeuille(texte, m.dom.nom, m.ext.nom); let { dom, ext } = r;
  if (r.une) { const q = dom.joueurs.length ? dom : ext, v = { joueurs: [], coach: '' }; dom = cote === 'dom' ? q : v; ext = cote === 'ext' ? q : v; }
  if (inverse) [dom, ext] = [ext, dom];
  const deja = feuille(id), out = { une: r.une, rejets: r.rejets, evts: [] }, noms = { dom: new Map(), ext: new Map() };
  for (const [c, q] of [['dom', dom], ['ext', ext]]) {
    const connus = [...deja[c].joueurs, ...effectif(m[c].nom).filter(x => !deja[c].joueurs.some(j => j.id === x.id))], pris = new Set();
    out[c] = { coach: q.coach, joueurs: q.joueurs.map(j => { const k = reconnaitre(j.nom, connus.filter(x => !pris.has(x.id))); if (!k) { noms[c].set(j.nom, j.nom); return j; } pris.add(k.id); noms[c].set(j.nom, k.nom); return { ...j, id: k.id, lu: j.nom, nom: k.nom, poste: j.poste || k.poste }; }) };
  }
  out.evts = r.evts.map(v => { const c = inverse ? (v.cote === 'dom' ? 'ext' : 'dom') : v.cote; return { ...v, cote: c, joueur: noms[c].get(v.joueur) || v.joueur, autre: noms[c].get(v.autre) || v.autre }; });
  return out;
}
function apercu() {
  const z = $('#apercu'), p = etat.lec; if (!z || !p) return;
  const t = $('.feuillet textarea[name=t]').value; p.r = t.trim() ? lecture(p.id, t, p.cote, p.inverse) : null;
  if (!p.r) { z.innerHTML = ''; return; }
  const m = match(p.id), n = p.r.dom.joueurs.length + p.r.ext.joueurs.length;
  if (!n) { z.innerHTML = '<p class="bandeau">Aucun joueur reconnu dans ce texte.</p>'; return; }
  const al = []; for (const c of ['dom', 'ext']) { const j = p.r[c].joueurs, k = j.filter(x => x.tit).length; if (j.length && k !== 11) al.push(`${m[c].nom} : ${k} titulaire${k > 1 ? 's' : ''} au lieu de 11.`); if (j.some(x => x.doute)) al.push(`${m[c].nom} : numéro à vérifier pour ${j.filter(x => x.doute).map(x => x.nom).join(', ')}.`); }
  if (p.r.rejets.length) al.push(`Numéro en double, non repris : ${p.r.rejets.join(', ')}. Si les deux équipes sont mélangées, recommence avec une photo par équipe.`);
  z.innerHTML = `${al.map(x => `<p class="bandeau">${e(x)}</p>`).join('')}<div class="actions">${p.r.une ? `<button type="button" class="b" data-a="lecCote">Mettre chez ${e(m[p.cote === 'dom' ? 'ext' : 'dom'].nom)}</button>` : '<button type="button" class="b" data-a="lecInverser">Inverser les équipes</button>'}</div>
    <div class="lus">${['dom', 'ext'].map(c => p.r[c].joueurs.length ? `<div><h3>${e(m[c].nom)}</h3><ol>${p.r[c].joueurs.map(j => `<li class="${j.tit ? '' : 'rem'}${j.doute ? ' doute' : ''}"><i>${j.num ?? '?'}</i><span>${e(j.nom)}${j.lu && j.lu !== j.nom ? ` <small>lu : ${e(j.lu)}</small>` : ''}</span></li>`).join('')}</ol></div>` : '').join('')}</div>${p.r.evts.length ? `<p class="aide">${p.r.evts.length} changement${p.r.evts.length > 1 ? 's' : ''} trouvé${p.r.evts.length > 1 ? 's' : ''}.</p>` : ''}`;
}
function validerLecture() {
  const p = etat.lec; if (!p?.r || !(p.r.dom.joueurs.length + p.r.ext.joueurs.length)) { toast('Aucun joueur reconnu.'); return false; }
  const f = feuille(p.id), av = ['dom', 'ext'].filter(c => p.r[c].joueurs.length && f[c].joueurs.length), m = match(p.id);
  if (av.length && !confirm(`Remplacer la composition déjà présente (${av.map(c => m[c].nom).join(' et ')}) ?`)) return false;
  let n = 0;
  for (const c of ['dom', 'ext']) { const l = p.r[c].joueurs; if (!l.length) continue;
    const vus = f[c].joueurs.filter(j => S.tous('obs').some(o => o.match === p.id && o.joueur === j.id));   // un joueur déjà observé ne disparaît jamais
    ajouterA(p.id, c, l, true); const q = copie(p.id, c); vus.forEach(j => q.joueurs.some(x => x.id === j.id) || q.joueurs.push({ ...j, tit: false })); if (p.r[c].coach) q.coach = p.r[c].coach; poserPartie(p.id, c, q); n += l.length; }
  if (p.r.evts.length) { const x = copie(p.id, 'evts'); p.r.evts.forEach(v => x.some(y => y.type === v.type && y.cote === v.cote && y.joueur === v.joueur) || x.push(v)); x.sort((a, b) => (a.min ?? 999) - (b.min ?? 999)); poserPartie(p.id, 'evts', x); }
  etat.lec = null; toast(`${n} joueurs sur la feuille`);
}
const datalist = () => `<datalist id="connus">${S.tous('joueur').slice(0, 400).map(j => `<option value="${e(j.nom)}">${e(j.club || '')}</option>`).join('')}</datalist>`;
function vueTerrain(id, m, f) {
  const pts = c => { const p = placer(f[c]); return f[c].joueurs.filter(j => p.has(j.id)).map(j => { const [d, l] = p.get(j.id), o = monObs(id, j.id);
    return `<button class="pion ${c}" style="--d:${(c === 'dom' ? 6 + d * 38 : 93 - d * 38).toFixed(1)}%;--l:${(c === 'dom' ? l * 100 : 100 - l * 100).toFixed(1)}%;--c:${couleur(o)}" data-a="ouvrirJoueur" data-v="${e(j.id)}"><i class="${urlPhoto(fichePhoto(j)) ? 'avec' : ''}">${urlPhoto(fichePhoto(j)) ? `${photo(fichePhoto(j))}<em>${j.num ?? ''}</em>` : j.num ?? ''}</i><span>${e(nomCourt(j.nom))}</span></button>`; }).join(''); };
  return f.dom.joueurs.length || f.ext.joueurs.length ? `<div class="terrain"><div class="craie"></div>${pts('dom')}${pts('ext')}</div>` : vide('Le terrain s\'affiche dès que la composition est connue.');
}
const formes = new Map();
/** Meilleurs joueurs des deux équipes sur leurs derniers matchs : calculés une fois, puis la page se redessine. */
function chargerForme(id, m) {
  const r = formes.get(id); if (r) return r;
  formes.set(id, { attente: true });
  B.aSurveiller(m).then(x => formes.set(id, x || { rien: true }), () => formes.set(id, { rien: true }))
    .then(() => { if (route().p === 'match' && route().id === id) rendreDoux(); if (formes.get(id).rien) setTimeout(() => formes.delete(id), 30000); });
  return formes.get(id);
}
/** Le joueur de la feuille qui porte l'id du joueur des statistiques : un nom voisin ne suffit pas, la note partirait sur un homonyme. */
const surFeuille = (liste, j) => liste.find(x => x.id === E.canon(j.id));
/** Joueurs phares d'un match à venir : 3 par équipe, en haut de la page, sans rien demander. */
function phares(id, m, f) {
  if (!B.LIGUES[m.comp] || !B.pret() || m.st === 'fini' || m.st === 'encours' || m.exemple) return '';
  const r = chargerForme(id, m);
  if (r.attente) return '<section class="phares"><h2>Joueurs phares</h2><p class="aide">Calcul sur les derniers matchs des deux équipes…</p></section>';
  if (r.rien || (!r.dom && !r.ext)) return '';
  const v = x => x.toFixed(1).replace('.', ','), s = n => n > 1 ? 's' : '';
  const equipe = c => {
    const q = r[c]; if (!q) return `<div><h3>${logo(m[c])}${e(m[c].nom)}</h3><p class="aide">Pas de statistiques pour cette équipe.</p></div>`;
    const de = x => q.joueurs.find(j => j.id === x), choix = [];
    const ajoute = (j, pourquoi) => { if (j && choix.length < 3 && !choix.some(x => x.j.id === j.id)) choix.push({ j, pourquoi }); };
    const mn = t => q.meneurs.find(x => x.titre === t);
    ajoute(de(q.top[0]), j => `${v(j.note)} de note moyenne`);
    for (const t of ['Buteur', 'Passeur', 'Créateur', 'Dribbleur']) { const x = mn(t); if (x) ajoute(de(x.id), () => x.valeur); }
    for (const x of q.top.slice(1)) ajoute(de(x), j => `${v(j.note)} de note moyenne`);
    const sur = j => surFeuille(f[c].joueurs, j);
    const etiq = j => { const x = sur(j); return !f[c].joueurs.length ? '' : x ? (x.tit ? (f.probable ? 'titulaire probable' : 'titulaire') : 'remplaçant') : f[c].joueurs.some(y => memeNom(y.nom, j.nom)) ? '' : 'absent de la feuille'; };   // un nom voisin : on ne sait pas
    return `<div><h3>${logo(m[c])}${e(m[c].nom)}</h3><div class="carte serre">${choix.map(({ j, pourquoi }) => { const x = sur(j); return `<button class="lj forme" ${x ? `data-a="ouvrirJoueur" data-v="${e(x.id)}"` : `data-a="formeFiche" data-v="${c}|${e(j.id)}"`}><i class="num">${x?.num ?? j.num ?? ''}</i><span class="lj-nom"><b>${e(j.nom)}</b><small>${e([POSTES[j.poste], pourquoi(j), j.buts && !/but/.test(pourquoi(j)) ? `${j.buts} but${s(j.buts)}` : '', etiq(j)].filter(Boolean).join(' · '))}</small></span></button>`; }).join('')}</div></div>`;
  };
  return `<section class="phares"><h2>Joueurs phares</h2><p class="aide">D'après les ${Math.max(r.dom?.nb || 0, r.ext?.nb || 0)} derniers matchs de championnat. Le détail est dans « À surveiller ».</p><div class="deux egal">${equipe('dom')}${equipe('ext')}</div></section>`;
}
function vueForme(id, m, f) {
  if (!B.LIGUES[m.comp]) return vide('Pas de statistiques de joueurs publiées pour ce championnat.');
  const r = chargerForme(id, m);
  if (r.attente) return vide('Calcul des statistiques des derniers matchs.');
  if (r.rien) return vide(B.pret() ? 'Statistiques indisponibles pour le moment.' : 'Ajoute ta clé BSD dans Réglages pour voir les meilleurs joueurs.');
  const v = x => x == null ? '' : x.toFixed(1).replace('.', ',');
  const bloc = c => { const q = r[c]; if (!q) return `<section class="equipe ${etat.cote === c ? 'on' : ''}"><h2>${logo(m[c])}${e(m[c].nom)}</h2>${vide('Statistiques indisponibles pour cette équipe.')}</section>`;
    const de = x => q.joueurs.find(j => j.id === x), sur = j => surFeuille(f[c].joueurs, j), etiq = j => { const s = sur(j); return !f[c].joueurs.length ? '' : s ? (s.tit ? (f.probable ? 'Titulaire probable' : 'Titulaire') : 'Remplaçant') : f[c].joueurs.some(y => memeNom(y.nom, j.nom)) ? '' : 'Absent de la feuille'; };
    const ligne = (j, gauche, droite) => { const s = sur(j); return `<button class="lj forme" ${s ? `data-a="ouvrirJoueur" data-v="${e(s.id)}"` : `data-a="formeFiche" data-v="${c}|${e(j.id)}"`}><i class="num">${s?.num ?? j.num ?? ''}</i><span class="lj-nom"><b>${e(j.nom)}</b><small>${e([gauche, etiq(j)].filter(Boolean).join(' · '))}</small></span><span class="val">${droite}</span></button>`; };
    const top = [...q.top, q.gardien].filter(Boolean).map(de);
    return `<section class="equipe ${etat.cote === c ? 'on' : ''}"><h2>${logo(m[c])}${e(m[c].nom)}</h2><p class="aide">${q.nb} dernier${q.nb > 1 ? 's' : ''} match${q.nb > 1 ? 's' : ''} de championnat, du ${court(q.depuis)} au ${court(q.jusqua)}</p>
      <h3>Mieux notés</h3><div class="carte serre">${top.map(j => ligne(j, `${POSTES[j.poste] || ''}${j.poste ? ', ' : ''}${j.min} min${j.buts ? `, ${j.buts} but${j.buts > 1 ? 's' : ''}` : ''}${j.passes ? `, ${j.passes} passe${j.passes > 1 ? 's' : ''} déc.` : ''}`, `<b>${v(j.note)}</b>`)).join('') || '<p class="aide">Pas assez de temps de jeu.</p>'}</div>
      <h3>Meilleur par domaine</h3><div class="carte serre">${q.meneurs.map(x => ligne(de(x.id), x.valeur, `<em>${e(x.titre)}</em>`)).join('')}</div></section>`; };
  return `<div class="seg mob" role="group" aria-label="Équipe">${['dom', 'ext'].map(c => `<button data-a="cote" data-v="${c}" aria-pressed="${etat.cote === c}">${e(m[c].nom)}</button>`).join('')}</div><div class="deux egal">${bloc('dom')}${bloc('ext')}</div><p class="aide">Note moyenne sur 10 calculée par la source, pondérée par les minutes. Joueurs ayant joué au moins 30 % du temps, sauf buteur et passeur. C'est un repère pour choisir qui regarder, pas un avis.</p>`;
}
const nomCourt = n => { const p = String(n).split(' '); return p.length > 1 ? p.slice(1).join(' ') : n; };
function vueBilan(id) {
  const o = S.tous('obs').filter(x => x.match === id).sort((a, b) => rangNote(a.niveau) - rangNote(b.niveau));
  const s = S.tous('suivi').filter(x => x.id.startsWith(id + '|') && (x.note || x.vu));
  return (s.length ? `<div class="carte champs">${s.map(x => `<p><b>${e(x.parNom)}</b>${x.vu ? ` (${e(x.vu.toLowerCase())})` : ''} ${e(x.note || '')}</p>`).join('')}</div>` : '') + (o.length ? `<div class="carte">${o.map(x => ligneObs(x, true)).join('')}</div><p><button class="b" data-a="imprimer">Imprimer le bilan</button></p>` : vide('Aucun joueur observé sur ce match.'));
}

/* ---------- correction de la feuille */
function copie(id, k) { const f = feuille(id); return JSON.parse(JSON.stringify(k === 'evts' ? f.evts : f[k])); }
function edFeuille(id, m, f) {
  const eq = c => `<section><h2>${logo(m[c])}${e(m[c].nom)}</h2><div class="carte"><div class="champs"><label>Système<input list="sys" value="${e(f[c].systeme)}" data-c="edEq" data-v="${c}|systeme"></label><label class="large">Entraîneur<input value="${e(f[c].coach)}" data-c="edEq" data-v="${c}|coach"></label></div>
    <div class="ed">${f[c].joueurs.map((j, i) => `<div class="ed-l"><input class="n" inputmode="numeric" value="${j.num ?? ''}" data-c="edJ" data-v="${c}|${i}|num" aria-label="Numéro"><input value="${e(j.nom)}" data-c="edJ" data-v="${c}|${i}|nom" aria-label="Nom"><select data-c="edJ" data-v="${c}|${i}|poste" aria-label="Poste">${options(POSTES, j.poste, 'Poste')}</select><select data-c="edJ" data-v="${c}|${i}|tit" aria-label="Statut"><option value="1" ${j.tit ? 'selected' : ''}>Titulaire</option><option value="" ${j.tit ? '' : 'selected'}>Remplaçant</option></select><button class="lien" data-a="edRetirer" data-v="${c}|${i}">Retirer</button></div>`).join('')}</div>
    <div class="actions"><button class="b" data-a="edAjouter" data-v="${c}">Ajouter un joueur</button><button class="b" data-a="coller" data-v="${c}">Lire une feuille (photo ou texte)</button></div></div></section>`;
  const local = m.date ? new Date(new Date(m.date) - new Date(m.date).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  return `<div class="carte champs"><label>Score domicile<input inputmode="numeric" value="${m.sd ?? ''}" data-c="edInfo" data-v="sd"></label><label>Score extérieur<input inputmode="numeric" value="${m.se ?? ''}" data-c="edInfo" data-v="se"></label><label>Coup d'envoi<input type="datetime-local" value="${local}" data-c="edInfo" data-v="date"></label><label class="large">Stade<input value="${e(m.stade)}" data-c="edInfo" data-v="stade"></label>${m.corrige ? '<button class="lien" data-a="officiel" data-v="infos">Revenir au score et à la date officiels</button>' : ''}${m.perso ? '<button class="lien" data-a="supprimerMatch">Supprimer ce match</button>' : ''}</div>
  <datalist id="sys">${SYSTEMES.map(s => `<option value="${s}">`).join('')}</datalist><div class="deux egal">${eq('dom')}${eq('ext')}</div>
  <section><h2>Faits de match</h2><div class="carte"><div class="ed">${f.evts.map((v, i) => `<div class="ed-l ev5"><input class="n" inputmode="numeric" value="${v.min ?? ''}" data-c="edV" data-v="${i}|min" aria-label="Minute"><select data-c="edV" data-v="${i}|type" aria-label="Type">${options(EVTS, v.type)}</select><select data-c="edV" data-v="${i}|cote" aria-label="Équipe"><option value="dom" ${v.cote === 'dom' ? 'selected' : ''}>${e(m.dom.nom)}</option><option value="ext" ${v.cote === 'ext' ? 'selected' : ''}>${e(m.ext.nom)}</option></select><input value="${e(v.joueur)}" list="j-${v.cote}" placeholder="${v.type === 'chg' ? 'Entrant' : 'Joueur'}" data-c="edV" data-v="${i}|joueur" aria-label="Joueur"><input value="${e(v.autre)}" list="j-${v.cote}" placeholder="${v.type === 'chg' ? 'Sortant' : 'Passeur'}" data-c="edV" data-v="${i}|autre" aria-label="Second joueur"><button class="lien" data-a="edVRetirer" data-v="${i}">Retirer</button></div>`).join('')}</div><button class="b" data-a="edVAjouter">Ajouter un fait de match</button></div></section>
  ${['dom', 'ext'].map(c => `<datalist id="j-${c}">${f[c].joueurs.map(j => `<option value="${e(j.nom)}">`).join('')}</datalist>`).join('')}`;
}
const poserPartie = (id, k, v) => S.poser('feuille', id, { [k]: v });
function idJoueur(mid, c, nom) {
  const m = match(mid);
  return idProvisoire(nom, m[c].nom);
}
function ajouterA(mid, c, liste, remplacer) {
  const q = copie(mid, c); if (remplacer) q.joueurs = [];
  for (const x of liste) { const jid = x.id || idJoueur(mid, c, x.nom); if (!x.nom || q.joueurs.some(j => j.id === jid)) continue; q.joueurs.push({ id: jid, num: x.num ?? null, nom: x.nom, poste: POSTES[x.poste] ? x.poste : (S.lire('joueur', jid)?.poste || ''), tit: !!x.tit }); }
  poserPartie(mid, c, q);
}

/* ------------------------------------------------------------ PANNEAU (saisie au bord du terrain) */
function ouvrirPanneau(html, large) { panneau.innerHTML = `<div class="voile" data-a="fermer"></div><div class="feuillet ${large ? 'large' : ''}" role="dialog" aria-modal="true">${html}</div>`; panneau.hidden = false; document.body.classList.add('fige'); }
/** Garde ce qui est en cours de frappe avant de redessiner. */
function garder() { const n = document.activeElement; if (n?.tagName === 'TEXTAREA' && n.dataset.c) C[n.dataset.c](n.dataset.v, n.value); }
function fermer() { garder(); panneau.hidden = true; panneau.innerHTML = ''; etat.pan = null; document.body.classList.remove('fige'); rendre(); }
function panneauJoueur(mid, jid) {
  const j = joueurDuMatch(mid, jid); if (!j) return;
  etat.pan = { mid, jid };
  const o = monObs(mid, jid) || {}, mn = minute(mid), autres = S.tous('obs').filter(x => x.match === mid && x.joueur === jid && x.par !== moiId());
  const garde = $('.feuillet')?.scrollTop || 0, ecrit = $('#noteMin')?.value || '';
  ouvrirPanneau(`<header class="pj avecph">${photo(fichePhoto(j), 'm')}<div><h2>${e(j.nom)}</h2><p>${[j.num && 'n° ' + j.num, j.club, POSTES[j.poste]].filter(Boolean).map(e).join(' · ')}</p></div><button class="b clair" data-a="fermer">← Retour au match</button></header>
  <div class="pc">${saisieNotes('obs', o)}
  <h3>Note à la minute${mn ? ` <em>${mn.txt}</em>` : ''}</h3><div class="saisie"><input id="noteMin" placeholder="Ce que je viens de voir" data-k="noteMin" value="${e(ecrit)}"><button class="b rouge" data-a="noteMin">Noter</button></div>
  ${(o.notes || []).length ? `<ul class="notes">${o.notes.map((n, i) => `<li><b>${e(n.min || '')}</b>${e(n.t)}<button class="lien" data-a="noteOter" data-v="${i}">Retirer</button></li>`).join('')}</ul>` : ''}
  <h3>Points forts et points faibles <em>un appui : point fort, deux : point faible, trois : rien</em></h3>${grille(o.tags || {}, 'tag')}
  ${saisieEtiquettes('obs', o)}
  <h3>Observation</h3><textarea rows="4" data-c="obsTexte" placeholder="Synthèse du match pour ce joueur">${e(o.texte)}</textarea>
  ${autres.length ? `<h3>Avis des autres recruteurs</h3>${autres.map(x => ligneObs(x)).join('')}` : ''}
  <div class="actions bas"><button class="b" data-a="ajoutListe" data-v="${e(jid)}">Ajouter à une liste</button><button class="b" data-a="versFiche" data-v="${e(jid)}">Fiche joueur</button>${o.id ? '<button class="lien" data-a="obsSupprimer">Effacer mon observation</button>' : ''}</div>
  <div class="retour-bas"><button class="b rouge" data-a="fermer">Enregistré · retour au match</button></div></div>`);
  $('.feuillet').scrollTop = garde;
}
const grille = (t, action, n = {}) => Object.entries(CRITERES).map(([g, l]) => `<div class="grille"><span>${g}</span>${l.map(x => `<button data-a="${action}" data-v="${e(x)}" class="${t[x] > 0 ? 'p' : t[x] < 0 ? 'm' : ''}" aria-label="${e(x)} : ${t[x] > 0 ? 'point fort' : t[x] < 0 ? 'point faible' : 'non renseigné'}">${e(x)}${n[x] ? `<small>${n[x].p ? '+' + n[x].p : ''}${n[x].m ? ' −' + n[x].m : ''}</small>` : ''}</button>`).join('')}</div>`).join('');
const tourner = (t, x) => { const r = { ...t }; r[x] = r[x] > 0 ? -1 : r[x] < 0 ? 0 : 1; if (!r[x]) delete r[x]; return r; };
function majObs(v) { const { mid, jid } = etat.pan; retenir(mid, jid); S.poser('obs', obsId(mid, jid), { match: mid, joueur: jid, par: moiId(), parNom: S.moi().nom, ...v }); }

/* ------------------------------------------------------------ JOUEURS */
function pageJoueurs() {
  const f = etat.j, q = S.slug(f.q);
  const l = S.tous('joueur').map(j => ({ j, c: courant(j.id), o: observationDe(j), n: S.tous('obs').filter(o => o.joueur === j.id).length }))
    .filter(x => (!q || S.slug(x.j.nom + ' ' + (x.j.club || '')).includes(q)) && (!f.niveau || x.c.niveau[0] === f.niveau) && (!f.potentiel || x.c.potentiel[0] === f.potentiel)
      && (!f.observation || x.o === f.observation) && (!f.interet || interetDe(x.j) === f.interet) && (!f.poste || x.j.poste === f.poste))
    .sort((x, y) => rangNote(x.c.niveau) - rangNote(y.c.niveau) || rangNote(x.c.potentiel) - rangNote(y.c.potentiel) || x.j.nom.localeCompare(y.j.nom));
  const tri = (k, choix, tous) => `<select data-c="fj" data-v="${k}" aria-label="${tous}">${options(choix, f[k], tous)}</select>`;
  const lettres = nom => Object.fromEntries(Object.keys(COULEURS).map(x => [x, `${nom} ${x}`]));
  return entete('Base de la cellule', 'Joueurs', `<button class="b" data-a="csv">Exporter (Excel)</button><button class="b rouge" data-a="nouveauJoueur">Nouvelle fiche joueur</button>`)
    + `<div class="filtres"><input type="search" id="qj" placeholder="Nom ou club" value="${e(f.q)}" data-i="qJoueur" aria-label="Chercher un joueur">${tri('niveau', lettres('Niveau'), 'Tous les niveaux')}${tri('potentiel', lettres('Potentiel'), 'Tous les potentiels')}${tri('observation', OBSERVATION, 'Toutes les observations')}${tri('interet', INTERET, 'Tous les intérêts')}${tri('poste', POSTES, 'Tous les postes')}</div>
    <div id="corps">${l.length ? `<p class="aide">${l.length} joueur${l.length > 1 ? 's' : ''}</p><div class="carte tj"><div class="tj-l tj-h" aria-hidden="true"><span>Joueur</span><span>Poste</span><span>Niveau</span><span>Statut</span><span>Né en</span><span>Contrat</span><span>Matchs</span></div>${l.map(x => carteJoueur(x.j, x.c, x.o, x.n)).join('')}</div>` : vide(S.tous('joueur').length ? 'Aucun joueur ne correspond à ces filtres.' : 'Les joueurs que tu observes arrivent ici. Tu peux aussi créer une fiche directement.')}</div>`;
}
/** Un joueur a un vrai id quand il vient du référentiel (as-…) ou d'une feuille officielle (bsd-…). Sinon sa fiche reste à part : c'est une personne qui la rattache. */
const aIdentifier = id => !/^(as|bsd)-/.test(id);
const peutRattacher = id => K.admin() || [S.lire('joueur', id), ...S.tous('obs').filter(o => o.joueur === id), ...S.tous('eval').filter(o => o.joueur === id)].every(x => !x?.par || x.par === moiId());
const carteJoueur = (j, c, o, n) => `<a class="tj-l" href="${lien('joueur', j.id)}"><span class="tj-j">${photo(j)}<span><b>${e(j.nom)}</b><small>${e(j.club || 'Club à préciser')}${aIdentifier(j.id) ? ' · <em class="ident">à identifier</em>' : ''}</small></span></span><span class="tj-p">${e(POSTES[j.poste] || '')}</span><span class="tj-q">${c.niveau || c.potentiel ? `<b>${e(c.niveau || '–')}</b><small>Potentiel ${e(c.potentiel || '–')}</small>` : `<small>${ancienAvis(c) || 'À évaluer'}</small>`}</span><span class="tj-a"><span class="pastille note">${INTERET[interetDe(j) === 'none' ? '' : j.interet] || OBSERVATION[o] || ''}</span></span><span class="tj-x">${e(j.naissance || '')}</span><span class="tj-x">${e(j.contrat || '')}</span><span class="tj-n">${n}<small> match${n > 1 ? 's' : ''}</small></span></a>`;

/** Forces et faiblesses relevées par toute la cellule (matchs et évaluations), par domaine. */
function profil(id) {
  const t = {}; for (const x of [...S.tous('obs'), ...S.tous('eval')]) if (x.joueur === id) for (const [c, v] of Object.entries(x.tags || {})) { const d = t[c] ||= { p: 0, m: 0 }; v > 0 ? d.p++ : v < 0 && d.m++; }
  if (!Object.keys(t).length) return '';
  const g = Object.entries(CRITERES).map(([n, l]) => ({ n, l: l.filter(c => t[c]).map(c => ({ c, ...t[c] })) })), max = Math.max(1, ...g.flatMap(x => [x.l.reduce((s, y) => s + y.p, 0), x.l.reduce((s, y) => s + y.m, 0)]));
  return `<section class="profil"><h2>Profil vu par la cellule</h2><div class="carte">${g.map(x => { const p = x.l.reduce((s, y) => s + y.p, 0), m = x.l.reduce((s, y) => s + y.m, 0), fort = x.l.filter(y => y.p > y.m).sort((a, b) => b.p - a.p).slice(0, 3), faible = x.l.filter(y => y.m > y.p).sort((a, b) => b.m - a.m).slice(0, 3);
    return `<div class="pf"><b>${x.n}</b><span class="pf-b" role="img" aria-label="${m} point${m > 1 ? 's' : ''} faible${m > 1 ? 's' : ''}, ${p} point${p > 1 ? 's' : ''} fort${p > 1 ? 's' : ''}"><em>${m || ''}</em><i class="pf-m"><u style="width:${m / max * 100}%"></u></i><i class="pf-p"><u style="width:${p / max * 100}%"></u></i><em>${p || ''}</em></span><span class="pf-t">${fort.map(y => `<span class="t-p">${e(y.c)}</span>`).join('')}${faible.map(y => `<span class="t-m">${e(y.c)}</span>`).join('')}</span></div>`; }).join('')}<p class="pf-l"><span>Points faibles relevés</span><span>Points forts relevés</span></p></div></section>`;
}
/* ---------- fiche : temps de jeu et statistiques de la saison (BSD) */
const statsF = new Map();
const compDe = j => j.comp || BASE()?.clubs?.[j.club]?.comp || '';
function blocStats(id, j) {
  const c = compDe(j), titre = '<h2>Temps de jeu et statistiques</h2>';
  if (!j.club || !c) return '';
  if (!B.LIGUES[c]) return `<section>${titre}<p class="aide">Pas de statistiques de joueurs publiées pour ce championnat (${e(comp(c)?.nom || BASE()?.comps?.[c]?.nom || c)}).</p></section>`;
  if (!B.pret()) return `<section>${titre}<p class="aide">Les statistiques arrivent dès que la clé BSD de la cellule est en place.</p></section>`;
  const k = `${id}|${j.club}`, r = statsF.get(k);
  if (!r) {
    statsF.set(k, { attente: true });
    const bsd = /^bsd-(\d+)$/.exec(id)?.[1] || j.bsd || E.bsd(id), debut = `${(D.index?.saison || String(new Date().getFullYear() - (new Date().getMonth() < 6))).slice(0, 4)}-07-01`;
    B.statsJoueur(c, j.club, { id: bsd ? +bsd : null, meme: n => memeNom(n, j.nom) }, debut)
      .then(x => { statsF.set(k, x || { rien: true }); if (x?.id && !bsd) S.poser('joueur', id, { bsd: x.id }); }, () => statsF.set(k, { rien: true }))
      .then(() => { if (route().p === 'joueur' && route().id === id) rendreDoux(); if (statsF.get(k).rien) setTimeout(() => statsF.delete(k), 30000); });
  }
  if (!r || r.attente) return `<section>${titre}<div class="carte pc"><p class="aide">Lecture des matchs de ${e(j.club)} cette saison…</p></div></section>`;
  if (r.rien) return `<section>${titre}<p class="aide">${e(B.etat.erreur || 'Statistiques indisponibles pour le moment.')}</p></section>`;
  if (r.introuvable) return `<section>${titre}<p class="aide">Club « ${e(j.club)} » introuvable dans les matchs de la source : vérifie le nom du club dans l'identité.</p></section>`;
  if (!r.matchs) return `<section>${titre}<p class="aide">Aucun match de championnat joué par ${e(j.club)} cette saison.</p></section>`;
  if (!r.joues && !r.B && !r.id) return `<section>${titre}<p class="aide">${e(j.nom)} n'apparaît sur aucune feuille de ${e(j.club)} cette saison (${r.matchs} matchs). Vérifie le nom ou le club.</p></section>`;
  const v1 = x => x.toFixed(1).replace('.', ','), pc = Math.round(r.pct * 100), RL = { T: 'Titulaire', E: 'Entré en jeu', B: 'Sur le banc', A: 'Absent', J: 'A joué' };
  const k2 = (n, t) => `<div class="st-k"><b>${n}</b><span>${t}</span></div>`;
  const fins = r.gardien ? [[v1(r.arrets90), 'arrêts par match'], [v1(r.evites), 'buts évités']] : [[v1(r.tirs90), 'tirs par match'], [v1(r.cles90), 'passes clés par match'], [v1(r.dribbles90), 'dribbles réussis par match'], [v1(r.recup90), 'tacles et interceptions par match']];
  if (r.duels != null) fins.push([`${Math.round(r.duels)} %`, 'duels gagnés']);
  return `<section class="stats-j">${titre}<div class="carte pc">
    <p class="aide">${e(j.club)}, championnat ${e(D.index?.saison || '')} : ${r.matchs} match${r.matchs > 1 ? 's' : ''} joué${r.matchs > 1 ? 's' : ''} par l'équipe.</p>
    <div class="st-tj"><div><b>${r.min}</b> min <span>${pc} % du temps de jeu possible</span></div><i role="img" aria-label="${pc} % du temps de jeu"><u style="width:${Math.min(100, pc)}%"></u></i></div>
    <div class="st-l">${k2(r.T, 'titulaire')}${k2(r.E, 'entré en jeu')}${k2(r.B, 'sur le banc')}${k2(r.A, 'absent de la feuille')}${r.J ? k2(r.J, 'joués, feuille inconnue') : ''}</div>
    <div class="st-l">${k2(r.buts, 'buts')}${k2(r.passes, 'passes déc.')}${k2(v1(r.xg), 'xG')}${k2(r.note ? v1(r.note) : '–', 'note moyenne')}</div>
    ${r.min >= 90 ? `<div class="st-l fin">${fins.map(([a, b]) => k2(a, b)).join('')}</div>` : ''}
    <h3>Derniers matchs</h3><div class="st-m">${r.log.slice(0, 8).map(x => `<p><span>${court(x.date)}</span><span>${x.dom ? '' : 'à '}${e(x.adv)}${x.score ? ` <small>${e(x.score)}</small>` : ''}</span><span class="r-${x.r}">${RL[x.r]}</span><span>${x.min ? x.min + "'" : ''}</span><span>${x.note ? v1(x.note) : ''}${x.buts ? ` · ${x.buts} but${x.buts > 1 ? 's' : ''}` : ''}${x.passes ? ` · ${x.passes} p.d.` : ''}</span></p>`).join('')}</div>
    <p class="aide">Source : feuilles et statistiques de match BSD. Note sur 10 de la source, pondérée par les minutes ; chiffres « par match » ramenés à 90 minutes.</p></div></section>`;
}
function pageJoueur(id) {
  const j = S.lire('joueur', id);
  if (!j) { const v = E.canon(id); if (v !== id && S.lire('joueur', v)) { location.replace(lien('joueur', v)); return ''; } return vide('Joueur introuvable.'); }
  const v = S.lire('eval', [id, moiId()].join('|')) || {}, autres = evalsDe(id).filter(x => x.par !== moiId()), o = obsDe(id), n = tagsCumules(id);
  const listes = S.tous('liste').filter(l => entreesDe(l.id).some(x => S.suivre(x.joueur) === id)), c = courant(id);
  const champ = (k, t, x = '') => `<label>${t}<input value="${e(j[k])}" data-c="jInfo" data-v="${k}" ${x}></label>`;
  const synth = (x, s) => Object.entries(x.tags || {}).filter(y => s * y[1] > 0).map(y => y[0]);
  const mDep = etat.depuis && match(etat.depuis), retourMatch = mDep ? `<p class="retour-match"><a class="b rouge" href="${lien('match', etat.depuis)}">← Retour au match ${e(mDep.dom.nom)} – ${e(mDep.ext.nom)}</a></p>` : '';
  const ident = aIdentifier(id) ? `<p class="bandeau"><b>À identifier.</b> Cette fiche n'a pas d'identifiant de la base : elle n'est reliée à aucun autre joueur.${peutRattacher(id) ? ' <button class="lien" data-a="rattacher">Rattacher à un joueur de la base</button>' : ''}</p>` : '';
  return `${retourMatch}${ident}<header class="fiche"><label class="fiche-ph" title="Changer la photo">${photo(j, 'g')}<input type="file" accept="image/*" data-photo hidden><span class="nimp">${j.photo ? 'Changer la photo' : 'Ajouter une photo'}</span></label><div class="fiche-id"><h1>${e(j.nom)}</h1><p>${[POSTES[j.poste], j.club, j.naissance && `né en ${j.naissance}`, j.pied && `pied ${j.pied.toLowerCase()}`, j.taille && `${j.taille} cm`].filter(Boolean).map(e).join(' · ')}</p></div>
    <div class="fiche-q"><small>Niveau actuel</small><b>${e(c.niveau || '–')}</b><small>Potentiel</small><b>${e(c.potentiel || '–')}</b>${c.niveau || c.potentiel ? '' : pastille(c)}</div></header>
  <div class="barre"><div class="actions"><button class="b rouge" data-a="ajoutListe" data-v="${e(id)}">Ajouter à une liste</button><button class="b" data-a="imprimer">Imprimer la fiche</button>${K.admin() ? '<button class="b" data-a="regrouper">Fusionner un doublon</button>' : ''}${j.photo ? '<button class="lien" data-a="photoOter">Retirer ma photo</button>' : ''}</div></div>
  ${profil(id)}
  ${blocStats(id, j)}
  <div class="deux"><div>
    <section><h2>Mon évaluation</h2><div class="carte pc">${saisieNotes('ev', v)}${saisieEtiquettes('ev', v)}
      <h3>Points forts et points faibles <em>les chiffres viennent des matchs observés</em></h3>${grille(v.tags || {}, 'evTag', n)}
      <div class="trois egal fm"><label class="plus-l">Ses points forts<textarea rows="4" data-c="ev" data-v="forces">${e(v.forces)}</textarea></label><label class="moins-l">Ses points faibles<textarea rows="4" data-c="ev" data-v="faiblesses">${e(v.faiblesses)}</textarea></label><label class="dev-l">À développer<textarea rows="4" data-c="ev" data-v="developper" placeholder="Ce qu'il peut encore progresser">${e(v.developper)}</textarea></label></div>
      <label>Synthèse et projection dans notre effectif<textarea rows="4" data-c="ev" data-v="synthese">${e(v.synthese)}</textarea></label></div></section>
    ${autres.length ? `<section><h2>Évaluations des autres recruteurs</h2>${autres.map(x => `<div class="carte pc"><p><b>${e(x.parNom)}</b> · ${court(x.maj)} ${pastille(x)} ${etiquettes(x)}</p>${synth(x, 1).length || x.forces ? `<p class="plus">${e([synth(x, 1).join(', '), x.forces].filter(Boolean).join('. '))}</p>` : ''}${synth(x, -1).length || x.faiblesses ? `<p class="moins">${e([synth(x, -1).join(', '), x.faiblesses].filter(Boolean).join('. '))}</p>` : ''}${x.developper ? `<p class="dev"><b>À développer :</b> ${e(x.developper)}</p>` : ''}${x.synthese ? `<p class="texte">${e(x.synthese)}</p>` : ''}</div>`).join('')}</section>` : ''}
    <section><h2>Matchs observés</h2>${o.length ? `<div class="carte">${o.map(x => ligneObs(x)).join('')}</div>` : vide('Pas encore observé en match.')}</section>
  </div><aside><section><h2>Statuts</h2><div class="carte champs une"><label>Observation<select data-c="jInfo" data-v="observation">${options(OBSERVATION, observationDe(j))}</select></label><label>Intérêt<select data-c="jInfo" data-v="interet">${options(INTERET, interetDe(j))}</select></label></div></section><section><h2>Identité</h2><div class="carte champs une">${champ('nom', 'Nom')}<label>Poste<select data-c="jInfo" data-v="poste">${options(POSTES, j.poste, 'À préciser')}</select></label>${champ('club', 'Club')}${champ('naissance', 'Année de naissance', 'inputmode="numeric" maxlength="4"')}<label>Pied fort<select data-c="jInfo" data-v="pied">${options(['Droit', 'Gauche', 'Deux pieds'], j.pied, 'À préciser')}</select></label>${champ('taille', 'Taille (cm)', 'inputmode="numeric"')}${champ('nationalite', 'Nationalité')}${champ('contrat', 'Fin de contrat')}</div></section>
    <section><h2>Dans les listes</h2>${listes.length ? `<div class="carte">${listes.map(l => `<a class="ll" href="${lien('liste', l.id)}">${e(l.nom)}</a>`).join('')}</div>` : '<p class="aide">Dans aucune liste.</p>'}</section>
    ${K.admin() ? '<p><button class="lien" data-a="supprimerJoueur">Supprimer cette fiche</button></p>' : ''}</aside></div>`;
}

/* ------------------------------------------------------------ LISTES */
const entreesDe = l => S.tous('entree').filter(x => x.liste === l).sort((a, b) => (a.ordre ?? 1e9) - (b.ordre ?? 1e9) || a.id.localeCompare(b.id));
const echeanceTexte = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? court(d) : d || '';
function pageListes() {
  const l = S.tous('liste').sort(recent);
  return entete('Recrutement', 'Listes', '<button class="b rouge" data-a="nouvelleListe">Créer une liste</button>')
    + (l.length ? `<div class="cartes">${l.map(x => { const n = entreesDe(x.id).length; return `<a class="cl" href="${lien('liste', x.id)}"><b>${e(x.nom)}</b><small>${e([x.besoin, echeanceTexte(x.echeance)].filter(Boolean).join(' · ')) || '&nbsp;'}</small><footer><strong>${n}</strong> joueur${n > 1 ? 's' : ''}<em>${S.peutEcrire(x) ? e(x.parNom || '') : 'Lecture seule'}</em></footer></a>`; }).join('')}</div>` : vide('Crée une liste par besoin : « Latéral gauche, mercato d\'hiver », « Jeunes à fort potentiel »…', '<button class="b rouge" data-a="nouvelleListe">Créer une liste</button>'));
}
function pageListe(id) {
  const l = S.lire('liste', id); if (!l) return vide('Liste introuvable.');
  const ecrit = S.peutEcrire(l), non = ecrit ? '' : 'disabled', x = entreesDe(id);
  return entete(ecrit ? 'Liste de recrutement' : 'Liste de recrutement, en lecture seule', e(l.nom), `<button class="b" data-a="imprimer">Imprimer</button>${S.peutPartager(l) ? '<button class="b" data-a="partagerListe">Partager</button>' : ''}${ecrit ? '<button class="b rouge" data-a="listeAjout">Ajouter un joueur</button>' : ''}`)
  + `<div class="carte champs nimp"><label class="large">Nom de la liste<input value="${e(l.nom)}" data-c="lInfo" data-v="nom" ${non}></label><label>Poste recherché<input value="${e(l.besoin)}" data-c="lInfo" data-v="besoin" ${non}></label><label>Échéance<input type="date" value="${e(l.echeance)}" data-c="lInfo" data-v="echeance" ${non}></label></div>
  ${x.length ? `<ol class="rang">${x.map((i, k) => { const jid = S.suivre(i.joueur), j = S.lire('joueur', jid) || { nom: 'Joueur' }; return `<li class="carte"><span class="pos">${k + 1}</span><div class="rg">${photo({ ...j, id: jid })}<a href="${lien('joueur', jid)}"><b>${e(j.nom)}</b><small>${[POSTES[j.poste], j.club].filter(Boolean).map(e).join(' · ')}</small></a></div><div class="rq"><span>${OBSERVATION[observationDe({ ...j, id: jid })] || ''}</span></div>${pastille(courant(jid), '<span class="gris">Sans note</span>')}
    <select data-c="lItem" data-v="interet|${e(i.id)}" aria-label="Intérêt dans cette liste" ${non}>${options(INTERET, i.interet, `Comme le joueur : ${INTERET[interetDe(j)] || '–'}`)}</select><input value="${e(i.note)}" data-c="lItem" data-v="note|${e(i.id)}" placeholder="Remarque" aria-label="Remarque" ${non}>${ecrit ? `<span class="nimp actions"><button class="lien" data-a="lMonter" data-v="${k}" ${k ? '' : 'disabled'}>Monter</button><button class="lien" data-a="lRetirer" data-v="${e(i.id)}">Retirer</button></span>` : ''}</li>`; }).join('')}</ol>` : vide(ecrit ? 'Liste vide : ajoute un joueur ici, depuis sa fiche ou depuis un match.' : 'Liste vide.')}
  ${ecrit && (K.admin() || l.par === moiId()) ? '<p class="nimp"><button class="lien" data-a="supprimerListe">Supprimer la liste</button></p>' : ''}`;
}

/* ------------------------------------------------------------ RÉGLAGES */
function pageReglages() {
  const ex = S.tous('match').some(m => m.exemple), c = K.actif(), m = K.membre();
  return entete(c ? 'Compte, partage et appareil' : 'Appareil et partage', 'Réglages') + `<div class="deux egal"><div>
  ${c ? `<section><h2>Mon compte</h2><div class="carte pc"><p class="cpt"><b>${e(m.nom)}</b><span>${e(m.email || '')}</span><span class="pastille note">${roleTexte()}</span></p><div class="actions"><button class="b" data-a="monPasse">Changer mon mot de passe</button><button class="b" data-a="deconnexion">Me déconnecter</button></div><p class="aide">Se déconnecter efface les notes de cet appareil. Elles restent sur le serveur de la cellule.</p></div></section>
  <section><h2>Partage avec la cellule</h2><div class="carte pc"><p>Avis, fiches, listes et corrections sont partagés automatiquement entre les comptes de la cellule. Hors ligne, tout est gardé ici puis envoyé au retour du réseau.</p><p class="aide" id="partage2">${e(partageTexte())}${K.etat.dernier ? `. Dernier échange ${ilya(K.etat.dernier)}.` : ''}</p><div class="actions"><button class="b rouge" data-a="synchro">Échanger maintenant</button><button class="b" data-a="exporter">Garder une copie (fichier)</button><button class="b" data-a="importer">Reprendre une copie</button><input type="file" id="fichier" accept=".json,application/json" hidden></div></div></section>
  ${K.admin() ? `<section><h2>Comptes de la cellule</h2><div class="carte" id="equipe">${vueEquipe()}</div></section>` : ''}`
  : `<section><h2>Accès</h2><div class="carte pc"><p class="bandeau">Accès non protégé : toute personne qui a l'adresse de l'appli peut l'ouvrir. Les notes, elles, restent sur l'appareil de chacun.</p><p>Pour réserver Kavout à la cellule avec un compte par personne, suis la partie « Comptes » du fichier README.</p></div></section>
  <section><h2>Mon nom de recruteur</h2><div class="carte champs"><label class="large">Nom affiché sur mes avis<input value="${e(S.moi().nom)}" data-c="profil"></label></div></section>
  <section><h2>Partager avec la cellule</h2><div class="carte pc"><p>Ton carnet (avis, fiches, listes, corrections) reste sur cet appareil. Envoie-le aux autres recruteurs, importe le leur : tout se fusionne, la version la plus récente de chaque élément est gardée.</p><div class="actions"><button class="b rouge" data-a="exporter">Exporter mon carnet</button><button class="b" data-a="importer">Importer un carnet</button><input type="file" id="fichier" accept=".json,application/json" hidden></div><p class="aide">Ces fichiers contiennent des avis confidentiels sur des personnes : garde-les entre membres de la cellule.</p></div></section>`}
  <section><h2>Match d'exemple</h2><div class="carte pc"><p>Un match fictif, avec des joueurs inventés, pour essayer sans toucher aux vraies données.</p><div class="actions"><button class="b" data-a="exemple">${ex ? "Retirer l'exemple" : "Ajouter l'exemple"}</button></div></div></section></div>
  <div><section><h2>Feuilles de match automatiques</h2><div class="carte pc">${c ? `<p>Numéros, dispositif, remplaçants, faits de match et meilleurs joueurs viennent de Bzzoiro Sports Data, avec la clé unique de la cellule. Elle est dans le coffre du serveur : aucun appareil ne la reçoit.</p><p class="aide" id="etatCle">${e(etat.cleTxt || '')}</p><div class="actions"><button class="b" data-a="testRelais">Vérifier la réception</button></div>`
    : `<p>Numéros, dispositif, remplaçants, faits de match et meilleurs joueurs, demandés directement par cet appareil à Bzzoiro Sports Data.</p><label class="cle">Ma clé BSD<input id="cleBsd" type="password" autocomplete="off" spellcheck="false" value="${e(B.cle())}" placeholder="Colle ta clé ici"></label><div class="actions"><button class="b rouge" data-a="cleBsd">Enregistrer et vérifier</button></div><p class="aide" id="etatCle">${e(etat.cleTxt || (B.cle() ? 'Clé enregistrée sur cet appareil uniquement.' : 'Clé gratuite : compte sur sports.bzzoiro.com, puis Dashboard. Elle reste sur cet appareil et ne part jamais dans un export.'))}</p>`}</div></section>
  <section><h2>Championnats</h2><div class="carte">${D.comps.map(c => `<p class="rc"><b>${e(c.nom)}</b><span>${e(c.pays)}</span><em>${c.matchs} matchs, ${c.feuilles} feuille${c.feuilles > 1 ? 's' : ''}</em></p>`).join('') || vide('Aucun calendrier chargé.')}</div>
  <p class="aide">${D.index ? `Dernier passage du robot ${ilya(D.index.maj)}. Sources : ${D.index.sources.map(e).join(', ')}.` : ''} ${D.index?.alerte ? `<b>${e(D.index.alerte)}</b>` : ''}</p><div class="actions"><button class="b rouge" data-a="actualiser">Actualiser maintenant</button><button class="b" data-a="toutGarder">Tout garder pour le hors ligne</button><button class="b" data-a="eco" aria-pressed="${!!localStorage.getItem('kavout.eco')}">${localStorage.getItem('kavout.eco') ? 'Remettre les photos en ligne' : 'Couper les photos en ligne'}</button></div><p class="aide" id="avance">Les calendriers, mes déplacements, les matchs observés et ceux d'hier à demain sont gardés automatiquement. « Tout garder » ajoute toutes les feuilles de la saison : à faire en Wi-Fi.</p></section></div></div>`;
}
const vueEquipe = () => `${K.equipe.slice().sort((a, b) => a.nom.localeCompare(b.nom)).map(x => `<div class="mb ${x.actif ? '' : 'coupe'}"><span class="qui"><i aria-hidden="true">${e(initiales(x.nom))}</i><span><b>${e(x.nom)}</b><small>${e(x.email || '')}</small></span></span><span class="pastille note">${!x.actif ? 'Accès coupé' : x.role === 'admin' ? 'Administrateur' : x.role === 'lecteur' ? 'Lecteur' : x.role === 'synchro' ? 'Synchronisation' : 'Recruteur'}</span><span class="actions">${x.uid === K.membre()?.uid ? '<small class="gris">C\'est toi</small>' : `${['lecteur', 'synchro'].includes(x.role) ? '' : `<button class="lien" data-a="cptRole" data-v="${e(x.uid)}">${x.role === 'admin' ? 'Passer recruteur' : 'Passer administrateur'}</button>`}<button class="lien" data-a="cptPasse" data-v="${e(x.uid)}">Nouveau mot de passe</button><button class="lien" data-a="cptActif" data-v="${e(x.uid)}">${x.actif ? "Couper l'accès" : "Rendre l'accès"}</button>`}</span></div>`).join('')}<div class="actions mb-b"><button class="b rouge" data-a="cptNouveau">Créer un compte</button></div>`;
async function majEquipe() { await K.chargerEquipe(); const n = $('#equipe'); if (n) n.innerHTML = vueEquipe(); }
/** Le mot de passe de départ n'est montré qu'une fois, à l'administrateur. */
const montrerPasse = (nom, email, p) => { ouvrirPanneau(`<header class="pj"><div><h2>À transmettre à ${e(nom)}</h2></div><button class="b clair" data-a="fermer">Fermer</button></header><div class="pc"><p>Donne ces deux informations de vive voix ou par message privé. Le mot de passe sera changé à la première connexion et ne sera plus affiché.</p><dl class="acces"><dt>Adresse</dt><dd>${e(email || '')}</dd><dt>Mot de passe de départ</dt><dd>${e(p)}</dd></dl></div>`); };
const dessin = () => `<aside class="po-g"><img src="assets/eag.png" alt="En Avant Guingamp"><p><b>Kavout</b><span>Cellule recrutement</span></p></aside>`;
const porte = (titre, texte, champs) => `<div class="porte">${dessin()}<main class="po-d"><form data-f="${champs.f}" novalidate><h1>${titre}</h1><p>${texte}</p>${champs.html}<p class="erreur" role="alert" hidden></p><button class="b rouge">${champs.b}</button>${champs.plus || ''}</form></main></div>`;
/** Champ adresse invisible : le gestionnaire de mots de passe sait ainsi à quel compte rattacher le nouveau mot de passe. */
const champNom = email => email ? `<input class="nom-cache" type="text" name="email" value="${e(email)}" autocomplete="username" readonly tabindex="-1" aria-hidden="true">` : '';
const pageConnexion = () => porte('Connexion', K.etat.bloque ? e(K.etat.bloque) : etat.oubli === 'fait' ? 'Mot de passe changé. Connecte-toi avec le nouveau.' : 'Accès réservé à la cellule recrutement.', { f: 'connexion', b: 'Se connecter', html: '<label>Adresse e-mail<input name="email" type="email" required autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false"></label><label>Mot de passe<input name="passe" type="password" required autocomplete="current-password"></label>', plus: '<button type="button" class="lien" data-a="oubli">Mot de passe oublié ?</button>' });
const pageOubli = () => porte('Mot de passe oublié', etat.info ? e(etat.info) : 'Écris ton adresse e-mail : si elle a un compte, tu reçois un lien pour choisir un nouveau mot de passe.', { f: 'oubli', b: 'Envoyer le lien', html: '<label>Adresse e-mail<input name="email" type="email" required autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false"></label>', plus: '<button type="button" class="lien" data-a="retourConnexion">Retour à la connexion</button>' });
const pageOubliOk = () => porte('Regarde tes e-mails', 'Si cette adresse a un compte, un lien arrive dans quelques minutes. Pense aux courriers indésirables. Le lien ne sert qu\'une fois.', { f: 'retour', b: 'Retour à la connexion', html: '' });
const pageRecup = () => porte('Nouveau mot de passe', 'Choisis ton nouveau mot de passe, 10 caractères au moins.', { f: 'recup', b: 'Enregistrer', html: champNom(K.recuperation()?.email) + '<label>Nouveau mot de passe<input name="p1" type="password" required minlength="10" autocomplete="new-password"></label><label>Le même, une deuxième fois<input name="p2" type="password" required autocomplete="new-password"></label>' });
const pagePasse = () => porte('Ton mot de passe', 'Première connexion : choisis ton propre mot de passe, 10 caractères au moins.', { f: 'passe', b: 'Enregistrer', html: champNom(K.membre()?.email) + '<label>Nouveau mot de passe<input name="p1" type="password" required minlength="10" autocomplete="new-password"></label><label>Le même, une deuxième fois<input name="p2" type="password" required autocomplete="new-password"></label>', plus: '<button type="button" class="lien" data-a="deconnexion">Me déconnecter</button>' });
const pageReseau = () => porte('Reconnexion nécessaire', 'Cet appareil n\'a pas contacté la cellule depuis 30 jours. Connecte-toi à internet : tes notes sont gardées.', { f: 'reseau', b: 'Réessayer', html: '' });
function pageBienvenue() {
  return porte('Bienvenue', "L'outil de la cellule recrutement d'En Avant Guingamp.", { f: 'profil', b: 'Commencer', html: '<label>Ton prénom et ton nom<input name="nom" required minlength="2" maxlength="60" autocomplete="name"></label>' });
}

/* ------------------------------------------------------------ rendu */
let derniere = '';
function rendre() {
  const seuil = K.actif() && K.recuperation() ? pageRecup : K.actif() ? (!K.connecte() ? (etat.oubli === 'form' ? pageOubli : etat.oubli === 'envoye' ? pageOubliOk : pageConnexion) : K.membre().doit_changer ? pagePasse : K.perime() ? pageReseau : null) : !S.moi() ? pageBienvenue : null;
  if (seuil) { if (!panneau.hidden) { panneau.hidden = true; panneau.innerHTML = ''; etat.pan = null; document.body.classList.remove('fige'); } if (app.dataset.porte !== seuil.name + K.etat.bloque) { app.dataset.porte = seuil.name + K.etat.bloque; app.className = 'plein'; app.innerHTML = seuil(); } return; }
  delete app.dataset.porte;
  app.className = '';
  const r = route(), y = $('#page')?.scrollTop || 0, yw = scrollY, actif = document.activeElement?.id, sel = document.activeElement?.selectionStart;
  if (r.p !== 'joueur') etat.depuis = null;
  const P = { accueil: pageAccueil, matchs: pageMatchs, match: pageMatch, joueurs: pageJoueurs, joueur: pageJoueur, listes: pageListes, liste: pageListe, reglages: pageReglages };
  const actifNav = { match: 'matchs', joueur: 'joueurs', liste: 'listes' }[r.p] || r.p;
  if (r.p === 'reglages' && K.actif() && K.admin() && derniere !== location.hash) majEquipe();
  app.innerHTML = coquille((P[r.p] || pageAccueil)(r.id), actifNav); majEtat();
  const meme = derniere === location.hash; derniere = location.hash;
  scrollTo(0, meme ? yw : 0);
  if (actif && ['q', 'qj'].includes(actif) && $('#' + actif)) { const n = $('#' + actif); n.focus(); try { n.setSelectionRange(sel, sel); } catch (_) { /* ignoré */ } }
}
async function naviguer() {
  const r = route(); if (!panneau.hidden) { garder(); panneau.hidden = true; panneau.innerHTML = ''; etat.pan = null; document.body.classList.remove('fige'); }
  if (r.p === 'match' && derniere !== location.hash) { etat.mode = 'observer'; etat.cote = 'dom'; }
  rendre();
  if (r.p === 'match') { const a = JSON.stringify(feuille(r.id).officielle); const suite = f => JSON.stringify(f) !== JSON.stringify(a && JSON.parse(a)) && route().id === r.id; const g = await officielle(r.id); if (suite(g)) rendreDoux(); const b = JSON.stringify(g), f = await officielle(r.id, true); if (JSON.stringify(f) !== b && route().id === r.id) rendreDoux(); }
}
/** Ne redessine jamais pendant une saisie : la mise à jour attend que le recruteur ait fini. */
function rendreDoux() {
  if (K.actif() && !K.connecte()) { rendre(); return; }
  const a = document.activeElement;
  if (!panneau.hidden || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { etat.attente = true; return; }
  etat.attente = false; rendre();
}
document.addEventListener('focusout', () => setTimeout(() => etat.attente && rendreDoux(), 400));

async function actualiser() {
  if (document.hidden) return;
  const n = await chargerTout(), r = route();
  let f = false;
  if (r.p === 'match' && D.matchs.has(r.id)) { const a = JSON.stringify(feuille(r.id).officielle), b = JSON.stringify(await officielle(r.id, true)); f = a !== b; }
  let s = false; if (['matchs', 'accueil'].includes(r.p) && B.pret()) s = await suivreScores();
  if (n || f || s) rendreDoux(); else majEtat();
  if (n) mettreDeCote();
}
/** Scores en direct : les matchs du jour, puis la journée affichée. */
async function suivreScores() {
  const t = Date.now(), par = {}; for (const m of D.matchs.values()) if (B.couvert(m) && m.date && Math.abs(new Date(m.date) - t) < 432e5) (par[m.comp] ||= []).push(m);
  if (route().p === 'matchs' && etat.q.trim().length < 2) { const l = [...D.matchs.values()].filter(m => m.comp === etat.comp && m.j === etat.jour && B.couvert(m)); if (l.length && Math.abs(new Date(l[0].date) - t) < 864e6) par[etat.comp] = l; }
  let n = false; for (const l of Object.values(par)) if (await scoresDirects(l)) n = true; return n;
}
function utiles() {
  const l = new Set(S.tous('obs').map(o => o.match)); S.tous('suivi').forEach(s => s.prevu && l.add(s.id.split('|')[0]));
  const t = Date.now(); for (const m of D.matchs.values()) if (m.date && Math.abs(new Date(m.date) - t) < 1296e5) l.add(m.id);
  return [...l];
}
const mettreDeCote = () => !navigator.connection?.saveData && preparer(utiles()).catch(() => {});
setInterval(actualiser, 60000);
setInterval(() => { const r = route(), n = $('#minute'); if (r.p === 'match' && n) { const m = minute(r.id); if (m) n.textContent = m.txt; } }, 5000);
addEventListener('online', () => { majEtat(); actualiser(); }); addEventListener('offline', majEtat);
document.addEventListener('visibilitychange', actualiser);
addEventListener('hashchange', naviguer);

/* ------------------------------------------------------------ selon l'appareil */
let invite = null;
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); invite = ev; if (route().p === 'accueil') rendreDoux(); });
const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const apple = () => !/Android/.test(navigator.userAgent) && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** iPhone et iPad effacent les données d'un site non ouvert pendant 7 jours : l'appli doit être sur l'écran d'accueil. */
function astuce() {
  if (installee()) return '';
  if (apple()) return `<p class="astuce"><span><b>Avant de commencer :</b> dans Safari, touche Partager puis « Sur l'écran d'accueil » et ouvre Kavout depuis là. Sinon Safari peut effacer tes notes après 7 jours sans visite.</span></p>`;
  if (invite) return `<p class="astuce"><span>Installe Kavout sur cet appareil pour l'ouvrir comme une application, même sans réseau.</span><button class="b" data-a="installer">Installer</button></p>`;
  return '';
}
/** Téléphone et tablette : feuille de partage (AirDrop, WhatsApp, mail). Ordinateur : téléchargement. */
async function partager(nom, contenu, type) {
  try {
    const f = new File([contenu], nom, { type });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: nom }); return; }
  } catch (err) { if (err.name === 'AbortError') return; }
  telecharger(nom, contenu, type);
}

/* ------------------------------------------------------------ actions */
const mid = () => route().id;
const demander = (titre, champs, ok, valider = 'Enregistrer') => { ouvrirPanneau(`<header class="pj"><div><h2>${titre}</h2></div><button class="b clair" data-a="fermer">Fermer</button></header><form class="pc champs une" data-f="demande">${champs}<button class="b rouge">${valider}</button></form>`); demander.ok = ok; $('.feuillet input,.feuillet textarea')?.focus(); };
const A = {
  fermer, imprimer: () => print(),
  oubli: () => { etat.oubli = 'form'; etat.info = ''; rendre(); }, retourConnexion: () => { etat.oubli = null; etat.info = ''; rendre(); },
  comp: v => { etat.comp = v; etat.jour = null; etat.q = ''; rendre(); suivreScores().then(x => x && rendreDoux()); }, jour: v => { etat.jour = +v; rendre(); suivreScores().then(x => x && rendreDoux()); },
  mode: v => { etat.mode = v; rendre(); }, cote: v => { etat.cote = v; rendre(); },
  filtreNiveau: v => { etat.j = { ...sansFiltre(), niveau: v }; location.hash = '#/joueurs'; },
  chrono: v => { const c = { '1': { etat: '1', debut: Date.now() }, pause: { etat: 'pause' }, '2': { etat: '2', debut: Date.now() }, fin: { etat: 'fin' } }[v] || null; S.poser('suivi', suiviId(mid()), { chrono: c }); rendre(); },
  favori: v => { S.poser('suivi', suiviId(v), { prevu: !suivi(v).prevu }); rendre(); },
  voirFavoris: () => { etat.comp = 'favoris'; etat.q = ''; if (location.hash === '#/matchs') rendre(); else location.hash = '#/matchs'; },
  prevu: () => { S.poser('suivi', suiviId(mid()), { prevu: !suivi(mid()).prevu }); rendre(); },
  officiel: async v => { const id = mid();
    if (!confirm('Remplacer la correction par la version officielle ?')) return;
    poserPartie(id, v, null); rendre(); },
  ouvrirJoueur: v => panneauJoueur(mid(), v),
  obsNote: v => { const p = etat.pan; majObs(noter(monObs(p.mid, p.jid), v)); panneauJoueur(p.mid, p.jid); },
  obsEtiq: v => { const p = etat.pan; majObs({ etiquettes: basculer(monObs(p.mid, p.jid)?.etiquettes, v) }); panneauJoueur(p.mid, p.jid); },
  tag: v => { const o = monObs(etat.pan.mid, etat.pan.jid); majObs({ tags: tourner(o?.tags || {}, v) }); panneauJoueur(etat.pan.mid, etat.pan.jid); },
  noteMin: () => { const n = $('#noteMin'), t = n.value.trim(); if (!t) return; const p = etat.pan, o = monObs(p.mid, p.jid), m = minute(p.mid); majObs({ notes: [...(o?.notes || []), { min: m?.t ? m.txt : '', t }] }); n.value = ''; panneauJoueur(p.mid, p.jid); $('#noteMin').focus(); },
  noteOter: v => { const p = etat.pan, o = monObs(p.mid, p.jid); majObs({ notes: o.notes.filter((_, i) => i !== +v) }); panneauJoueur(p.mid, p.jid); },
  obsSupprimer: () => { if (!confirm('Effacer ton observation sur ce joueur pour ce match ?')) return; S.retirer('obs', obsId(etat.pan.mid, etat.pan.jid)); fermer(); },
  versFiche: v => { if (etat.pan) { retenir(etat.pan.mid, v); etat.depuis = etat.pan.mid; } location.hash = lien('joueur', v); },
  coller: c => { const id = mid(), m = match(id); demander('Lire une feuille', `<p class="aide">${aideLecture()} Une photo par équipe donne le meilleur résultat. Tu peux aussi taper : une ligne par joueur, « 10 Nom Prénom », puis « Remplaçants ».</p><textarea name="t" rows="8" data-lec placeholder="Colle ici le texte de la feuille" aria-label="Texte de la feuille"></textarea><div id="apercu"></div>`, validerLecture, 'Valider la feuille'); etat.lec = { id, cote: c, inverse: false, r: null }; },
  lecCote: () => { etat.lec.cote = etat.lec.cote === 'dom' ? 'ext' : 'dom'; apercu(); }, lecInverser: () => { etat.lec.inverse = !etat.lec.inverse; apercu(); },
  formeFiche: v => { const [c, ...r] = v.split('|'), m = match(mid()), j = formes.get(m.id)?.[c]?.joueurs.find(x => x.id === r.join('|')); if (!j) return; const id = E.canon(j.id); noterJoueur(id, { nom: j.nom, poste: j.poste, club: m[c].nom, logo: m[c].logo, comp: m.comp }); location.hash = lien('joueur', id); },
  cleBsd: async () => { B.definirCle($('#cleBsd').value); formes.clear(); if (!B.cle()) { rendre(); toast('Clé retirée de cet appareil'); return; } const z = $('#etatCle'); z.textContent = 'Vérification…'; try { const l = await B.tester(), n = l.filter(x => x[1]).length; etat.cleTxt = `Clé acceptée : ${n} championnats sur ${l.length} disponibles.`; } catch (err) { etat.cleTxt = B.etat.erreur || 'Pas de réponse : la clé sera essayée au prochain passage.'; } rendre(); actualiser(); },
  effectif: v => { const id = mid(), [c, ...r] = v.split('|'), j = effectif(match(id)[c].nom).find(x => x.id === r.join('|')); if (!j) return; ajouterA(id, c, [{ ...j, tit: feuille(id)[c].joueurs.filter(x => x.tit).length < 11 }]); rendre(); },
  edAjouter: c => { const id = mid(); demander('Ajouter un joueur', `<label>Numéro<input name="num" inputmode="numeric"></label><label>Nom<input name="nom" required list="connus2"></label>${datalist().replace('"connus"', '"connus2"')}<label>Poste<select name="poste">${options(POSTES, '', 'À préciser')}</select></label><label>Statut<select name="tit"><option value="1">Titulaire</option><option value="">Remplaçant</option></select></label>`, d => ajouterA(id, c, [{ ...d, num: parseInt(d.num) || null }])); },
  edRetirer: v => { const [c, i] = v.split('|'), q = copie(mid(), c); q.joueurs.splice(+i, 1); poserPartie(mid(), c, q); rendre(); },
  edVAjouter: () => { const x = copie(mid(), 'evts'); x.push({ type: 'but', min: minute(mid())?.t ?? null, cote: 'dom', joueur: '', autre: '' }); poserPartie(mid(), 'evts', x); rendre(); },
  edVRetirer: v => { const x = copie(mid(), 'evts'); x.splice(+v, 1); poserPartie(mid(), 'evts', x); rendre(); },
  nouveauMatch: () => demander('Ajouter un match', '<label>Équipe à domicile<input name="dom" required></label><label>Équipe à l\'extérieur<input name="ext" required></label><label>Date et heure<input type="datetime-local" name="date"></label><label>Compétition<input name="titre" placeholder="Coupe de France, U19, amical"></label><label>Stade<input name="stade"></label>', d => { const id = S.nouvelId('perso'); S.poser('match', id, { dom: { nom: d.dom }, ext: { nom: d.ext }, date: d.date ? new Date(d.date).toISOString() : null, stade: [d.titre, d.stade].filter(Boolean).join(', '), st: 'avenir', sd: null, se: null }); location.hash = lien('match', id); }),
  supprimerMatch: () => { if (confirm('Supprimer ce match ? Les observations restent dans les fiches joueurs.')) { S.retirer('match', mid()); location.hash = '#/matchs'; } },
  nouveauJoueur: () => chercherJoueur(),
  baseComp: v => { Object.assign(etat.base, { comp: v, club: '' }); montrerBase(); $('.feuillet').scrollTop = 0; },
  ficheBase: v => { fermer(); location.hash = lien('joueur', v); },
  baseClub: v => { etat.base.club = v; montrerBase(); $('.feuillet').scrollTop = 0; },
  prendreBase: v => { const j = etat.base?.l[+v]; if (!j) return; const f = ficheDe(j); const id = f?.id || creerJoueur({ id: j.id, nom: j.nom, club: j.club, poste: j.poste, logo: j.logo, comp: j.comp, wph: j.wph }); fermer(); if (f) toast('Cette fiche existe déjà : la voici'); location.hash = lien('joueur', id); },
  aLaMain: () => demander('Nouvelle fiche joueur', `<p class="aide">Pour un joueur absent de la base (autre championnat, jeune, essai). Sa fiche sera « à identifier » : tu pourras la rattacher à la base plus tard.</p><label>Nom<input name="nom" required value="${e(etat.base?.q || '')}"></label><label>Club<input name="club" value="${e(etat.base?.club || '')}"></label><label>Poste<select name="poste">${options(POSTES, '', 'À préciser')}</select></label>`, d => { const id = creerJoueur(d); location.hash = lien('joueur', id); }, 'Créer la fiche'),
  evNote: v => { const id = mid(); majEval(id, noter(S.lire('eval', [id, moiId()].join('|')), v)); rendre(); },
  evEtiq: v => { const id = mid(); majEval(id, { etiquettes: basculer(S.lire('eval', [id, moiId()].join('|'))?.etiquettes, v) }); rendre(); },
  evTag: v => { const id = mid(), x = S.lire('eval', [id, moiId()].join('|')); majEval(id, { tags: tourner(x?.tags || {}, v) }); rendre(); },
  photoOter: () => { S.poser('joueur', mid(), { photo: '' }); rendre(); },
  rattacher: () => { const id = mid(); etat.rat = id; ouvrirPanneau(`<header class="pj"><div><h2>Rattacher à la base</h2><p>${e(S.lire('joueur', id)?.nom || '')}</p></div><button class="b clair" data-a="fermer">Fermer</button></header>
    <div class="pc cherche"><p class="aide">Cherche le joueur dans la base et choisis-le toi-même : aucun rapprochement ne se fait par le nom.</p><input type="search" data-rat placeholder="Nom du joueur ou du club" aria-label="Nom du joueur ou du club" autocomplete="off" spellcheck="false"></div><div id="resRat" aria-live="polite"></div>`, true); baseJoueurs().then(() => montrerRat()); },
  ratChoisir: v => { const ancien = etat.rat, a = S.lire('joueur', ancien), j = chercherBase(etat.ratQ || '', '', '', 200).find(x => x.id === v); if (!a || !j) return;
    if (!confirm(`Rattacher « ${a.nom}${a.club ? ' (' + a.club + ')' : ''} » à « ${j.nom} (${j.club}) » ?\n\nSes observations, évaluations et listes passeront sur la fiche de la base. Elles partiront ensuite vers app_scout et c'est difficile à défaire.`)) return;
    S.regrouper(ancien, j.id, { nom: j.nom, club: j.club, poste: j.poste || a.poste }); fermer(); location.hash = lien('joueur', j.id); toast('Fiche rattachée'); },
  regrouper: () => { const id = mid(), l = S.tous('joueur').filter(j => j.id !== id).sort((a, b) => a.nom.localeCompare(b.nom)); demander('Fusionner un doublon', `<p class="aide">Les observations et évaluations de l'autre fiche rejoignent celle-ci.</p><label>Autre fiche du même joueur<select name="autre" required>${options(Object.fromEntries(l.map(j => [j.id, `${j.nom}${j.club ? ' (' + j.club + ')' : ''}`])), '', 'Choisir')}</select></label>`, d => { S.regrouper(d.autre, id); toast('Fiches fusionnées'); }, 'Fusionner'); },
  supprimerJoueur: () => { const id = mid(); if (!confirm('Supprimer la fiche, les évaluations et les observations de ce joueur ?')) return; S.tous('obs').filter(o => o.joueur === id).forEach(o => S.retirer('obs', o.id)); S.tous('eval').filter(o => o.joueur === id).forEach(o => S.retirer('eval', o.id)); retirerEntrees(j => j === id); S.retirer('joueur', id); location.hash = '#/joueurs'; },
  nouvelleListe: () => demander('Créer une liste', '<label>Nom de la liste<input name="nom" required placeholder="Latéral gauche, mercato d\'hiver"></label><label>Poste recherché<input name="besoin"></label><label>Échéance<input type="date" name="echeance"></label>', d => { location.hash = lien('liste', creerListe(d)); }, 'Créer'),
  listeAjout: () => { const id = mid(); demander('Ajouter un joueur', `<label>Nom<input name="nom" required list="connus3"></label>${datalist().replace('"connus"', '"connus3"')}<label>Club<input name="club"></label><label>Poste<select name="poste">${options(POSTES, '', 'À préciser')}</select></label>`, d => ajouterListe(id, creerJoueur(d)), 'Ajouter'); },
  ajoutListe: jid => { if (etat.pan) retenir(etat.pan.mid, jid); const l = S.tous('liste').filter(S.peutEcrire).sort(recent); demander('Ajouter à une liste', `${l.length ? `<label>Liste<select name="liste">${options(Object.fromEntries(l.map(x => [x.id, x.nom])), l[0].id, 'Nouvelle liste')}</select></label>` : ''}<label>${l.length ? 'Ou nouvelle liste' : 'Nom de la liste'}<input name="nom" ${l.length ? '' : 'required'}></label>`, d => { let id = d.liste; if (d.nom.trim()) id = creerListe({ nom: d.nom.trim() }); if (!id) { toast('Choisis une liste ou donne un nom.'); return false; } ajouterListe(id, jid); }, 'Ajouter'); },
  lMonter: v => { const x = entreesDe(mid()), k = +v; if (!x[k - 1]) return; [x[k - 1], x[k]] = [x[k], x[k - 1]]; x.forEach((i, n) => i.ordre !== n && S.poser('entree', i.id, { ordre: n })); rendre(); },
  lRetirer: v => { S.retirer('entree', v); rendre(); },
  partagerListe: async () => {
    const id = mid(); if (!K.equipe.length) await K.chargerEquipe();
    if (!K.equipe.length) return toast('Réseau nécessaire pour partager.');
    const l = S.lire('liste', id); if (!S.peutPartager(l)) return;
    const qui = K.equipe.filter(m => m.actif && m.id !== l.par && (m.role === 'recruteur' || m.role === 'lecteur')).sort((a, b) => a.nom.localeCompare(b.nom));
    const montre = Object.fromEntries(qui.map(m => [m.id, (m.role === 'lecteur' && l.membres?.[m.id] ? 'lecture' : l.membres?.[m.id]) || '']));
    demander('Partager la liste', `<p class="aide">Les administrateurs voient toutes les listes.</p>${qui.map(m => `<label>${e(m.nom)}<select name="${e(m.id)}">${options(m.role === 'lecteur' ? { lecture: 'Lecture' } : { lecture: 'Lecture', edition: 'Édition' }, montre[m.id], "Pas d'accès")}</select></label>`).join('') || '<p>Aucun autre compte à qui la partager.</p>'}`, d => {
      // Seuls les choix modifiés partent : ce qui a changé ailleurs pendant ce temps reste.
      const maintenant = S.lire('liste', id), choix = qui.filter(m => d[m.id] !== montre[m.id]); if (!maintenant || !choix.length) return;
      const membres = { ...maintenant.membres }, partage = { ...maintenant.partage };
      for (const m of choix) { partage[m.id] = d[m.id] || null; if (d[m.id]) membres[m.id] = d[m.id]; else delete membres[m.id]; }
      S.poser('liste', id, { membres, partage }); toast('Partage enregistré');
    });
  },
  supprimerListe: () => { if (confirm('Supprimer cette liste ? Les fiches joueurs restent.')) { S.retirer('liste', mid()); location.hash = '#/listes'; } },
  exporter: () => partager(`kavout-${S.slug(S.moi().nom)}-${cleJour(new Date())}.json`, JSON.stringify(S.exporter()), 'application/json'),
  installer: async () => { if (!invite) return; invite.prompt(); await invite.userChoice; invite = null; rendre(); },
  importer: () => $('#fichier').click(),
  csv: () => { const c = x => `"${String(x ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`; const L = [['Nom', 'Poste', 'Club', 'Année', 'Pied', 'Contrat', 'Niveau', 'Potentiel', 'Étiquettes', 'Observation', 'Intérêt', 'Ancien avis', 'Matchs observés', 'Points forts', 'Faiblesses', 'Synthèse', 'Recruteur']];
    for (const j of S.tous('joueur')) { const vs = evalsDe(j.id), n = courant(j.id); for (const v of vs.length ? vs : [{}]) { const t = s => Object.entries(v.tags || {}).filter(y => s * y[1] > 0).map(y => y[0]).join(', '); L.push([j.nom, POSTES[j.poste], j.club, j.naissance, j.pied, j.contrat, v.niveau || n.niveau, v.potentiel || n.potentiel, (v.etiquettes || []).join(', '), OBSERVATION[observationDe(j)], INTERET[interetDe(j)], ancienAvis(v.avis || v.qualite ? v : n), obsDe(j.id).length, [t(1), v.forces].filter(Boolean).join('. '), [t(-1), v.faiblesses].filter(Boolean).join('. '), v.synthese, v.parNom]); } }
    partager('kavout-joueurs.csv', '\ufeff' + L.map(l => l.map(c).join(';')).join('\r\n'), 'text/csv'); },
  actualiser: async () => { await chargerTout(); rendre(); toast(D.erreur ? 'Pas de réseau : dernières données gardées.' : 'À jour'); },
  eco: () => { localStorage.getItem('kavout.eco') ? localStorage.removeItem('kavout.eco') : localStorage.setItem('kavout.eco', '1'); rendre(); },
  toutGarder: async () => { const n = await preparer([...D.matchs.keys()], (i, t) => { const p = $('#avance'); if (p) p.textContent = `${i} feuilles gardées sur ${t}`; }); toast(n ? `${n} feuilles gardées sur cet appareil` : 'Aucune feuille à garder pour le moment'); },
  demanderSynchro: async () => { const b = $('#demandeSynchro'); if (!b || coupe()) return; b.disabled = true; b.dataset.occupe = '1'; const t = await K.demanderSynchro(), c = $('#demandeSynchro'); if (c) { delete c.dataset.occupe; c.disabled = coupe(); } toast(t); },
  synchro: async () => { await K.synchroniser(); if (K.connecte()) { rendre(); toast(K.etat.texte); } },
  deconnexion: async () => { await K.synchroniser(); if (!K.connecte()) return; const n = K.enAttente(); if (!confirm(n ? `${n} élément${n > 1 ? 's' : ''} pas encore envoyé${n > 1 ? 's' : ''} : ${n > 1 ? 'ils seront perdus' : 'il sera perdu'}. Se déconnecter quand même ?` : 'Se déconnecter et effacer les notes de cet appareil ?')) return; await K.deconnexion(); location.hash = '#/accueil'; rendre(); },
  monPasse: () => demander('Changer mon mot de passe', champNom(K.membre()?.email) + '<label>Nouveau mot de passe, 10 caractères au moins<input name="p1" type="password" required minlength="10" autocomplete="new-password"></label><label>Le même, une deuxième fois<input name="p2" type="password" required autocomplete="new-password"></label>', async d => { const t = d.p1.length < 10 ? '10 caractères au moins.' : d.p1 !== d.p2 ? 'Les deux mots de passe sont différents.' : await K.changerPasse(d.p1); toast(t || 'Mot de passe changé'); return !t; }),
  testRelais: async () => { const z = $('#etatCle'); z.textContent = 'Vérification…'; try { const l = await B.tester(); etat.cleTxt = `Réception en place : ${l.filter(x => x[1]).length} championnats sur ${l.length} disponibles.`; } catch (_) { etat.cleTxt = B.etat.erreur || 'Pas de réponse du serveur de la cellule.'; } rendre(); },
  cptNouveau: () => demander('Créer un compte', '<label>Prénom et nom<input name="nom" required minlength="2" maxlength="60" autocomplete="off"></label><label>Adresse e-mail<input name="email" type="email" required autocomplete="off" autocapitalize="none"></label><label>Rôle<select name="role"><option value="recruteur">Recruteur</option><option value="admin">Administrateur</option></select></label>', async d => { const p = K.passeDepart(), t = await K.gerer({ action: 'creer', ...d, passe: p }); if (t) { toast(t); return false; } await majEquipe(); montrerPasse(d.nom, d.email, p); return false; }, 'Créer le compte'),
  cptRole: async v => { const m = K.equipe.find(x => x.uid === v), role = m.role === 'admin' ? 'recruteur' : 'admin'; if (!confirm(role === 'admin' ? `Donner à ${m.nom} la gestion des comptes et des suppressions ?` : `Repasser ${m.nom} recruteur ?`)) return; const t = await K.gerer({ action: 'role', uid: v, role }); toast(t || 'Rôle changé'); majEquipe(); },
  cptActif: async v => { const m = K.equipe.find(x => x.uid === v); if (!confirm(m.actif ? `Couper l'accès de ${m.nom} ? Ses avis restent dans la cellule, son appareil est effacé à sa prochaine connexion.` : `Rendre l'accès à ${m.nom} ?`)) return; const t = await K.gerer({ action: 'actif', uid: v, valeur: m.actif ? 'non' : 'oui' }); toast(t || (m.actif ? 'Accès coupé' : 'Accès rendu')); majEquipe(); },
  cptPasse: async v => { const m = K.equipe.find(x => x.uid === v); if (!confirm(`Donner un nouveau mot de passe à ${m.nom} ?`)) return; const p = K.passeDepart(), t = await K.gerer({ action: 'passe', uid: v, passe: p }); t ? toast(t) : montrerPasse(m.nom, m.email, p); },
  exemple: () => { const m = S.tous('match').find(x => x.exemple); m ? retirerExemple(m.id) : ajouterExemple(); rendre(); },
};
const majEval = (id, v) => S.poser('eval', [id, moiId()].join('|'), { joueur: id, par: moiId(), parNom: S.moi().nom, ...v });
function creerJoueur({ id: ref, ...d }) {
  const id = ref || idProvisoire(d.nom, d.club); noterJoueur(id, { ...d, nom: d.nom.trim(), club: d.club?.trim() }); return id;
}
/* ---------- nouvelle fiche : recherche dans la base de joueurs */
const ficheDe = j => S.lire('joueur', j.id || idProvisoire(j.nom, j.club));   // un joueur de la base se retrouve par son id ; sans id, par l'id provisoire seulement
async function chercherJoueur() {
  etat.base = { q: '', comp: '', club: '', l: [] };
  ouvrirPanneau(`<header class="pj"><div><h2>Nouvelle fiche joueur</h2><p>Choisis le joueur dans la base : il aura son identifiant. Sinon sa fiche restera « à identifier ».</p></div><button class="b clair" data-a="fermer">Fermer</button></header>
    <div class="pc cherche"><input type="search" data-base="q" placeholder="Nom du joueur ou du club" aria-label="Nom du joueur ou du club" autocomplete="off" autocapitalize="words" spellcheck="false"></div>
    <div id="resBase" aria-live="polite"><p class="pc aide">Chargement de la base…</p></div><p class="pc aide bas-base">Pas dans la base ? <button class="lien" data-a="aLaMain">Créer la fiche à la main</button><br><small>${E.connus() ? "Effectifs de la cellule ; clubs pas encore repris : " : 'Effectifs : '}Wikipédia (CC BY-SA). Logos et autres photos : Wikimedia Commons et TheSportsDB.</small></p>`, true);
  await baseJoueurs(); montrerBase();
}
const nomComp = (b, id) => b.comps?.[id]?.nom || comp(id)?.nom || id;
const tuile = (action, v, lg, nom, sous, fond = '') => `<button class="tuile" data-a="${action}" data-v="${e(v)}">${logo({ nom, logo: lg }, 'm ' + fond)}<span><b>${e(nom)}</b><small>${e(sous)}</small></span></button>`;
function montrerRat() {
  const z = $('#resRat'); if (!z) return; const q = (etat.ratQ || '').trim(), de = etat.rat;
  if (!BASE()) { z.innerHTML = '<p class="pc aide">Base de joueurs indisponible pour l\'instant : reconnecte-toi une fois à internet.</p>'; return; }
  if (q.length < 2) { z.innerHTML = '<p class="pc aide">Tape au moins deux lettres.</p>'; return; }
  const l = chercherBase(q, '', '', 30).filter(j => j.id && j.id !== de);
  z.innerHTML = l.length ? `<div class="pc">${l.map(j => `<button class="tuile" data-a="ratChoisir" data-v="${e(j.id)}"><span><b>${e(j.nom)}</b><small>${e([j.club, POSTES[j.poste]].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div>` : '<p class="pc aide">Aucun joueur de la base ne correspond.</p>';
}
function montrerBase() {
  const z = $('#resBase'), b = BASE(); if (!z || !etat.base) return;
  if (!b) { z.innerHTML = '<p class="pc aide">Base de joueurs indisponible pour l\'instant : reconnecte-toi une fois à internet.</p>'; return; }
  const { q, comp: c, club } = etat.base, cherche = q.trim().length >= 2;
  const fil = c ? `<nav class="fil"><button class="lien" data-a="baseComp" data-v="">Tous les championnats</button>${club ? `<span>›</span><button class="lien" data-a="baseComp" data-v="${e(c)}">${e(nomComp(b, c))}</button><span>›</span><b>${e(club)}</b>` : `<span>›</span><b>${e(nomComp(b, c))}</b>`}</nav>` : '';
  if (!cherche && !c) {
    const n = {}, p = {}; for (const x of Object.values(b.clubs)) { n[x.comp] = (n[x.comp] || 0) + 1; p[x.comp] = (p[x.comp] || 0) + x.joueurs.length; }
    z.innerHTML = `<h3 class="t-base">Championnats</h3><div class="tuiles">${Object.entries(b.comps || {}).filter(([id]) => n[id]).map(([id, x]) => tuile('baseComp', id, x.logo, x.nom, p[id] ? `${n[id]} clubs, ${p[id]} joueurs` : `${n[id]} clubs, effectifs non publiés`, x.fond)).join('')}</div>`;
    return;
  }
  if (!cherche && !club) {
    const l = Object.entries(b.clubs).filter(([, x]) => x.comp === c).sort((x, y) => x[0].localeCompare(y[0]));
    z.innerHTML = fil + `<div class="tuiles">${l.map(([n, x]) => tuile('baseClub', n, x.logo, n, x.joueurs.length ? `${x.joueurs.length} joueurs` : 'Effectif non publié')).join('')}</div>`;
    return;
  }
  if (!cherche && !b.clubs[club]?.joueurs.length) {
    const nos = S.tous('joueur').filter(j => S.slug(j.club) === S.slug(club)).sort((x, y) => x.nom.localeCompare(y.nom));
    z.innerHTML = fil + `<p class="pc aide">Aucun effectif public pour ce club (sources libres). Crée la fiche à la main : le club est déjà rempli. Les joueurs notés en match ou lus sur une feuille rejoignent aussi la base de la cellule.</p><p class="pc"><button class="b rouge" data-a="aLaMain">Créer une fiche dans ce club</button></p>${nos.length ? `<h3 class="t-base">Déjà dans la base de la cellule</h3><div class="carte rb">${nos.map(j => `<button class="lj rb-l" data-a="ficheBase" data-v="${e(j.id)}"><i class="num"></i>${photo(fichePhoto(j))}<span class="lj-nom"><b>${e(j.nom)}</b><small>${e(POSTES[j.poste] || '')}</small></span></button>`).join('')}</div>` : ''}`;
    return;
  }
  const l = etat.base.l = chercherBase(cherche ? q : '', club, c);
  z.innerHTML = fil + (l.length ? `<div class="carte rb">${l.map((j, i) => { const f = ficheDe(j); return `<button class="lj rb-l" data-a="prendreBase" data-v="${i}"><i class="num">${j.num ?? ''}</i>${photo(f ? { ...j, ...fichePhoto(f) } : j)}<span class="lj-nom"><b>${e(j.nom)}</b><small>${e([POSTES[j.poste], j.nat, j.ne && `né en ${j.ne}`].filter(Boolean).join(' · '))}</small></span>${club ? '' : `<span class="rb-c">${logo({ nom: j.club, logo: j.logo })}<small>${e(j.club)}</small></span>`}${f ? '<span class="pastille note">Fiche existante</span>' : ''}</button>`; }).join('')}</div>`
    : `<p class="pc aide">Personne de ce nom${club ? ' dans ce club' : c ? ' dans ce championnat' : ' dans la base'}.</p>`);
}
const creerListe = d => { const id = S.nouvelId('liste'); S.poser('liste', id, { ...d, membres: { [moiId()]: 'edition' } }); return id; };
function ajouterListe(id, jid) {
  const l = S.lire('liste', id), x = entreesDe(id); if (!S.peutEcrire(l)) return toast('Cette liste est en lecture seule');
  if (x.some(i => S.suivre(i.joueur) === jid)) return toast('Déjà dans cette liste');
  S.poser('entree', id + '|' + jid, { liste: id, joueur: jid, interet: '', note: '', ordre: Math.max(-1, ...x.map(i => i.ordre ?? -1)) + 1 }); toast(`Ajouté à « ${l.nom} »`);
}
const retirerEntrees = qui => S.tous('entree').filter(x => qui(x.joueur) && S.peutEcrire(S.lire('liste', x.liste))).forEach(x => S.retirer('entree', x.id));

const C = { // changements de champs
  suivi: (v, x) => S.poser('suivi', suiviId(mid()), { [v]: x }),
  obsTexte: (v, x) => majObs({ texte: x }),
  ev: (v, x) => majEval(mid(), { [v]: x }),
  jInfo: (v, x) => { if (v === 'nom' && !x.trim()) return; S.poser('joueur', mid(), { [v]: x.trim() }); },
  fj: (v, x) => { etat.j[v] = x; rendre(); },
  profil: (v, x) => { if (x.trim().length > 1) { S.definirProfil(x); toast('Nom enregistré'); } },
  lInfo: (v, x) => { if (v === 'nom' && !x.trim()) return; S.poser('liste', mid(), { [v]: x.trim() }); },
  lItem: (v, x) => { const [c, ...r] = v.split('|'), id = r.join('|'); if (S.lire('entree', id)) S.poser('entree', id, { [c]: x }); },
  edEq: (v, x) => { const [c, k] = v.split('|'); poserPartie(mid(), c, { ...copie(mid(), c), [k]: x.trim() }); },
  edJ: (v, x) => { const [c, i, k] = v.split('|'), q = copie(mid(), c), j = q.joueurs[+i]; if (k === 'nom' && !x.trim()) return; const avant = j.nom; j[k] = k === 'num' ? parseInt(x) || null : k === 'tit' ? !!x : x.trim(); delete j.grille; poserPartie(mid(), c, q);
    if (k === 'nom') { const z = copie(mid(), 'evts'); if (z.some(y => y.cote === c && (y.joueur === avant || y.autre === avant))) { z.forEach(y => { if (y.cote === c) { if (y.joueur === avant) y.joueur = j.nom; if (y.autre === avant) y.autre = j.nom; } }); poserPartie(mid(), 'evts', z); } const r = S.lire('joueur', j.id); if (r) S.poser('joueur', j.id, { nom: j.nom }); } },
  edV: (v, x) => { const [i, k] = v.split('|'), q = copie(mid(), 'evts'); q[+i][k] = k === 'min' ? parseInt(x) || null : x.trim(); poserPartie(mid(), 'evts', q); if (k === 'type' || k === 'cote') rendre(); },
  edInfo: (v, x) => { const a = S.lire('feuille', mid())?.infos || {}; const n = v === 'date' ? (x ? new Date(x).toISOString() : null) : v === 'stade' ? x.trim() : x === '' ? null : parseInt(x); if (Number.isNaN(n)) return; poserPartie(mid(), 'infos', { ...a, [v]: n }); },
};
document.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (!b || b.disabled) return; const f = A[b.dataset.a]; if (f) { if (b.tagName === 'A') ev.preventDefault(); f(b.dataset.v); } });
document.addEventListener('change', async ev => {
  const n = ev.target;
  if (n.id === 'fichier' && n.files[0]) { try { const k = S.fusionner(JSON.parse(await n.files[0].text())); rendre(); toast(`${k} élément${k > 1 ? 's' : ''} repris`); } catch (_) { toast('Ce fichier n\'est pas un carnet Kavout.'); } n.value = ''; return; }
  if (n.dataset.photo !== undefined && n.files[0]) { const id = mid(); if (S.taille() > 3e6) { toast('Mémoire presque pleine : pas de nouvelle photo sur cet appareil.'); return; } try { S.poser('joueur', id, { photo: await reduirePhoto(n.files[0]) }); rendre(); } catch (_) { toast("Cette image n'a pas pu être lue."); } return; }
  if (n.dataset.c) C[n.dataset.c]?.(n.dataset.v, n.value);
});
let frappe;
document.addEventListener('input', ev => {
  const n = ev.target;
  if (n.dataset.lec !== undefined) { clearTimeout(frappe); frappe = setTimeout(apercu, 150); return; }
  if (n.hasAttribute('data-rat')) { etat.ratQ = n.value; clearTimeout(frappe); frappe = setTimeout(montrerRat, 120); return; }
  if (n.dataset.base && etat.base) { etat.base[n.dataset.base] = n.value; clearTimeout(frappe); frappe = setTimeout(montrerBase, 120); return; }
  if (n.dataset.i) { if (n.dataset.i === 'qMatch') etat.q = n.value; else etat.j.q = n.value; clearTimeout(frappe); frappe = setTimeout(rendre, 180); }
  else if (n.tagName === 'TEXTAREA' && n.dataset.c) { clearTimeout(n._t); const p = etat.pan; n._t = setTimeout(() => n.isConnected && etat.pan === p && C[n.dataset.c](n.dataset.v, n.value), 500); } // gardé même si l'appli se ferme en pleine phrase
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && !panneau.hidden) return fermer();
  const n = ev.target; if (ev.key !== 'Enter' || !n.dataset?.k) return; ev.preventDefault();
  if (n.dataset.k === 'noteMin') A.noteMin();
  if (n.dataset.k === 'ajoutRapide') { const l = lireCompo(n.value)[0]; if (!l) return; const id = mid(), c = n.dataset.v; ajouterA(id, c, [{ ...l, tit: feuille(id)[c].joueurs.filter(j => j.tit).length < 11 }]); n.blur(); rendre(); }
});
document.addEventListener('submit', async ev => {
  ev.preventDefault(); const f = ev.target, d = Object.fromEntries(new FormData(f)), quoi = f.dataset.f;
  if (quoi === 'retour') { etat.oubli = null; rendre(); return; }
  if (['connexion', 'passe', 'reseau', 'oubli', 'recup'].includes(quoi)) {
    const z = $('.erreur', f), b = $('button.rouge', f), dit = t => { z.textContent = t; z.hidden = !t; }; if (b.disabled) return; dit(''); b.disabled = true;
    let t = '';
    if (quoi === 'connexion') { t = !d.email.trim() || !d.passe ? 'Remplis les deux champs.' : await K.connexion(d.email, d.passe, nom => confirm(`Cet appareil contient déjà des notes de « ${nom} ». Les rattacher à ce compte ? Sinon elles seront effacées.`)); if (!t) { location.hash = '#/accueil'; } }
    if (quoi === 'passe') t = d.p1.length < 10 ? '10 caractères au moins.' : d.p1 !== d.p2 ? 'Les deux mots de passe sont différents.' : await K.changerPasse(d.p1);
    if (quoi === 'oubli') { t = /^\S+@\S+\.\S+$/.test(d.email.trim()) ? await K.demanderRecuperation(d.email) : 'Adresse e-mail incorrecte.'; if (!t) { etat.oubli = 'envoye'; b.disabled = false; rendre(); return; } }
    if (quoi === 'recup') {
      t = d.p1.length < 10 ? '10 caractères au moins.' : d.p1 !== d.p2 ? 'Les deux mots de passe sont différents.' : await K.nouveauPasseRecup(d.p1);
      if (t === K.EXPIRE) { etat.oubli = 'form'; etat.info = 'Ce lien a expiré ou a déjà servi. Demande-en un nouveau.'; b.disabled = false; rendre(); return; }
      if (!t) { etat.oubli = 'fait'; b.disabled = false; rendre(); return; }
    }
    if (quoi === 'reseau') { await K.synchroniser(); if (K.perime()) t = 'Pas encore de réponse du serveur.'; }
    b.disabled = false; if (t) { dit(t); return; } await naviguer(); actualiser(); return;
  }
  if (ev.target.dataset.f === 'profil') { if (d.nom.trim().length < 2) return; S.definirProfil(d.nom); rendre(); return; }
  if (await demander.ok?.(d) !== false && !panneau.hidden) fermer();
});

/* ------------------------------------------------------------ exemple fictif */
function ajouterExemple() {
  const id = 'perso-exemple', n = (s, p) => s.split(',').map((x, i) => ({ id: `m-exemple-${p}-${i + 1}`, num: i + 1, nom: x.trim(), poste: ['GB', 'DD', 'DC', 'DC', 'DG', 'MDF', 'AD', 'MC', 'ATT', 'MO', 'AG', 'MC', 'ATT', 'DC'][i], tit: i < 11 }));
  S.poser('match', id, { exemple: true, dom: { nom: 'Exemple Armor' }, ext: { nom: 'Exemple Argoat' }, date: new Date().toISOString(), stade: 'Match fictif', st: 'avenir', sd: 2, se: 1 });
  S.poser('feuille', id, { dom: { systeme: '4-3-3', coach: 'Coach Fictif', joueurs: n('Malo Testard,Ewen Modèle,Yann Échantillon,Loïc Maquette,Gurvan Essai,Tangi Brouillon,Erwan Prototype,Alan Spécimen,Kilian Gabarit,Ronan Croquis,Brieuc Ébauche,Nolwen Remplaçant,Corentin Banc,Mael Réserve', 'a') }, ext: { systeme: '4-2-3-1', coach: 'Entraîneur Fictif', joueurs: n('Jos Démo,Padrig Virtuel,Iwan Simulé,Goulven Pilote,Mikael Témoin,Denez Repère,Kaourintin Cas,Riwal Type,Hervé Motif,Tudual Patron,Elouan Moule,Briac Ajout,Alar Suppléant,Gildas Renfort', 'b') },
    evts: [{ type: 'but', min: 23, cote: 'dom', joueur: 'Kilian Gabarit', autre: 'Ronan Croquis' }, { type: 'jaune', min: 40, cote: 'ext', joueur: 'Denez Repère' }, { type: 'but', min: 58, cote: 'ext', joueur: 'Hervé Motif', autre: 'Tudual Patron' }, { type: 'chg', min: 67, cote: 'dom', joueur: 'Nolwen Remplaçant', autre: 'Alan Spécimen' }, { type: 'pen', min: 81, cote: 'dom', joueur: 'Kilian Gabarit' }] });
  location.hash = lien('match', id);
}
function retirerExemple(id) {
  ['obs', 'eval'].forEach(t => S.tous(t).filter(o => o.match === id || String(o.joueur).startsWith('m-exemple-')).forEach(o => S.retirer(t, o.id)));
  S.tous('joueur').filter(j => j.id.startsWith('m-exemple-')).forEach(j => S.retirer('joueur', j.id));
  retirerEntrees(j => j.startsWith('m-exemple-'));
  S.tous('suivi').filter(s => s.id.startsWith(id + '|')).forEach(s => S.retirer('suivi', s.id));
  S.retirer('feuille', id); S.retirer('match', id);
}

/* ------------------------------------------------------------ départ */
S.ouvrir(); S.surChangement(rendreDoux); K.surEtat(() => { majEtat(); if (!K.connecte()) rendre(); });
addEventListener('kavout-refus', ev => toast(`${ev.detail} modification${ev.detail > 1 ? 's' : ''} non autorisée${ev.detail > 1 ? 's' : ''}, annulée${ev.detail > 1 ? 's' : ''}.`));
K.synchroniser();
document.addEventListener('load', ev => { if (ev.target.tagName === 'IMG') ev.target.classList.add('la'); }, true);
document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG' && ev.target.classList.contains('lc')) ev.target.remove(); }, true);
document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG' && ev.target.closest('.logo, .ph')) ev.target.remove(); }, true);
depuisAppareil().then(async () => { await naviguer(); if (await chargerTout()) await naviguer(); majEtat(); if (B.pret() && await suivreScores()) rendreDoux(); mettreDeCote(); });
if ('serviceWorker' in navigator && (!['localhost', '127.0.0.1'].includes(location.hostname) || location.search.includes('sw'))) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
