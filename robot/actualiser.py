#!/usr/bin/env python3
"""Robot d'actualisation de Kavout (aucune bibliothèque à installer).

Deux sources, toutes deux prévues pour être lues par un programme :
  - TheSportsDB : calendriers, dates, scores et logos. Clé gratuite « 123 ».
  - API-Football (api-sports.io) : feuilles de match (compositions, remplaçants, buts, cartons, changements).
    Demande une clé, lue dans la variable d'environnement API_FOOTBALL_KEY (jamais écrite dans un fichier).

Usage : actualiser.py                 journées proches + feuilles du moment (ce que lance GitHub)
        actualiser.py --saison        calendrier complet (au premier lancement, puis une fois par nuit)
        actualiser.py --rattrapage N  demande en plus N feuilles anciennes qui manquent (défaut 40)
Le robot n'écrit que dans data/ ; les observations et corrections des recruteurs n'y sont jamais.
"""
import argparse, difflib, json, os, re, sys, time, unicodedata, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

DATA = Path(os.environ.get("KAVOUT_DATA", Path(__file__).resolve().parent.parent / "data"))
SAISON_TSDB, SAISON_AF = "2026-2027", 2026
TSDB = "https://www.thesportsdb.com/api/v1/json/" + (os.environ.get("TSDB_KEY") or "123") + "/"
AF = "https://v3.football.api-sports.io/"
AF_CLE = os.environ.get("API_FOOTBALL_KEY", "").strip()

#        id,    nom,                        pays,        ordre, TheSportsDB, API-Football, journées
COMPS = [
    ("l1",  "Ligue 1",                  "France",    1, 4334, 61, 34),
    ("l2",  "Ligue 2",                  "France",    2, 4401, 62, 34),
    ("l3",  "Ligue 3",                  "France",    3, 4637, 63, 34),
    ("n1a", "National 1 · Groupe A",    "France",    4, 5320, 67, 30),
    ("n1b", "National 1 · Groupe B",    "France",    5, 5321, 68, 30),
    ("n1c", "National 1 · Groupe C",    "France",    6, 5322, 69, 30),
    ("be1", "Pro League",               "Belgique",  7, 4338, 144, 40),
    ("be2", "Challenger Pro League",    "Belgique",  8, 4623, 145, 34),
    ("nl1", "Eredivisie",               "Pays-Bas",  9, 4337, 88, 34),
    ("nl2", "Eerste Divisie",           "Pays-Bas", 10, 4641, 89, 38),
    ("pt1", "Liga Portugal",            "Portugal", 11, 4344, 94, 34),
    ("pt2", "Liga Portugal 2",          "Portugal", 12, 4662, 95, 34),
    ("pt3", "Liga 3",                   "Portugal", 13, 5216, 0, 18),
    ("ch1", "Super League",             "Suisse",   14, 4675, 207, 38),
    ("ch2", "Challenge League",         "Suisse",   15, 4713, 208, 36),
]
MAINTENANT = datetime.now(timezone.utc)


def slug(t):
    t = unicodedata.normalize("NFD", str(t or "").lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def lire(chemin, defaut):
    try:
        return json.loads(chemin.read_text(encoding="utf8"))
    except (OSError, ValueError):
        return defaut


def ecrire(chemin, contenu):
    """N'écrit que si le contenu change (évite des mises en ligne inutiles)."""
    texte = json.dumps(contenu, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    if chemin.exists() and chemin.read_text(encoding="utf8") == texte:
        return False
    chemin.parent.mkdir(parents=True, exist_ok=True)
    tmp = chemin.with_suffix(".tmp")
    tmp.write_text(texte, encoding="utf8")
    tmp.replace(chemin)
    return True


def get(url, entetes=None, pause=3):
    for essai in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "kavout-recrutement/1.0", **(entetes or {})})
            with urllib.request.urlopen(req, timeout=30) as r:
                corps = json.loads(r.read() or b"{}")
            time.sleep(pause)
            return corps
        except urllib.error.HTTPError as e:
            if e.code != 429:
                print("  réponse", e.code, "pour", re.sub(r"/json/[^/]+/", "/json/…/", url))
                return None
            time.sleep(max(5, min(60, int(e.headers.get('Retry-After') or 0) + 5 * (essai + 1))))
        except (urllib.error.URLError, ValueError, TimeoutError) as e:
            print("  essai", essai + 1, "échoué :", e)
            time.sleep(4)
    return None


# ------------------------------------------------------------------ calendriers (TheSportsDB)
def statut_ts(e):
    s = (e.get("strStatus") or "").upper()
    if (e.get("strPostponed") or "").lower() == "yes" or s in ("PST", "POSTPONED", "POSTP"):
        return "reporte"
    if s in ("FT", "AET", "PEN", "MATCH FINISHED", "FINISHED"):
        return "fini"
    if s in ("1H", "2H", "HT", "LIVE", "ET"):
        return "encours"
    if s in ("CANC", "ABD", "CANCELLED", "ABANDONED"):
        return "annule"
    # Certains championnats n'ont pas de statut : un score sur un match passé vaut « fini ».
    if e.get("intHomeScore") not in (None, "") and date_ts(e) and date_ts(e) < MAINTENANT - timedelta(hours=3):
        return "fini"
    return "avenir"


def date_ts(e):
    t = e.get("strTimestamp") or f"{e.get('dateEvent')}T{e.get('strTime') or '00:00:00'}"
    try:
        d = datetime.fromisoformat(t.replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def entier(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def id_match(comp, dom, ext, existants, date):
    """Identifiant stable, indépendant de la source : championnat + domicile + extérieur (+ rang si l'affiche se rejoue)."""
    base = f"{comp}-{slug(dom)}-{slug(ext)}"
    meme = [m for k, m in existants.items() if k == base or re.fullmatch(re.escape(base) + r"-\d+", k)]
    return base, meme


def calendrier(comp, journees, matchs):
    cid, _, _, _, ts, _, _ = comp
    recus = 0
    for j in journees:
        rep = get(f"{TSDB}eventsround.php?id={ts}&r={j}&s={SAISON_TSDB}")
        for e in (rep or {}).get("events") or []:
            if str(e.get("idLeague")) != str(ts) or not e.get("strHomeTeam") or not e.get("strAwayTeam"):
                continue
            d = date_ts(e)
            tsid = str(e["idEvent"])
            ancien = next((m for m in matchs.values() if m.get("ts") == tsid), None)
            if ancien:
                mid = ancien["id"]
            else:
                mid, meme = id_match(cid, e["strHomeTeam"], e["strAwayTeam"], matchs, d)
                if meme:
                    mid = f"{mid}-{len(meme) + 1}"
            st = statut_ts(e)
            m = {"id": mid, "ts": tsid, "j": entier(e.get("intRound")) or j, "date": d.isoformat() if d else None,
                 "dom": {"nom": e["strHomeTeam"], "logo": e.get("strHomeTeamBadge")},
                 "ext": {"nom": e["strAwayTeam"], "logo": e.get("strAwayTeamBadge")},
                 "sd": entier(e.get("intHomeScore")), "se": entier(e.get("intAwayScore")),
                 "st": st, "stade": e.get("strVenue") or None}
            if st in ("avenir", "reporte", "annule"):
                m["sd"] = m["se"] = None
            if ancien:
                for k in ("af", "feuille"):
                    if k in ancien:
                        m[k] = ancien[k]
                if ancien.get("st") == "fini" and st == "avenir":      # la source oublie parfois un score déjà donné
                    m["st"], m["sd"], m["se"] = "fini", ancien["sd"], ancien["se"]
            matchs[mid] = m
            recus += 1
    return recus


def journees_proches(matchs, nb):
    """Journées qui ont un match entre J-4 et J+10, plus les matchs passés restés sans résultat (reports)."""
    out = set()
    for m in matchs.values():
        d = datetime.fromisoformat(m["date"]) if m["date"] else None
        if d and -4 <= (d - MAINTENANT).days <= 10:
            out.add(m["j"])
        elif d and d < MAINTENANT and m["st"] in ("avenir", "encours", "reporte") and (MAINTENANT - d).days < 60:
            out.add(m["j"])
    connues = {m["j"] for m in matchs.values()}
    # Journées ratées ou jamais lues : les plus proches d'aujourd'hui d'abord, 4 par passage.
    passees = [m["j"] for m in matchs.values() if m["date"] and datetime.fromisoformat(m["date"]) <= MAINTENANT]
    repere = max(passees) if passees else min(connues, default=1)
    trous = sorted((j for j in range(1, nb + 1) if j not in connues), key=lambda j: (abs(j - repere), j))[:4]
    return sorted(j for j in out | set(trous) if 1 <= j <= nb) or list(range(1, nb + 1))


# ------------------------------------------------------------------ feuilles de match (API-Football)
VIDES = {"fc", "sc", "ac", "as", "us", "ss", "stade", "de", "du", "la", "le", "les", "club", "foot", "football", "sporting",
         "olympique", "rsc", "kv", "kaa", "sv", "vv", "ogc", "losc", "rc", "aj", "ea", "en", "avant", "afc", "royal", "krc"}


def mots(nom):
    m = [x for x in slug(nom).split("-") if x]
    return set(x for x in m if x not in VIDES and not x.isdigit()) or set(m)


def ressemblance(a, b):
    A, B = mots(a), mots(b)
    commun = len(A & B) / max(1, min(len(A), len(B)))
    reserve = lambda n: bool(set(slug(n).split("-")) & {"ii", "b", "2", "jong", "u21", "u23"})
    malus = .5 if reserve(a) != reserve(b) else 0
    return max(commun, difflib.SequenceMatcher(None, "".join(sorted(A)), "".join(sorted(B))).ratio()) - malus


def af(chemin):
    rep = get(AF + chemin, {"x-apisports-key": AF_CLE}, pause=.3)
    if rep is None:
        raise RuntimeError("API-Football ne répond pas")
    if rep.get("errors"):
        raise RuntimeError("API-Football refuse : " + json.dumps(rep["errors"], ensure_ascii=False))
    return rep.get("response") or []


def rapprocher(matchs, fixtures):
    """Associe les matchs d'API-Football aux nôtres : mêmes équipes (noms proches), puis date la plus proche."""
    nos = sorted({m[c]["nom"] for m in matchs.values() for c in ("dom", "ext")})
    leurs = sorted({f["teams"][c]["name"] for f in fixtures for c in ("home", "away")})
    paires = sorted(((ressemblance(a, b), a, b) for a in nos for b in leurs), reverse=True)
    alias, pris = {}, set()
    for s, a, b in paires:
        if s < .6:
            break
        if b not in alias and a not in pris:
            alias[b] = a
            pris.add(a)
    perdus = [b for b in leurs if b not in alias]
    if perdus:
        print("  équipes non reconnues :", ", ".join(perdus))
    for f in fixtures:
        dom, ext = alias.get(f["teams"]["home"]["name"]), alias.get(f["teams"]["away"]["name"])
        cands = [m for m in matchs.values() if m["dom"]["nom"] == dom and m["ext"]["nom"] == ext
                 and m.get("af") in (None, f["fixture"]["id"])]
        if not dom or not ext or not cands:
            continue
        d = datetime.fromisoformat(f["fixture"]["date"])
        m = min(cands, key=lambda m: abs((datetime.fromisoformat(m["date"]) - d).total_seconds()) if m["date"] else 1e12)
        m["af"] = f["fixture"]["id"]
        appliquer_fixture(m, f)


def appliquer_fixture(m, f):
    s = f["fixture"]["status"]["short"]
    m["date"] = datetime.fromisoformat(f["fixture"]["date"]).astimezone(timezone.utc).isoformat()
    m["st"] = ("fini" if s in ("FT", "AET", "PEN", "AWD", "WO") else "encours" if s in ("1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT", "SUSP")
               else "reporte" if s in ("PST", "TBD") else "annule" if s in ("CANC", "ABD") else "avenir")
    m["sd"], m["se"] = f["goals"]["home"], f["goals"]["away"]
    if f["fixture"].get("venue", {}).get("name"):
        m["stade"] = f["fixture"]["venue"]["name"]


def feuille_af(f):
    """Passe la réponse d'API-Football au format de l'appli."""
    home = f["teams"]["home"]["id"]
    out = {"maj": MAINTENANT.isoformat(timespec="minutes"), "source": "API-Football", "arbitre": f["fixture"].get("referee"), "evts": []}
    for l in f.get("lineups") or []:
        cote = "dom" if l["team"]["id"] == home else "ext"
        js = []
        for tit, cle in ((True, "startXI"), (False, "substitutes")):
            for x in l.get(cle) or []:
                p = x["player"]
                js.append({"id": f"af-{p['id']}" if p.get("id") else "nom-" + slug(p["name"]), "num": p.get("number"), "nom": p["name"],
                           "poste": {"G": "GB", "D": "DEF", "M": "MIL", "F": "ATT"}.get(p.get("pos") or "", ""),
                           "grille": p.get("grid"), "tit": tit})
        out[cote] = {"systeme": l.get("formation"), "coach": (l.get("coach") or {}).get("name"), "joueurs": js}
    for e in f.get("events") or []:
        cote = "dom" if e["team"]["id"] == home else "ext"
        t, det = (e.get("type") or "").lower(), (e.get("detail") or "")
        mn = {"min": e["time"]["elapsed"], "plus": e["time"].get("extra"), "cote": cote,
              "joueur": (e.get("player") or {}).get("name"), "autre": (e.get("assist") or {}).get("name")}
        if t == "goal":
            if det == "Missed Penalty":
                continue
            typ = "csc" if det == "Own Goal" else "pen" if det == "Penalty" else "but"
        elif t == "card":
            typ = "rouge" if "Red" in det or det == "Second Yellow card" else "jaune"
        elif t == "subst":
            typ = "chg"          # joueur / autre : l'ordre sortant-entrant est tranché ci-dessous
        else:
            continue
        out["evts"].append({"type": typ, **mn})
    # Selon les championnats, « player » est le sortant ou l'entrant : le joueur encore remplaçant est l'entrant.
    for cote in ("dom", "ext"):
        sur = {j["nom"] for j in out.get(cote, {}).get("joueurs", []) if j["tit"]}
        for e in out["evts"]:
            if e["type"] == "chg" and e["cote"] == cote:
                a, b = e["joueur"], e["autre"]
                entrant, sortant = (b, a) if a in sur else (a, b) if b in sur else (b, a)
                e["joueur"], e["autre"] = entrant, sortant          # joueur = entrant, autre = sortant
                sur.discard(sortant)
                sur.add(entrant)
    return out


def feuilles(tous, rattrapage):
    """Feuilles des matchs du moment (H-1 h 30 à H+4 h), puis celles qui manquent, par paquets de 20 matchs."""
    du_moment, manque = [], []
    for matchs in tous.values():
        for m in matchs.values():
            if not m.get("af") or not m["date"]:
                continue
            h = (MAINTENANT - datetime.fromisoformat(m["date"])).total_seconds() / 3600
            if -1.5 <= h <= 4 or (4 < h <= 30 and m.get("feuille") != "complete"):
                du_moment.append(m)
            elif h > 30 and m["st"] == "fini" and not m.get("feuille"):
                manque.append((h, m["id"], m))
    liste = du_moment + [x[2] for x in sorted(manque)[:rattrapage]]
    ok = 0
    for i in range(0, len(liste), 20):
        lot = {m["af"]: m for m in liste[i:i + 20]}
        for f in af("fixtures?ids=" + "-".join(map(str, lot))):
            m = lot.get(f["fixture"]["id"])
            if not m:
                continue
            appliquer_fixture(m, f)
            d = feuille_af(f)
            if "dom" in d or "ext" in d or d["evts"]:
                chemin = DATA / "feuilles" / (m["id"] + ".json")
                ancien = lire(chemin, {})
                if {k: v for k, v in ancien.items() if k != "maj"} != {k: v for k, v in d.items() if k != "maj"}:
                    ecrire(chemin, d)
                ok += 1
                m["feuille"] = "complete" if m["st"] == "fini" and "dom" in d and "ext" in d else "partielle"
            elif m["st"] == "fini" and (MAINTENANT - datetime.fromisoformat(m["date"])).days > 3:
                m["feuille"] = "absente"          # la source n'a rien : on ne redemande pas sans fin
    print(f"feuilles : {ok} reçues sur {len(liste)} demandées")


def publier(tous, anciens, couv, message):
    comps = []
    for c in COMPS:
        ms = sorted(tous[c[0]].values(), key=lambda m: (m["date"] or "9", m["id"]))
        ecrire(DATA / f"{c[0]}.json", {"matchs": ms})
        comps.append({"id": c[0], "nom": c[1], "pays": c[2], "ordre": c[3], "matchs": len(ms),
                      "feuilles": sum(1 for m in ms if m.get("feuille") in ("complete", "partielle")),
                      "compos": couv.get(c[0], anciens.get(c[0], {}).get("compos"))})
    ecrire(DATA / "index.json", {"saison": SAISON_TSDB, "maj": MAINTENANT.isoformat(timespec="minutes"), "comps": comps,
                                 "sources": ["TheSportsDB"] + (["API-Football"] if AF_CLE else []), "alerte": message})


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--saison", action="store_true")
    p.add_argument("--rattrapage", type=int, default=40)
    p.add_argument("--seulement", default="")
    p.add_argument("--journees", default="", help="ex. 12-16 : seulement ces journées")
    p.add_argument("--si-utile", action="store_true", help="ne fait rien s'il n'y a pas de match proche, sauf toutes les 3 h")
    a = p.parse_args()
    choisis = [c for c in COMPS if not a.seulement or c[0] in a.seulement.split(",")]
    tous, index = {}, lire(DATA / "index.json", {"comps": []})
    anciens = {c["id"]: c for c in index.get("comps", [])}
    for c in COMPS:
        tous[c[0]] = {m["id"]: m for m in lire(DATA / f"{c[0]}.json", {}).get("matchs", [])}
    if a.si_utile:
        proche = any(m["date"] and -4 <= (datetime.fromisoformat(m["date"]) - MAINTENANT).total_seconds() / 3600 <= 1.5
                     for ms in tous.values() for m in ms.values())
        vieux = not index.get("maj") or MAINTENANT - datetime.fromisoformat(index["maj"]) > timedelta(hours=3)
        if not proche and not vieux:
            print("aucun match proche")
            return 0
        if not vieux:       # entre deux passages complets : seulement les championnats qui jouent
            choisis = [c for c in choisis if any(m["date"] and -4 <= (datetime.fromisoformat(m["date"]) - MAINTENANT).total_seconds() / 3600 <= 1.5
                                                 for m in tous[c[0]].values())]
    lus = 0
    for c in choisis:
        bornes =[int(x) for x in a.journees.split("-")] if a.journees else None
        js = range(bornes[0], min(bornes[-1], c[6]) + 1) if bornes else range(1, c[6] + 1) if a.saison or not tous[c[0]] else journees_proches(tous[c[0]], c[6])
        n = calendrier(c, js, tous[c[0]])
        lus += n
        print(c[1], ":", n, "matchs lus sur", len(list(js)), "journées", flush=True)
        publier(tous, anciens, {}, index.get("alerte"))          # enregistré au fur et à mesure
    couv, message = {}, None
    if choisis and not lus:                                      # source muette : le passage doit être signalé en échec
        message = "Calendriers : TheSportsDB n'a renvoyé aucun match."
        print("!!", message)
    if AF_CLE:
        try:
            for c in choisis:
                if not c[5]:
                    continue
                ls = af(f"leagues?id={c[5]}&season={SAISON_AF}")
                cov = (((ls or [{}])[0].get("seasons") or [{}])[0].get("coverage") or {}).get("fixtures") or {}
                couv[c[0]] = bool(cov.get("lineups"))
                sans = any(not m.get("af") for m in tous[c[0]].values())
                if a.saison or sans:
                    rapprocher(tous[c[0]], af(f"fixtures?league={c[5]}&season={SAISON_AF}"))
            feuilles(tous, a.rattrapage)
        except RuntimeError as e:
            message = str(e)
            print("!!", message)
    publier(tous, anciens, couv, message)
    return 1 if message else 0


if __name__ == "__main__":
    sys.exit(main())
