// Feuilles de match en direct, sans robot : l'appli interroge Bzzoiro Sports Data (BSD) avec la clé du recruteur.
// Licence BSD v4.0 : affichage et conservation autorisés dans un outil interne, revente et redistribution interdites.
// Avec des comptes : la clé de la cellule est gardée par le serveur privé, les demandes passent par lui.
// Sans compte : la clé du recruteur reste sur l'appareil ; les feuilles reçues sont gardées ici pour le hors ligne et ne vont jamais sur GitHub.
import { slug } from './store.js';
import * as K from './compte.js';
const BASE = 'https://sports.bzzoiro.com', CLE = 'kavout.bsd';
export const LIGUES = { l1: 6, l2: 89, l3: 105, be1: 14, be2: 97, nl1: 10, nl2: 108, pt1: 2, pt2: 88, pt3: 82, ch1: 15 };
export const cle = () => localStorage.getItem(CLE) || '';
export function definirCle(v) { v = String(v || '').trim(); v ? localStorage.setItem(CLE, v) : localStorage.removeItem(CLE); etat.erreur = ''; pauseJusqua = 0; }
export const pret = () => K.actif() ? K.connecte() : !!cle();
export const couvert = m => !!(m && LIGUES[m.comp] && pret());
export const etat = { erreur: '', reste: null };
let pauseJusqua = 0;
const REFUS = 'Le serveur de la cellule n\'a pas de clé BSD valable : l\'administrateur doit la vérifier.', MSG = { 424: REFUS, 503: REFUS, 401: 'Clé BSD refusée : vérifie-la dans Réglages.', 403: 'Clé BSD refusée : vérifie-la dans Réglages.', 429: 'Quota BSD du jour atteint : reprise automatique plus tard.' };
async function lire(chemin) {
  if (Date.now() < pauseJusqua) throw new Error(etat.erreur || 'pause');
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 9000);
  try {
    const r = K.actif() ? await K.relais(chemin, ab.signal) : await fetch(BASE + chemin, { headers: { Authorization: `Token ${cle()}`, Accept: 'application/json' }, signal: ab.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!r.ok) { etat.erreur = MSG[r.status] || `BSD ne répond pas (${r.status}).`; pauseJusqua = Date.now() + (r.status === 429 ? Math.min(36e5, (+r.headers.get('retry-after') || 60) * 1000) : r.status < 500 ? 3e5 : 6e4); throw new Error(etat.erreur); }
    const d = await r.json(); etat.erreur = ''; return d;
  } finally { clearTimeout(t); }
}
/* ---------- rapprochement des matchs */
const OUBLI = new Set(['fc', 'ac', 'as', 'sc', 'us', 'usl', 'es', 'ea', 'sm', 'rc', 'ogc', 'cs', 'fco', 'aj', 'sv', 'kv', 'kvc', 'krc', 'kaa', 'ksc', 'kas', 'rfc', 'k', 'r', 'va', 'nec', 'pec', 'afc', 'stade', 'de', 'du', 'la', 'le', 'les', 'en', 'of', 'club', 'football', 'royal', 'royale', 'koninklijke', 'koninklijk', 'sportkring', 'u23', 'u21', 'af', 'sport', 'ginasio', 'clube', 'uniao', 'ud', 'cd', '38', '29', '63']);
const ALIAS = { gand: 'gent', malines: 'mechelen', courtrai: 'kortrijk', bruges: 'brugge', louvain: 'leuven', anvers: 'antwerp', reserve: 'jong', reserves: 'jong', bourg: 'bourg', rennais: 'rennes', brestois: 'brest', lavallois: 'laval', lyonnais: 'lyon', perronas: 'peronnas', psg: 'paris', germain: 'germain', saint: 'st', sainte: 'st' };
const jetons = n => { const t = slug(n).split('-').map(x => ALIAS[x] || x), f = t.filter(x => !OUBLI.has(x)); return f.length ? f : t; };
/** 0 à 1 : ressemblance de deux noms de club. */
export function ressemblance(a, b) {
  const A = jetons(a), B = jetons(b); if (!A.length || !B.length) return 0;
  if (A.includes('jong') !== B.includes('jong')) return 0;   // équipe réserve et équipe première
  const pr = (x, y) => x === y ? 1 : (x.length > 3 && y.length > 3 && (x.startsWith(y) || y.startsWith(x))) ? .9 : 0;
  let s = 0; for (const x of A) s += Math.max(...B.map(y => pr(x, y)));
  return s / Math.min(A.length, B.length) > 1 ? 1 - .02 * Math.abs(A.length - B.length) : Math.max(0, s / Math.min(A.length, B.length) - .04 * Math.abs(A.length - B.length));
}
/** Le match BSD qui correspond, ou rien si le moindre doute. */
export function trouver(m, evs) {
  const l = evs.map(v => { const d = ressemblance(m.dom.nom, v.home_team), x = ressemblance(m.ext.nom, v.away_team); return { v, d, x, n: d + x }; })
    .filter(o => o.d >= .45 && o.x >= .45 && o.n >= 1.1 && (!m.date || Math.abs(new Date(o.v.event_date) - new Date(m.date)) < 4 * 864e5)).sort((a, b) => b.n - a.n);
  return l.length && (l.length === 1 || l[0].n - l[1].n > .15) ? l[0].v : null;
}
const iso = (t, j) => new Date(t + j * 864e5).toISOString().slice(0, 10), listes = new Map();
/** Matchs BSD d'un championnat autour d'une date (une seule demande par minute, quel que soit l'écran). */
async function autour(comp, date) {
  const t = new Date(date || Date.now()).getTime(), k = `${comp}|${iso(t, 0)}`, a = listes.get(k);
  if (a && Date.now() - a.t < 50000) return a.p;
  const p = (async () => { const out = []; let u = `/api/v2/events/?league_id=${LIGUES[comp]}&date_from=${iso(t, -3)}&date_to=${iso(t, 3)}&limit=200`; const d = await lire(u); out.push(...(d.results || [])); return out; })();
  listes.set(k, { t: Date.now(), p }); p.catch(() => listes.delete(k)); return p;
}
const ST = { upcoming: 'avenir', live: 'encours', finished: 'fini', postponed: 'reporte', cancelled: 'reporte' };
export const score = v => ({ st: ST[v.status] || undefined, sd: v.home_score ?? null, se: v.away_score ?? null, min: v.status === 'live' ? v.current_minute ?? null : null, date: v.event_date || null });
/* ---------- conversion d'une feuille */
const POSTE = { G: 'GB', GK: 'GB', D: 'DEF', M: 'MIL', F: 'ATT', A: 'ATT' };
const joueur = (p, tit) => ({ id: p.id ? `bsd-${p.id}` : 'm-' + slug(p.name || p.short_name), num: p.jersey_number ?? null, nom: p.name || p.short_name || '', court: p.short_name || '', poste: POSTE[String(p.position || '').toUpperCase().slice(0, 2)] || POSTE[String(p.position || '').toUpperCase()[0]] || '', tit });
export function convertir(lu, inc) {
  const L = lu?.lineups; if (!L || lu.lineup_status === 'unavailable') return null;
  const eq = q => q ? { systeme: /^\d(-\d)+$/.test(q.formation || '') ? q.formation : '', coach: '', joueurs: [...(q.players || []).map(p => joueur(p, true)), ...(q.substitutes || []).map(p => joueur(p, false))].filter(j => j.nom) } : null;
  const f = { dom: eq(L.home), ext: eq(L.away), evts: [], probable: lu.lineup_status === 'predicted', source: 'BSD', maj: lu.updated_at || new Date().toISOString() };
  const tous = { dom: f.dom?.joueurs || [], ext: f.ext?.joueurs || [] };
  const nom = (c, id, n) => { const j = tous[c].find(x => id && x.id === `bsd-${id}`) || tous[c].find(x => n && (x.nom === n || x.court === n)); return j?.nom || n || ''; };
  for (const v of inc?.incidents || []) {
    const c = v.is_home ? 'dom' : 'ext', base = { min: v.minute ?? null, ...(v.added_time > 0 && v.added_time < 30 ? { plus: v.added_time } : {}), cote: c };
    if (v.type === 'goal') { const own = v.own_goal === true || /own/i.test(v.goal_type || v.incident_class || v.text || ''); f.evts.push({ ...base, type: own ? 'csc' : /pen/i.test(v.goal_type || v.incident_class || '') ? 'pen' : 'but', joueur: own ? (v.player || '') : nom(c, v.player_id, v.player), autre: nom(c, v.assist_id, v.assist) }); }
    else if (v.type === 'card' && !v.rescinded) f.evts.push({ ...base, type: /red/i.test(v.card_type || v.card || v.incident_class || v.color || '') ? 'rouge' : 'jaune', joueur: nom(c, v.player_id, v.player) });
    else if (v.type === 'substitution') f.evts.push({ ...base, type: 'chg', joueur: nom(c, v.player_in_id, v.player_in), autre: nom(c, v.player_out_id, v.player_out) });
  }
  return f;
}
const COFFRE = 'kavout-donnees', place = id => new URL(`data/bsd/${encodeURIComponent(id)}.json`, location.href).pathname;
export async function gardee(id) { try { const r = await (await caches.open(COFFRE)).match(place(id)); return r ? await r.json() : null; } catch (_) { return null; } }
async function mettre(id, f) { try { await (await caches.open(COFFRE)).put(place(id), new Response(JSON.stringify(f), { headers: { 'content-type': 'application/json' } })); } catch (_) { /* mémoire pleine ou navigation privée */ } }
/** Demande la feuille à BSD. Renvoie la feuille, ou la dernière gardée si le réseau ou la source ne répond pas. */
export async function demanderFeuille(m) {
  const avant = await gardee(m.id);
  if (!couvert(m) || navigator.onLine === false) return avant;
  try {
    const ev = (await trouverEvenement(m)); if (!ev) return avant;
    const commence = ev.status === 'live' || ev.status === 'finished';
    if (avant && !avant.probable && avant.fini && ev.status === 'finished') return avant;      // match terminé : plus rien à demander
    const [lu, inc] = await Promise.all([lire(`/api/v2/events/${ev.id}/lineups/`), commence ? lire(`/api/v2/events/${ev.id}/incidents/`).catch(() => null) : null]);
    let f = convertir(lu, inc);
    if (!f) f = avant ? { ...avant } : { evts: [], vide: true, source: 'BSD', maj: new Date().toISOString() };
    if (avant && !avant.probable && f.probable) f = { ...avant };                               // jamais une probable à la place d'une officielle
    if (!inc && avant?.evts?.length && !f.evts.length) f.evts = avant.evts;
    f.score = score(ev); f.ev = ev.id; f.eq = { dom: ev.home_team_id, ext: ev.away_team_id }; f.fini = ev.status === 'finished' && Date.now() - new Date(ev.event_date) > 4 * 36e5 && !f.vide;
    await mettre(m.id, f); return f;
  } catch (e) { return avant; }
}
async function trouverEvenement(m) { return trouver(m, await autour(m.comp, m.date)); }
/** Scores d'un championnat autour d'une date : Map id de match → score. */
export async function scores(ms) {
  const out = new Map(); if (!ms.length || !couvert(ms[0]) || navigator.onLine === false) return out;
  try { const evs = await autour(ms[0].comp, ms.find(m => m.date)?.date); for (const m of ms) { const v = trouver(m, evs); if (v) out.set(m.id, score(v)); } } catch (_) { /* dernier score connu */ }
  return out;
}
/** Vérifie la clé et les championnats couverts. */
export async function tester() { pauseJusqua = 0; const d = await lire('/api/v2/leagues/?limit=200'); const ids = new Set((d.results || []).map(x => x.id)); return Object.entries(LIGUES).map(([c, i]) => [c, ids.has(i)]); }

/* ---------- joueurs à surveiller : statistiques des derniers matchs de championnat */
export const NB_MATCHS = 6;
const petit = async (k, fait, age) => { const g = await gardee(k); if (g && (age == null || Date.now() - g.t < age)) return g.d; try { const d = await fait(); await mettre(k, { t: Date.now(), d }); return d; } catch (e) { if (g) return g.d; throw e; } };
const somme = (l, k) => l.reduce((a, x) => a + (Number(x[k]) || 0), 0);
/** Cumule les lignes de statistiques d'une équipe et classe ses joueurs. Seuil : 30 % du temps de jeu possible. */
export function classer(lignes, effectif, nb) {
  const par = new Map(); for (const l of lignes) if (l.player_id && l.minutes_played > 0) (par.get(l.player_id) || par.set(l.player_id, []).get(l.player_id)).push(l);
  const js = [];
  for (const [id, l] of par) {
    const e = effectif.find(x => x.id === id); if (!e) continue;                         // parti du club : on ne le montre pas
    const min = somme(l, 'minutes_played'), p90 = k => min ? somme(l, k) * 90 / min : 0;
    const notes = l.filter(x => x.rating > 0), mn = somme(notes, 'minutes_played');
    const dg = somme(l, 'duel_won'), dp = somme(l, 'duel_lost');
    js.push({ id: `bsd-${id}`, nom: e.name, num: e.jersey_number ?? null, poste: POSTE[(e.position || '')[0]] || '', matchs: l.length, min,
      note: mn ? notes.reduce((a, x) => a + x.rating * x.minutes_played, 0) / mn : null, buts: somme(l, 'goals'), passes: somme(l, 'goal_assist'), xg: somme(l, 'expected_goals'),
      cles: p90('key_pass'), dribbles: p90('won_contest'), recup: p90('won_tackle') + p90('interception'), tirs: p90('total_shots'), aeriens: p90('aerial_won'), duels: dg + dp >= 15 ? 100 * dg / (dg + dp) : null, arrets: p90('saves'), evites: somme(l, 'goals_prevented') });
  }
  const seuil = nb * 90 * .3, ok = js.filter(j => j.min >= seuil);
  const premier = (titre, k, f, l = ok) => { const t = l.filter(j => j[k] > 0).sort((a, b) => b[k] - a[k] || (b.min - a.min) * (k === 'buts' || k === 'passes' ? -1 : 1)); return t.length ? { titre, id: t[0].id, valeur: f(t[0]) } : null; };
  const d1 = x => x.toFixed(1).replace('.', ','), champ = ok.filter(j => j.poste !== 'GB'), s = n => n > 1 ? 's' : '';
  return { nb, joueurs: js, seuil: Math.round(seuil),
    top: champ.filter(j => j.note).sort((a, b) => b.note - a.note).slice(0, 5).map(j => j.id), gardien: ok.filter(j => j.poste === 'GB' && j.note).sort((a, b) => b.min - a.min)[0]?.id || null,
    meneurs: [premier('Buteur', 'buts', j => `${j.buts} but${s(j.buts)}`, js), premier('Passeur', 'passes', j => `${j.passes} passe${s(j.passes)} décisive${s(j.passes)}`, js), premier('Créateur', 'cles', j => `${d1(j.cles)} passes clés par match`, champ),
      premier('Dribbleur', 'dribbles', j => `${d1(j.dribbles)} dribbles réussis par match`, champ), premier('Récupérateur', 'recup', j => `${d1(j.recup)} tacles gagnés et interceptions par match`, champ), premier('Jeu aérien', 'aeriens', j => `${d1(j.aeriens)} duels aériens gagnés par match`, champ), premier('Duels', 'duels', j => `${Math.round(j.duels)} % de duels gagnés`, champ)].filter(Boolean) };
}
/** Renvoie { dom, ext } ou null ; gardé 12 h sur l'appareil, donc disponible hors ligne. */
export async function aSurveiller(m) {
  const une = async (equipe, avant) => petit(`forme-${equipe}`, async () => {
    const t = Date.now(), d = await lire(`/api/v2/events/?league_id=${LIGUES[m.comp]}&team_id=${equipe}&status=finished&date_from=${iso(t, -100)}&date_to=${iso(t, 0)}&limit=100`);
    const evs = (d.results || []).filter(v => v.status === 'finished').sort((a, b) => b.event_date.localeCompare(a.event_date)).slice(0, NB_MATCHS);
    if (!evs.length) return null;
    const ef = await lire(`/api/v2/teams/${equipe}/squad/`), lignes = [];
    for (const v of evs) { const r = await petit(`stats-${v.id}`, () => lire(`/api/v2/events/${v.id}/player-stats/`), Date.now() - new Date(v.event_date) < 2 * 864e5 ? 6 * 36e5 : null); lignes.push(...(r.player_stats || []).filter(x => x.team_id === equipe)); }
    return lignes.length ? { ...classer(lignes, ef.players || [], evs.length), depuis: evs.at(-1).event_date, jusqua: evs[0].event_date } : null;
  }, 12 * 36e5);
  let eq = (await gardee(m.id))?.eq;
  if (!eq?.dom && couvert(m)) { const v = await trouverEvenement(m).catch(() => null); if (v) eq = { dom: v.home_team_id, ext: v.away_team_id }; }
  if (!eq?.dom || !eq?.ext) return null;
  const [dom, ext] = await Promise.all([une(eq.dom).catch(() => null), une(eq.ext).catch(() => null)]);
  return dom || ext ? { dom, ext } : null;
}

/* ---------- fiche joueur : temps de jeu et statistiques de la saison en championnat */
/** Équipes BSD d'un championnat (id → nom), lues sur les matchs autour d'aujourd'hui ; gardées 7 jours. */
const equipes = comp => petit(`equipes-${comp}`, async () => {
  const t = Date.now(), d = await lire(`/api/v2/events/?league_id=${LIGUES[comp]}&date_from=${iso(t, -45)}&date_to=${iso(t, 20)}&limit=200`), out = {};
  for (const v of d.results || []) { out[v.home_team_id] = v.home_team; out[v.away_team_id] = v.away_team; }
  return out;
}, 7 * 864e5);
async function idEquipe(comp, club) {
  let id = null, s = 0;
  for (const [k, n] of Object.entries(await equipes(comp))) { const r = ressemblance(club, n); if (r > s) { s = r; id = +k; } }
  return s >= .6 ? id : null;
}
const fini = v => Date.now() - new Date(v.event_date) > 2 * 864e5;
/** Rôle du joueur dans un match : T titulaire, E entré en jeu, B resté sur le banc, A absent de la feuille, J a joué (feuille inconnue). */
export function role(compo, ligne, cote, trouve) {
  const q = compo?.lineups?.[cote];
  if (!q) return ligne?.minutes_played > 0 ? 'J' : ligne ? 'B' : null;
  if ((q.players || []).some(trouve)) return 'T';
  if ((q.substitutes || []).some(trouve)) return ligne?.minutes_played > 0 ? 'E' : 'B';
  return ligne?.minutes_played > 0 ? 'E' : 'A';
}
/** Cumul d'une saison pour un joueur. lignes : [{ v, compo, stats }] dans l'ordre des dates. */
export function cumuler(lignes, equipe, qui) {
  const out = { matchs: lignes.length, T: 0, E: 0, B: 0, A: 0, J: 0, min: 0, buts: 0, passes: 0, xg: 0, notes: 0, mn: 0, tirs: 0, cles: 0, dribbles: 0, recup: 0, dg: 0, dp: 0, arrets: 0, evites: 0, gardien: false, log: [] };
  let pid = qui.id;
  for (const { v, compo, stats } of lignes) {
    const cote = v.home_team_id === equipe ? 'home' : 'away', q = compo?.lineups?.[cote];
    if (!pid && q) pid = [...(q.players || []), ...(q.substitutes || [])].find(p => qui.meme(p.name || p.short_name || ''))?.id || null;
    const trouve = p => (pid && p.id === pid) || (!pid && qui.meme(p.name || p.short_name || ''));
    const l = (stats?.player_stats || []).find(x => (pid && x.player_id === pid) || (!pid && qui.meme(x.player_name || x.name || '')));
    const r = role(compo, l, cote, trouve) || 'A'; out[r]++;
    const m = l?.minutes_played > 0 ? l.minutes_played : 0;
    if (m) {
      out.min += m; out.buts += +l.goals || 0; out.passes += +l.goal_assist || 0; out.xg += +l.expected_goals || 0;
      if (l.rating > 0) { out.notes += l.rating * m; out.mn += m; }
      out.tirs += +l.total_shots || 0; out.cles += +l.key_pass || 0; out.dribbles += +l.won_contest || 0; out.recup += (+l.won_tackle || 0) + (+l.interception || 0);
      out.dg += +l.duel_won || 0; out.dp += +l.duel_lost || 0; out.arrets += +l.saves || 0; out.evites += +l.goals_prevented || 0;
      if (l.saves > 0 || [...(q?.players || []), ...(q?.substitutes || [])].find(trouve)?.position?.[0] === 'G') out.gardien = true;
    }
    const dom = cote === 'home';
    out.log.push({ date: v.event_date, adv: dom ? v.away_team : v.home_team, dom, r, min: m, note: l?.rating > 0 ? l.rating : null, buts: +l?.goals || 0, passes: +l?.goal_assist || 0, score: v.home_score != null ? `${v.home_score}-${v.away_score}` : '' });
  }
  out.id = pid; out.joues = out.T + out.E + out.J; out.note = out.mn ? out.notes / out.mn : null; out.pct = out.matchs ? out.min / (out.matchs * 90) : 0;
  const p90 = x => out.min ? x * 90 / out.min : 0;
  Object.assign(out, { tirs90: p90(out.tirs), cles90: p90(out.cles), dribbles90: p90(out.dribbles), recup90: p90(out.recup), arrets90: p90(out.arrets), duels: out.dg + out.dp >= 15 ? 100 * out.dg / (out.dg + out.dp) : null });
  out.log.reverse(); return out;
}
/** Statistiques de la saison d'un joueur suivi, dans son club actuel. qui : { id (BSD) ou null, meme(nom) → vrai si c'est lui }. */
export async function statsJoueur(comp, club, qui, debut) {
  if (!LIGUES[comp] || !pret()) return null;
  const equipe = await idEquipe(comp, club); if (!equipe) return { introuvable: true };
  const evs = await petit(`saison-${equipe}`, async () => {
    const d = await lire(`/api/v2/events/?league_id=${LIGUES[comp]}&team_id=${equipe}&status=finished&date_from=${debut}&date_to=${iso(Date.now(), 0)}&limit=100`);
    return (d.results || []).filter(v => v.status === 'finished').sort((a, b) => a.event_date.localeCompare(b.event_date));
  }, 6 * 36e5);
  const lignes = [];
  for (const v of evs) {   // une feuille et une ligne de stats par match, gardées pour toujours une fois le match passé de 2 jours
    const [compo, stats] = await Promise.all([petit(`compo-${v.id}`, () => lire(`/api/v2/events/${v.id}/lineups/`), fini(v) ? null : 6 * 36e5), petit(`stats-${v.id}`, () => lire(`/api/v2/events/${v.id}/player-stats/`), fini(v) ? null : 6 * 36e5)]);
    lignes.push({ v, compo, stats });
  }
  return { equipe, ...cumuler(lignes, equipe, qui) };
}
