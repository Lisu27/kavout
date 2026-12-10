// KAVOUT : fonction serveur « kavout » (Supabase > Edge Functions > Deploy a new function > Via Editor).
// 1. Relais des feuilles : la clé BSD reste ici (secret BSD_KEY), personne ne la voit.
// 2. Comptes : création, coupure, nouveau mot de passe, réservés à l'administrateur.
//    app_scout (rôle « synchro ») peut créer, couper, rendre et changer le rôle d'un recruteur ou d'un lecteur, rien d'autre.
import { createClient } from 'npm:@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL')!;
const cles = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
const maitre = createClient(url, cles.default || Object.values(cles)[0] || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400', 'access-control-expose-headers': 'retry-after' };
const rep = (o: unknown, status = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });

type Membre = { uid: string; id: string; nom: string; role: string; actif: boolean };
const vus = new Map<string, { t: number; m: Membre }>();
async function qui(req: Request): Promise<Membre | null> {
  const jeton = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jeton) return null;
  const a = vus.get(jeton); if (a && Date.now() - a.t < 30000) return a.m;
  const { data, error } = await maitre.auth.getUser(jeton); if (error || !data.user) return null;
  const { data: m } = await maitre.from('membres').select('uid,id,nom,role,actif').eq('uid', data.user.id).maybeSingle();
  if (!m || !m.actif || !['admin', 'recruteur', 'synchro'].includes(m.role)) return null;   // « lecteur » : ni relais, ni comptes
  if (vus.size > 200) vus.clear();
  vus.set(jeton, { t: Date.now(), m }); return m;
}

// Seules ces demandes passent : impossible de se servir du relais pour autre chose.
const PERMIS = [/^\/api\/v2\/leagues\/$/, /^\/api\/v2\/events\/$/, /^\/api\/v2\/events\/\d+\/(lineups|incidents|player-stats)\/$/, /^\/api\/v2\/teams\/\d+\/squad\/$/];
const PARAMS = /^(league_id|team_id|status|date_from|date_to|limit|offset)$/;
const garde = new Map<string, { t: number; s: number; b: string; ra: string }>();
async function relais(chemin: string) {
  const cle = Deno.env.get('BSD_KEY'); if (!cle) return rep({ erreur: 'cle absente' }, 503);
  const u = new URL(chemin, 'https://sports.bzzoiro.com');
  if (u.origin !== 'https://sports.bzzoiro.com' || !PERMIS.some(r => r.test(u.pathname)) || [...u.searchParams].some(([k, v]) => !PARAMS.test(k) || !/^[\w,-]{0,40}$/.test(v))) return rep({ erreur: 'demande refusee' }, 400);
  const k = u.pathname + u.search, a = garde.get(k);
  if (a && Date.now() - a.t < (a.s === 200 ? 45000 : 20000)) return new Response(a.b, { status: a.s, headers: { ...CORS, 'content-type': 'application/json', ...(a.ra ? { 'retry-after': a.ra } : {}) } });
  let r: Response;
  try { r = await fetch(u, { headers: { Authorization: `Token ${cle}`, Accept: 'application/json' }, signal: AbortSignal.timeout(12000), redirect: 'error' }); } catch { return rep({ erreur: 'source muette' }, 504); }
  // Un refus de la clé ne doit pas passer pour une déconnexion du recruteur : 401/403 deviennent 424.
  const o = { t: Date.now(), s: r.status === 401 || r.status === 403 ? 424 : r.status, b: r.ok ? await r.text() : '{"erreur":"source"}', ra: r.headers.get('retry-after') || '' };
  if (garde.size > 400) garde.clear();
  garde.set(k, o);
  return new Response(o.b, { status: o.s, headers: { ...CORS, 'content-type': 'application/json', ...(o.ra ? { 'retry-after': o.ra } : {}) } });
}

const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
// « synchro » : liste fermée. Jamais un administrateur (ni en cible, ni en rôle donné), jamais « passe ».
const DELEGUES = ['recruteur', 'lecteur'];
const permisSynchro = (d: Record<string, string>, cible: Membre | null) => d.action === 'creer' ? DELEGUES.includes(d.role)
  : !!cible && DELEGUES.includes(cible.role) && (d.action === 'actif' || d.action === 'role' && DELEGUES.includes(d.role));
async function comptes(moi: Membre, d: Record<string, string>) {
  const { data: cible } = d.uid ? await maitre.from('membres').select('uid,id,nom,role,actif').eq('uid', d.uid).maybeSingle() : { data: null };
  if (d.uid && !cible) return rep({ erreur: 'Compte introuvable.' }, 404);
  const synchro = moi.role === 'synchro';
  if (synchro && !permisSynchro(d, cible)) return rep({ erreur: "Réservé à l'administrateur." }, 403);
  const dernierAdmin = async () => { const { count } = await maitre.from('membres').select('uid', { count: 'exact', head: true }).eq('role', 'admin').eq('actif', true); return (count || 0) < 2; };
  const role = synchro ? d.role : d.role === 'admin' ? 'admin' : 'recruteur';
  if (d.action === 'creer') {
    // app_scout donne l'identifiant (le même des deux côtés) ; sinon il vient du nom.
    const nom = String(d.nom || '').trim().slice(0, 60), email = String(d.email || '').trim().toLowerCase(), id = synchro ? String(d.id || '') : slug(nom);
    if (nom.length < 2 || !/^[a-z0-9-]{1,60}$/.test(id) || !/^\S+@\S+\.\S+$/.test(email)) return rep({ erreur: 'Nom ou adresse incorrects.' }, 400);
    if (!synchro && String(d.passe || '').length < 10) return rep({ erreur: 'Mot de passe : 10 caractères au moins.' }, 400);
    const { data: deja } = await maitre.from('membres').select('uid').eq('id', id).maybeSingle(); if (deja) return rep({ erreur: synchro ? 'Cet identifiant a déjà un compte.' : 'Ce nom a déjà un compte.' }, 409);
    // « synchro » ne pose aucun mot de passe : le compte naît sans, un administrateur donne le premier (« Nouveau mot de passe »).
    const { data: u, error } = await maitre.auth.admin.createUser({ email, email_confirm: true, ...(synchro ? {} : { password: d.passe }) });
    if (error || !u.user) return rep({ erreur: /already|exist/i.test(error?.message || '') ? 'Cette adresse a déjà un compte.' : 'Compte refusé : mot de passe trop simple ou adresse incorrecte.' }, 400);
    const { error: e2 } = await maitre.from('membres').insert({ uid: u.user.id, id, nom, email, role, doit_changer: true });
    if (e2) { await maitre.auth.admin.deleteUser(u.user.id); return rep({ erreur: 'Compte non créé.' }, 500); }
    return rep({ ok: true, uid: u.user.id });
  }
  if (!cible) return rep({ erreur: 'Action inconnue.' }, 400);
  if (d.action === 'actif') {
    const actif = d.valeur === 'oui';
    if (!actif && cible.uid === moi.uid) return rep({ erreur: 'Tu ne peux pas couper ton propre compte.' }, 400);
    if (!actif && cible.role === 'admin' && await dernierAdmin()) return rep({ erreur: 'Il faut garder un administrateur.' }, 400);
    const { error } = await maitre.from('membres').update({ actif }).eq('uid', cible.uid);
    if (error) return rep({ erreur: actif ? 'Accès non rendu : réessaie.' : 'Accès NON coupé : réessaie.' }, 500);
    vus.clear();
    const { error: e2 } = await maitre.auth.admin.updateUserById(cible.uid, { ban_duration: actif ? 'none' : '87600h' });
    if (e2) return rep({ erreur: actif ? 'Connexion encore bloquée : coupe puis rends l’accès à nouveau.' : 'Carnet fermé, mais connexion non bloquée : rends puis coupe l’accès à nouveau.' }, 500);
    return rep({ ok: true });
  }
  if (d.action === 'role') {
    if (role !== 'admin' && cible.role === 'admin' && (cible.uid === moi.uid || await dernierAdmin())) return rep({ erreur: 'Il faut garder un administrateur.' }, 400);
    const { error } = await maitre.from('membres').update({ role }).eq('uid', cible.uid);
    if (error) return rep({ erreur: 'Rôle non changé : réessaie.' }, 500);
    vus.clear(); return rep({ ok: true });
  }
  if (d.action === 'passe') {
    if (String(d.passe || '').length < 10) return rep({ erreur: 'Mot de passe : 10 caractères au moins.' }, 400);
    // L'obligation de changer d'abord : si elle échoue, le mot de passe actuel reste en place.
    const { error: e1 } = await maitre.from('membres').update({ doit_changer: true }).eq('uid', cible.uid);
    if (e1) return rep({ erreur: 'Mot de passe inchangé : réessaie.' }, 500);
    const { error } = await maitre.auth.admin.updateUserById(cible.uid, { password: d.passe }); if (error) return rep({ erreur: 'Mot de passe refusé.' }, 400);
    return rep({ ok: true });
  }
  return rep({ erreur: 'Action inconnue.' }, 400);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const moi = await qui(req); if (!moi) return rep({ erreur: 'acces refuse' }, 401);
  const u = new URL(req.url);
  if (req.method === 'GET') return moi.role === 'synchro' ? rep({ erreur: 'acces refuse' }, 401) : relais(u.searchParams.get('bsd') || '');
  if (req.method === 'POST') {
    if (moi.role !== 'admin' && moi.role !== 'synchro') return rep({ erreur: "Réservé à l'administrateur." }, 403);
    let d; try { d = await req.json(); } catch { return rep({ erreur: 'demande illisible' }, 400); }
    return comptes(moi, d || {});
  }
  return rep({ erreur: 'demande refusee' }, 405);
});
