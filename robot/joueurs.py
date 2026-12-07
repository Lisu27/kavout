#!/usr/bin/env python3
"""Base de joueurs de Kavout : effectifs de tous les clubs suivis, lus sur Wikipédia (licence CC BY-SA 4.0),
complétés par Wikidata (CC0) quand le joueur a sa page : année de naissance, taille, pied.

Écrit data/joueurs.json. Lancé chaque lundi par le robot GitHub ; à la main : python3 robot/joueurs.py
Un club dont la page n'est pas sûre ou pas à jour est laissé de côté plutôt que de risquer un mauvais effectif.
"""
import json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from datetime import date
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
COMPS = ["l1", "l2", "l3", "n1a", "n1b", "n1c", "be1", "be2", "nl1", "nl2", "pt1", "pt2", "pt3", "ch1", "ch2"]
PAYS = {"l": ("France", "French"), "n": ("France", "French"), "b": ("Belgium", "Belgian"), "nl": ("Netherlands", "Dutch"), "p": ("Portugal", "Portuguese"), "c": ("Switzerland", "Swiss")}
POSTES = {"GK": "GB", "DF": "DEF", "MF": "MIL", "FW": "ATT"}
VIDES = {"fc", "ac", "as", "sc", "us", "club", "football", "foot", "de", "du", "la", "le", "les", "sa", "cs", "es", "sv", "cd", "ud", "sad", "fk", "kv", "krc", "kaa", "rfc", "k", "r"}
AGENT = "Kavout/1.1 (outil interne de recrutement ; effectifs de football)"
NATIONS = {  # codes FIFA → nom en français ; un code inconnu est gardé tel quel
    "FRA": "France", "BEL": "Belgique", "NED": "Pays-Bas", "POR": "Portugal", "SUI": "Suisse", "GER": "Allemagne", "ESP": "Espagne", "ITA": "Italie", "ENG": "Angleterre",
    "SCO": "Écosse", "WAL": "Pays de Galles", "NIR": "Irlande du Nord", "IRL": "Irlande", "LUX": "Luxembourg", "AUT": "Autriche", "DEN": "Danemark", "SWE": "Suède", "NOR": "Norvège",
    "FIN": "Finlande", "ISL": "Islande", "POL": "Pologne", "CZE": "Tchéquie", "SVK": "Slovaquie", "HUN": "Hongrie", "ROU": "Roumanie", "BUL": "Bulgarie", "GRE": "Grèce",
    "CRO": "Croatie", "SRB": "Serbie", "SVN": "Slovénie", "BIH": "Bosnie-Herzégovine", "MNE": "Monténégro", "MKD": "Macédoine du Nord", "ALB": "Albanie", "KVX": "Kosovo",
    "TUR": "Turquie", "UKR": "Ukraine", "RUS": "Russie", "BLR": "Biélorussie", "GEO": "Géorgie", "ARM": "Arménie", "AZE": "Azerbaïdjan", "ISR": "Israël", "CYP": "Chypre",
    "MLT": "Malte", "LTU": "Lituanie", "LVA": "Lettonie", "EST": "Estonie", "MDA": "Moldavie", "AND": "Andorre", "MON": "Monaco", "SMR": "Saint-Marin", "LIE": "Liechtenstein",
    "FRO": "Îles Féroé", "GIB": "Gibraltar", "MAR": "Maroc", "ALG": "Algérie", "TUN": "Tunisie", "EGY": "Égypte", "LBY": "Libye", "SEN": "Sénégal", "MLI": "Mali",
    "CIV": "Côte d'Ivoire", "CMR": "Cameroun", "GHA": "Ghana", "NGA": "Nigeria", "GUI": "Guinée", "GNB": "Guinée-Bissau", "EQG": "Guinée équatoriale", "BFA": "Burkina Faso",
    "BEN": "Bénin", "TOG": "Togo", "NIG": "Niger", "MTN": "Mauritanie", "GAM": "Gambie", "SLE": "Sierra Leone", "LBR": "Liberia", "CPV": "Cap-Vert", "GAB": "Gabon",
    "CGO": "Congo", "COD": "RD Congo", "CTA": "Centrafrique", "CHA": "Tchad", "ANG": "Angola", "MOZ": "Mozambique", "RSA": "Afrique du Sud", "ZAM": "Zambie", "ZIM": "Zimbabwe",
    "KEN": "Kenya", "TAN": "Tanzanie", "UGA": "Ouganda", "ETH": "Éthiopie", "SUD": "Soudan", "MAD": "Madagascar", "COM": "Comores", "MRI": "Maurice", "BDI": "Burundi",
    "RWA": "Rwanda", "STP": "Sao Tomé-et-Principe", "BRA": "Brésil", "ARG": "Argentine", "URU": "Uruguay", "PAR": "Paraguay", "CHI": "Chili", "COL": "Colombie",
    "VEN": "Venezuela", "ECU": "Équateur", "PER": "Pérou", "BOL": "Bolivie", "MEX": "Mexique", "USA": "États-Unis", "CAN": "Canada", "CRC": "Costa Rica", "PAN": "Panama",
    "HON": "Honduras", "JAM": "Jamaïque", "HAI": "Haïti", "CUW": "Curaçao", "SUR": "Suriname", "ARU": "Aruba", "GLP": "Guadeloupe", "MTQ": "Martinique", "GUF": "Guyane",
    "TRI": "Trinité-et-Tobago", "JPN": "Japon", "KOR": "Corée du Sud", "CHN": "Chine", "AUS": "Australie", "NZL": "Nouvelle-Zélande", "IRN": "Iran", "IRQ": "Irak",
    "KSA": "Arabie saoudite", "QAT": "Qatar", "UAE": "Émirats arabes unis", "SYR": "Syrie", "LIB": "Liban", "JOR": "Jordanie", "PLE": "Palestine", "IDN": "Indonésie",
    "THA": "Thaïlande", "VIE": "Viêt Nam", "PHI": "Philippines", "IND": "Inde", "UZB": "Ouzbékistan", "KAZ": "Kazakhstan", "NCL": "Nouvelle-Calédonie", "TAH": "Tahiti",
    "REU": "La Réunion", "MYT": "Mayotte", "DOM": "République dominicaine", "SLV": "Salvador", "GUA": "Guatemala", "CUB": "Cuba", "GRN": "Grenade", "MSR": "Montserrat",
}
CACHE = Path(os.environ["KAVOUT_CACHE"]) if os.environ.get("KAVOUT_CACHE") else None


def mots(t):
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return [x for x in re.split(r"[^a-z0-9]+", t) if x and x not in VIDES]


def proches(voulu, titre):
    """Nombre de mots du club retrouvés dans le titre (Brest ↔ Brestois, PSV ↔ PSV Eindhoven)."""
    def pres(v, t):
        if v == t or (min(len(v), len(t)) >= 4 and (t.startswith(v) or v.startswith(t))):
            return True
        n = next((i for i, (x, y) in enumerate(zip(v, t)) if x != y), min(len(v), len(t)))
        return n >= 4 and n >= .6 * min(len(v), len(t))          # Rennes ↔ Rennais
    return sum(1 for v in voulu if any(pres(v, t) for t in titre))


def appel(url, data=None, accept="application/json"):
    cle = None
    if CACHE:
        import hashlib
        cle = CACHE / (hashlib.sha1((url + (data or "")).encode()).hexdigest() + ".json")
        if cle.exists():
            return json.loads(cle.read_text())
    for essai in range(5):
        try:
            r = urllib.request.Request(url, data=data.encode() if data else None, headers={"User-Agent": AGENT, "Accept": accept})
            d = json.load(urllib.request.urlopen(r, timeout=60))
            time.sleep(1)
            if cle:
                cle.write_text(json.dumps(d))
            return d
        except urllib.error.HTTPError as e:
            time.sleep(int(e.headers.get("Retry-After") or 10 * (essai + 1)) + 2)
        except (OSError, ValueError):
            time.sleep(10)
    return {}


def wiki(**k):
    k.update(format="json", formatversion=2, maxlag=5)
    return appel("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(k)).get("query", {})


def frwiki(**k):
    k.update(format="json", formatversion=2, maxlag=5)
    return appel("https://fr.wikipedia.org/w/api.php?" + urllib.parse.urlencode(k)).get("query", {})


def contenu(api, titre):
    p = (api(action="query", prop="revisions", rvprop="content|timestamp", rvslots="main", titles=titre, redirects=1).get("pages") or [{}])[0]
    r = (p.get("revisions") or [{}])[0]
    return p.get("title", titre), r.get("timestamp", "")[:10], (r.get("slots") or {}).get("main", {}).get("content", "")


# Wikipédia en français : échelons du football français (groupes et clubs), effectifs au modèle « Feff ».
ECHELONS = {"l3": "troisième", "n1": "quatrième"}
POSTES_FR = {"G": "GB", "D": "DEF", "M": "MIL", "A": "ATT"}
MOIS = {m: i + 1 for i, m in enumerate("janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split())}


def clubs_echelon(niveau, saison):
    """{groupe: [(page, nom affiché, réserve ?)]} lus dans la page de la saison."""
    _, _, t = contenu(frwiki, f"Championnat de France de football de {ECHELONS[niveau]} division {saison}-{saison + 1}")
    out = {}
    blocs = re.split(r"(?m)^===\s*Groupe ([A-Z])\s*===\s*$", t)
    if len(blocs) == 1:
        blocs = ["", "", t]
    for g, b in zip(blocs[1::2], blocs[2::2]):
        tab = b.split("==== Clubs participants ====", 1)[-1].split("|}", 1)[0]
        for rang in re.split(r"(?m)^\|-.*$", tab)[1:]:                 # une ligne du tableau par club : sa première cellule
            ligne = next((x[1:] for x in rang.strip().splitlines() if x.startswith("|") and not x.startswith("|}")), "").split("||")[0]
            m = re.match(r"\[\[([^|\]]+)(?:\|([^\]]+))?\]\]", ligne.strip())
            if m:
                out.setdefault(g, []).append((m[1].strip(), (m[2] or m[1]).strip(), "serve" in ligne))
    return out


def lire_feff(texte, saison):
    """Effectif « Feff » s'il est de la saison en cours : (joueurs, date de mise à jour) ou None."""
    m = re.search(r"\{\{\s*Feff début", texte)
    if not m:
        return None
    fin = texte.find("{{Feff fin", m.end())
    bloc, tete = texte[m.start():fin if fin > 0 else m.start() + 40000], texte[max(0, m.start() - 800):m.start() + 1500]
    tete = tete.split("{{Feff joueur", 1)[0]
    frais = re.search(rf"{saison}\s*[-–/]\s*{saison + 1}", tete)
    d = re.search(r"maj\s*=\s*(?:(\d{1,2})(?:er)?\s+)?([a-zéû]+)?\s*(20\d\d)", tete, re.I)
    if d:
        an, mois = int(d[3]), MOIS.get((d[2] or "").lower(), 0)
        frais = frais or an > saison or (an == saison and mois >= 7)
    if not frais:
        return None
    out = []
    for c in re.findall(r"(?s)\{\{\s*Feff joueur\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}", bloc):
        ch, prof, deb = [], 0, 0
        for i, x in enumerate(c):
            if c[i:i + 2] in ("[[", "{{"):
                prof += 1
            elif c[i:i + 2] in ("]]", "}}"):
                prof -= 1
            elif x == "|" and prof <= 0:
                ch.append(c[deb:i]); deb = i + 1
        ch.append(c[deb:])
        v = {k.strip().lower(): x.strip() for k, _, x in (y.partition("=") for y in ch) if _}
        nom = " ".join(filter(None, (propre(v.get("prénom", "")), propre(v.get("nom", "")))))
        if not nom or nom in [j["nom"] for j in out]:
            continue
        n = re.match(r"\d{1,2}$", v.get("num", ""))
        j = {"num": int(n[0]) if n else None, "nom": nom, "poste": POSTES_FR.get(v.get("pos", "").strip().upper()[:1], "")}
        nat = propre(v.get("nat", ""))
        if nat:
            j["nat"] = NATIONS.get(nat.upper(), nat)
        an = re.match(r"(19|20)\d\d$", v.get("an", "").strip())
        if an and 1975 < int(an[0]) < date.today().year - 14:
            j["ne"] = int(an[0])
        if not re.match(r"(?:o|oui|y|yes|1)$", v.get("nolink", "").strip(), re.I):
            j["_page"] = "fr:" + (propre(v.get("lien", "")) or nom)
        out.append(j)
    return (out, d[0] if d else None) if len(out) >= 14 else None


def effectif_fr(page, saison):
    titre, maj, t = contenu(frwiki, page)
    r = lire_feff(t, saison) if t else None
    return {"page": "fr:" + titre, "maj": maj, "date": saison, "joueurs": r[0]} if r else None


def propre(v):
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", v)
    v = re.sub(r"<ref.*?(?:/>|</ref>)|<[^>]+>|'{2,}", "", v, flags=re.S)
    v = re.sub(r"\{\{\s*(?:sortname|sort name)\s*\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", v, flags=re.I)
    return re.sub(r"\s+", " ", re.sub(r"\{\{[^}]*\}\}|[{}\[\]|<>]", "", v)).strip()[:60]


def page_liee(v):
    """Titre de la page du joueur, s'il en a une (lien [[...]] ou modèle sortname avec dab=)."""
    m = re.search(r"\[\[([^|\]#]+)", v)
    if m:
        return m[1].strip()
    m = re.search(r"\{\{\s*sort ?name\s*\|([^|}]*)\|([^|}]*)((?:\|[^}]*)?)\}\}", v, re.I)
    if m and not re.search(r"\|\s*nolink\s*=\s*(?:y|yes|1)", m[3], re.I):
        dab = re.search(r"\|\s*dab\s*=\s*([^|}]*)", m[3])
        t = f"{m[1].strip()} {m[2].strip()}"
        return f"{t} ({dab[1].strip()})" if dab else t
    return None


def lire_effectif(texte):
    """Première liste de joueurs de la page (effectif en cours) ; s'arrête aux prêts, à la réserve et aux anciens."""
    m = re.search(r"(?im)^=+\s*(?:current squad|first[- ]team squad|squad|players|current players|first team|first-team)[^=]*=+\s*$", texte)
    bloc = texte[m.end():] if m else texte
    fin = re.search(r"(?im)^=+.*(?:loan|reserve|youth|former|notable|retired|academy|staff|honours|management|season|under-|b team|ii\b)[^=]*=+\s*$", bloc)
    bloc = bloc[:fin.start()] if fin else bloc
    out = []
    for c in re.findall(r"(?is)\{\{\s*(?:fs player|football squad player)\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}", bloc):
        ch, prof, deb = [], 0, 0          # découpe sur « | » hors liens et modèles
        for i, x in enumerate(c):
            if c[i:i + 2] in ("[[", "{{"):
                prof += 1
            elif c[i:i + 2] in ("]]", "}}"):
                prof -= 1
            elif x == "|" and prof <= 0:
                ch.append(c[deb:i]); deb = i + 1
        ch.append(c[deb:])
        d = {k.strip().lower(): v.strip() for k, _, v in (x.partition("=") for x in ch) if _}
        nom = propre(d.get("name", "")) or " ".join(filter(None, (propre(d.get("first", "")), propre(d.get("last", "")))))
        if nom and not re.search(r"on loan (?:to|at)", d.get("other", ""), re.I) and nom not in [j["nom"] for j in out]:
            n = re.match(r"\d{1,2}$", d.get("no", "").strip())
            nat = propre(d.get("nat", "")).upper()
            j = {"num": int(n[0]) if n else None, "nom": nom, "poste": POSTES.get(d.get("pos", "").strip().upper()[:2], "")}
            if nat:
                j["nat"] = NATIONS.get(nat, nat.title() if len(nat) > 3 else nat)
            p = page_liee(d.get("name", ""))
            if p:
                j["_page"] = p
            out.append(j)
    date_ = re.search(r"(?i)(?:as of|updated)[^\n]{0,20}?\{\{[^}]*?(20\d\d)\D+(\d{1,2})?|as of[^\n]{0,20}?(20\d\d)", bloc[:1500])
    an = next((g for g in (date_.groups() if date_ else ()) if g and g.startswith("20")), None)
    return out, int(an) if an else None


def pays(comp):
    return PAYS[next(k for k in sorted(PAYS, key=len, reverse=True) if comp.startswith(k))]


def trouver_club(club, comp, saison):
    nom_pays, adj = pays(comp)
    voulu = set(mots(club))
    vus = []
    for q in (f"{club} football club {nom_pays}", f"{club} {adj} football"):
        for r in wiki(action="query", list="search", srsearch=q, srlimit=5).get("search", []):
            t = r["title"]
            if t in vus or re.search(r"\d{4}|squads|season|stadium|stadion|estádio|women|féminine|vrouwen|feminino|frauen|list of", t, re.I):
                continue
            if proches(voulu, mots(t)) < max(1, round(len(voulu) * .6)):
                continue
            vus.append(t)
        if vus:
            break
    for t in vus[:3]:
        p = (wiki(action="query", prop="revisions", rvprop="content|timestamp", rvslots="main", titles=t, redirects=1).get("pages") or [{}])[0]
        s = ((p.get("revisions") or [{}])[0].get("slots") or {}).get("main", {}).get("content", "")
        if not re.search(r"(?i)infobox football club", s) or not re.search(rf"(?i){nom_pays}|{adj}", s[:4000]):
            continue
        l, an = lire_effectif(s)
        if len(l) >= 14 and not (an and an < saison):
            return {"page": p["title"], "maj": p["revisions"][0]["timestamp"][:10], "date": an, "joueurs": l}
    return None


def qids(titres):
    """{titre: Qxxx} ; un titre « fr:… » est cherché sur Wikipédia en français."""
    out = {}
    for langue, api in (("en", wiki), ("fr", frwiki)):
        l = sorted({t for t in titres if t.startswith("fr:") == (langue == "fr")})
        for i in range(0, len(l), 50):
            lot = [t[3:] if langue == "fr" else t for t in l[i:i + 50]]
            q = api(action="query", prop="pageprops", ppprop="wikibase_item", titles="|".join(lot), redirects=1)
            renvoi = {x["from"]: x["to"] for x in q.get("normalized", []) + q.get("redirects", [])}
            par_titre = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in q.get("pages", [])}
            for brut, t in zip(l[i:i + 50], lot):
                u = t
                for _ in range(3):
                    u = renvoi.get(u, u)
                if par_titre.get(u):
                    out[brut] = par_titre[u]
    return out


def sparql(ids, corps):
    for i in range(0, len(ids), 200):
        requete = "SELECT * WHERE { VALUES ?p { %s } %s }" % (" ".join("wd:" + x for x in ids[i:i + 200]), corps)
        d = appel("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": requete, "format": "json"}), "application/sparql-results+json")
        yield from d.get("results", {}).get("bindings", [])


def fichier(url):
    """Nom du fichier Wikimedia Commons d'une image Wikidata."""
    f = urllib.parse.unquote(url.rsplit("/", 1)[1])
    return f if re.match(r"^[^/\\?#<>]+\.(?:jpe?g|png|svg|webp|gif)$", f, re.I) else None


def completer(clubs):
    """Wikidata : naissance, taille, pied et photo des joueurs qui ont une page ; logo des clubs qui n'en ont pas."""
    qid = qids({j["_page"] for c in clubs.values() for j in c["joueurs"] if j.get("_page")})
    infos = {}
    for b in sparql(sorted(set(qid.values())), """OPTIONAL { ?p wdt:P569 ?ne } OPTIONAL { ?p p:P2048/psn:P2048/wikibase:quantityAmount ?taille }
          OPTIONAL { ?p wdt:P552 ?pv . ?pv rdfs:label ?pied FILTER(lang(?pied) = "en") }
          OPTIONAL { ?p wdt:P106 ?occ } OPTIONAL { ?p wdt:P18 ?img }"""):
        x = infos.setdefault(b["p"]["value"].rsplit("/", 1)[1], {"occ": set()})
        if "occ" in b:
            x["occ"].add(b["occ"]["value"].rsplit("/", 1)[1])
        if "ne" in b and "an" not in x and re.match(r"\d{4}", b["ne"]["value"]):
            x["an"] = int(b["ne"]["value"][:4])
        if "taille" in b and "taille" not in x:
            t = float(b["taille"]["value"]) * 100
            if 150 <= t <= 215:
                x["taille"] = round(t)
        if "pied" in b and "pied" not in x:
            l = b["pied"]["value"].lower()
            x["pied"] = "Gauche" if "left" in l else "Droit" if "right" in l else "Deux pieds" if "ambi" in l or "both" in l else None
        if "img" in b and "ph" not in x:
            x["ph"] = fichier(b["img"]["value"])
    n = 0
    for c in clubs.values():
        for j in c["joueurs"]:
            x = infos.get(qid.get(j.pop("_page", None), ""), {})
            if x.get("occ") and "Q937857" not in x["occ"]:      # la page liée n'est pas celle d'un footballeur
                continue
            an = x.get("an")
            if j.get("ne") and an and abs(an - j["ne"]) > 1:    # homonyme : ce n'est pas lui
                continue
            if an and 1975 < an < date.today().year - 14:
                j["ne"] = j.get("ne") or an
            for k in ("taille", "pied", "ph"):
                if x.get(k):
                    j[k] = x[k]
            n += "ph" in j
    sans = {c["page"]: k for k, c in clubs.items() if not c.get("logo") and c.get("page")}
    cq = qids(sans)
    for b in sparql(sorted(set(cq.values())), "?p wdt:P154 ?logo"):
        for page, q in cq.items():
            if q == b["p"]["value"].rsplit("/", 1)[1] and not clubs[sans[page]].get("logo"):
                f = fichier(b["logo"]["value"])
                if f:
                    clubs[sans[page]]["logo"] = COMMONS + urllib.parse.quote(f) + "?width=120"
    for k, c in clubs.items():                       # sinon le logo de l'infobox de la page en français (fichiers de Commons)
        if not c.get("logo") and (c.get("page") or "").startswith("fr:"):
            _, _, t = contenu(frwiki, c["page"][3:])
            m = re.search(r"(?im)^\s*\|\s*logo\s*=\s*(?:\[\[)?(?:(?:Fichier|File|Image):)?([^|\]\n]+\.(?:svg|png|jpe?g))", t)
            if m:
                c["logo"] = FR_FICHIER + urllib.parse.quote(m[1].strip()) + "?width=120"
    return n


COMMONS = "https://commons.wikimedia.org/wiki/Special:FilePath/"
FR_FICHIER = "https://fr.wikipedia.org/wiki/Special:FilePath/"     # fichiers de Wikipédia en français (y compris ceux de Commons)
TSDB = "https://www.thesportsdb.com/api/v1/json/" + (os.environ.get("TSDB_KEY") or "123") + "/"
CLAIRS = {"be1", "nl1", "pt1", "pt3", "ch1", "ch2"}     # logos blancs chez TheSportsDB : affichés sur fond sombre
LIGUES_TSDB = {"l1": 4334, "l2": 4401, "l3": 4637, "n1a": 5320, "n1b": 5321, "n1c": 5322, "be1": 4338, "be2": 4623, "nl1": 4337, "nl2": 4641, "pt1": 4344, "pt2": 4662, "pt3": 5216, "ch1": 4675, "ch2": 4713}


def logos_championnats():
    """Logo de chaque championnat, chez TheSportsDB."""
    out = {}
    for c, i in LIGUES_TSDB.items():
        l = (appel(f"{TSDB}lookupleague.php?id={i}").get("leagues") or [{}])[0]
        u = l.get("strBadge") or l.get("strLogo")
        if u and u.startswith("https://"):
            out[c] = u
    return out


def main():
    saison = int(json.loads((DATA / "index.json").read_text(encoding="utf8"))["saison"][:4])
    clubs, rates, tous_logos = {}, [], {}
    for comp in COMPS:
        f = DATA / f"{comp}.json"
        if not f.exists():
            continue
        ms = json.loads(f.read_text(encoding="utf8"))["matchs"]
        logos = {m[k]["nom"]: m[k].get("logo") for m in ms for k in ("dom", "ext")}
        tous_logos.update(logos)
        for club in sorted(logos):
            trouve = trouver_club(club, comp, saison)
            print(comp, club, "→", f"{trouve['page']}, {len(trouve['joueurs'])} joueurs" if trouve else "rien de sûr", flush=True)
            if trouve:
                clubs[club] = {"comp": comp, "logo": logos[club], **trouve}
            else:
                rates.append(f"{comp} {club}")
    # Clubs français sans effectif sûr en anglais : Wikipédia en français.
    for niveau in ECHELONS:
        for g, l in sorted(clubs_echelon(niveau, saison).items()):
            for page, nom, reserve in l:
                deja = [k for k, c in clubs.items() if c["comp"].startswith(niveau) and proches(set(mots(k)), mots(nom) + mots(page)) >= max(1, round(len(set(mots(k))) * .6))]
                cible = [r for r in rates if r.split(" ", 1)[0].startswith(niveau) and proches(set(mots(r.split(" ", 1)[1])), mots(nom) + mots(page)) >= max(1, round(len(set(mots(r.split(" ", 1)[1]))) * .6))]
                if reserve or deja or not cible:
                    continue
                comp, nom = cible[0].split(" ", 1)
                trouve = effectif_fr(page, saison)
                print(comp, nom, "→ (fr)", f"{trouve['page']}, {len(trouve['joueurs'])} joueurs" if trouve else "rien de sûr", flush=True)
                if trouve:
                    clubs[nom] = {"comp": comp, "logo": tous_logos.get(nom), **trouve}
                    rates = [r for r in rates if r != f"{comp} {nom}"]
    for r in rates:                                   # clubs des calendriers sans effectif sûr : choisissables, liste vide
        comp, nom = r.split(" ", 1)
        if nom not in clubs:
            clubs[nom] = {"comp": comp, "logo": tous_logos.get(nom), "page": None, "maj": None, "date": None, "joueurs": []}
    if sum(1 for c in clubs.values() if c["joueurs"]) < 50:
        print("Trop peu de clubs trouvés : base précédente gardée.")
        return 1
    print(completer(clubs), "joueurs avec une photo")
    logos = logos_championnats()
    index = {c["id"]: c for c in json.loads((DATA / "index.json").read_text(encoding="utf8"))["comps"]}
    comps = {c: {"nom": index[c]["nom"] if c in index else c, "logo": logos.get(c), **({"fond": "sombre"} if c in CLAIRS else {})} for c in COMPS if any(x["comp"] == c for x in clubs.values())}
    sortie = {"source": "Wikipédia (CC BY-SA 4.0) et Wikidata (CC0)", "maj": date.today().isoformat(), "comps": comps, "clubs": clubs}
    (DATA / "joueurs.json").write_text(json.dumps(sortie, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    print(len(clubs), "clubs,", sum(len(c["joueurs"]) for c in clubs.values()), "joueurs ; sans effectif sûr :", ", ".join(rates) or "aucun")
    print("logos de club manquants :", sum(1 for c in clubs.values() if not c.get("logo")))


if __name__ == "__main__":
    sys.exit(main())
