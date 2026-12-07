"""Vérifie le robot sans réseau, avec des réponses simulées au format documenté d'API-Football."""
import json, os, sys, tempfile
from datetime import timedelta
from pathlib import Path
DOSSIER = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
os.environ.update(KAVOUT_DATA=str(DOSSIER), API_FOOTBALL_KEY="essai")
sys.path.insert(0, str(Path(__file__).parent)); sys.dont_write_bytecode = True
import actualiser as r
hier = r.MAINTENANT - timedelta(hours=2)
def ev(i, a, b, st="", sd=None, se=None, lid=4401): return {"idEvent": str(i), "idLeague": str(lid), "strHomeTeam": a, "strAwayTeam": b, "strTimestamp": hier.strftime("%Y-%m-%dT%H:%M:%S"), "intRound": "1", "strStatus": st, "intHomeScore": sd, "intAwayScore": se}
P = lambda i, n, pos, g=None: {"player": {"id": i, "name": n, "number": i, "pos": pos, "grid": g}}
def equipe(tid, base): return {"team": {"id": tid}, "formation": "4-3-3", "coach": {"name": "Coach"}, "startXI": [P(base + 1, f"J. Gardien{base}", "G", "1:1")] + [P(base + 2 + k, f"J. Joueur{base + 2 + k}", "DMF"[(k > 3) + (k > 6)], f"{2 + (k > 3) + (k > 6)}:{k + 1 if k < 4 else k - 3 if k < 7 else k - 6}") for k in range(10)], "substitutes": [P(base + 20, f"J. Banc{base}", "M")]}
fix = {"fixture": {"id": 900, "date": hier.isoformat(), "status": {"short": "2H"}, "venue": {"name": "Roudourou"}, "referee": None}, "teams": {"home": {"id": 1, "name": "Guingamp"}, "away": {"id": 2, "name": "Reims"}}, "goals": {"home": 1, "away": 0}}
det = {**fix, "lineups": [equipe(1, 100), equipe(2, 200)], "events": [
    {"time": {"elapsed": 12, "extra": None}, "team": {"id": 1}, "player": {"name": "J. Joueur111"}, "assist": {"name": None}, "type": "Goal", "detail": "Normal Goal"},
    {"time": {"elapsed": 60, "extra": None}, "team": {"id": 1}, "player": {"name": "J. Joueur108"}, "assist": {"name": "J. Banc100"}, "type": "subst", "detail": "Substitution 1"},
    {"time": {"elapsed": 70, "extra": None}, "team": {"id": 2}, "player": {"name": "J. Banc200"}, "assist": {"name": "J. Joueur205"}, "type": "subst", "detail": "Substitution 1"},
    {"time": {"elapsed": 75, "extra": None}, "team": {"id": 2}, "player": {"name": "J. Joueur203"}, "assist": {}, "type": "Goal", "detail": "Missed Penalty"}]}
def faux(url, entetes=None, pause=0):
    if "thesportsdb" in url: return {"events": [ev(1, "Guingamp", "Stade de Reims"), ev(2, "Amiens SC", "Clermont Foot", "FT", "2", "2"), ev(3, "Autre", "Ligue", lid=1)]} if "r=1&" in url and "id=4401" in url else {"events": None}
    if "leagues?" in url: return {"response": [{"seasons": [{"coverage": {"fixtures": {"lineups": True}}}]}], "errors": []}
    if "fixtures?league" in url: return {"response": [fix] if "league=62" in url else [], "errors": []}
    return {"response": [det], "errors": []}
r.get = faux
sys.argv = ["x", "--saison", "--seulement", "l2"]
assert r.main() == 0
ms = {m["id"]: m for m in json.loads((DOSSIER / "l2.json").read_text())["matchs"]}
assert set(ms) == {"l2-guingamp-stade-de-reims", "l2-amiens-sc-clermont-foot"}, set(ms)
g = ms["l2-guingamp-stade-de-reims"]; assert g["af"] == 900 and g["st"] == "encours" and g["sd"] == 1 and g["stade"] == "Roudourou" and g["feuille"] == "partielle", g
f = json.loads((DOSSIER / "feuilles" / "l2-guingamp-stade-de-reims.json").read_text())
assert len(f["dom"]["joueurs"]) == 12 and sum(j["tit"] for j in f["ext"]["joueurs"]) == 11
ch = [e for e in f["evts"] if e["type"] == "chg"]
assert [c["joueur"] for c in ch] == ["J. Banc100", "J. Banc200"] and [c["autre"] for c in ch] == ["J. Joueur108", "J. Joueur205"], ch   # les deux ordres possibles
assert sum(e["type"] in ("but", "pen") for e in f["evts"]) == 1                                                             # penalty manqué ignoré
sys.argv = ["x", "--seulement", "l2"]; assert r.main() == 0                                                                  # 2e passage : pas de doublon
assert len(json.loads((DOSSIER / "l2.json").read_text())["matchs"]) == 2
r.get = lambda u, *a, **k: {"errors": {"token": "clé refusée"}, "response": []} if "api-sports" in u else faux(u)
assert r.main() == 1 and "clé refusée" in json.loads((DOSSIER / "index.json").read_text())["alerte"]
r.get = lambda u, *a, **k: None if "thesportsdb" in u else faux(u)                                                           # source des calendriers muette
assert r.main() == 1 and "aucun match" in json.loads((DOSSIER / "index.json").read_text())["alerte"]
assert len(json.loads((DOSSIER / "l2.json").read_text())["matchs"]) == 2                                                     # les matchs connus sont gardés
r.get = faux; assert r.main() == 0
assert "essai" not in "".join(p.read_text() for p in DOSSIER.rglob("*.json"))                                                # la clé n'est jamais écrite
assert r.ressemblance("Rennes", "Rennes II") < .6 < r.ressemblance("Stade Rennais", "Rennais")
print("robot : tout est bon")

# base de joueurs (sans réseau)
import joueurs as jb
page = """== Players ==
=== Current squad ===
{{Fs start}}
{{Fs player|no=1|nat=FRA|pos=GK|name=[[Marc Dupont (footballer)|Marc Dupont]]}}
{{Fs player|no=9|nat=SEN|pos=FW|name={{sortname|Ali|Ba|dab=footballer, born 2003}}}}
{{Fs player|no=14|nat=XYZ|pos=MF|name=Jean Sanspage}}
{{Fs player|no=20|nat=BEL|pos=DF|name=[[Paul Prete]]|other=on loan at [[Autre]]}}
{{Fs end}}
===Out on loan===
{{Fs player|no=30|nat=FRA|pos=FW|name=[[Parti Ailleurs]]}}
"""
l, an = jb.lire_effectif(page)
assert [j["nom"] for j in l] == ["Marc Dupont", "Ali Ba", "Jean Sanspage"], l                       # prêts exclus
assert l[0]["_page"] == "Marc Dupont (footballer)" and l[1]["_page"] == "Ali Ba (footballer, born 2003)" and "_page" not in l[2]
assert l[0]["nat"] == "France" and l[1]["nat"] == "Sénégal" and l[2]["nat"] == "XYZ" and l[1]["poste"] == "ATT" and l[0]["num"] == 1
assert jb.proches(set(jb.mots("Brest")), jb.mots("Stade Brestois 29")) == 1 and jb.proches(set(jb.mots("Rennes")), jb.mots("Stade Rennais FC")) == 1
assert jb.proches(set(jb.mots("Lens")), jb.mots("Lyon")) == 0
j15 = "".join(f"{{{{Feff joueur|num={i}|prénom=P{i}|nom=N{i}|pos=D|an=2001|nat=Sénégal|nolink=oui}}}}\n" for i in range(1, 15))
assert jb.lire_feff("{{Feff début|titre=Effectif de la saison 2026-2027}}\n" + j15, 2026)[0][0] == {"num": 1, "nom": "P1 N1", "poste": "DEF", "nat": "Sénégal", "ne": 2001}
assert jb.lire_feff("{{Feff début|saison=2025-2026}}\n" + j15, 2026) is None                       # effectif de la saison passée : refusé
assert jb.lire_feff("{{Feff début|maj=11 octobre 2026}}\n" + j15, 2026) and not jb.lire_feff("{{Feff début|maj=3 mars 2026}}\n" + j15, 2026)
assert jb.fichier("http://commons.wikimedia.org/wiki/Special:FilePath/Jean%20Dupont%202024.jpg") == "Jean Dupont 2024.jpg" and jb.fichier("http://x/a.pdf") is None
print("base de joueurs : tout est bon")
