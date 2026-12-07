"""Réveille le serveur privé (Supabase gratuit : pause si trop peu de demandes sur 7 jours). Lit js/config.js, ne touche à aucun avis."""
import json, pathlib, re, sys, time, urllib.error, urllib.request


def reglages(texte):
    v = {k: (re.search(rf"^\s*{k}:\s*'([^']*)'", texte, re.M) or [None, ""])[1].strip() for k in ("url", "cle")}
    return v["url"].rstrip("/"), v["cle"]


def reveiller(url, cle, essais=3, attente=10):
    """(réussi, message)"""
    for i in range(essais):
        try:
            r = urllib.request.Request(url + "/rest/v1/rpc/reveil", data=b"{}", method="POST", headers={"apikey": cle, "Content-Type": "application/json", "Accept": "application/json"})
            with urllib.request.urlopen(r, timeout=30) as s:
                return True, f"Serveur éveillé ({json.loads(s.read())})."
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return False, "Fonction « reveil » absente : relance serveur/1-base.sql dans Supabase."
            if err.code in (401, 403):
                return False, "Clé publique refusée : vérifie js/config.js."
            msg = f"Réponse {err.code}."
        except Exception as err:
            msg = f"Pas de réponse ({type(err).__name__})."
        if i + 1 < essais:
            time.sleep(attente)
    return False, msg + " Projet peut-être en pause : supabase.com > ton projet > Resume project."


if __name__ == "__main__":
    u, c = reglages((pathlib.Path(__file__).parent.parent / "js" / "config.js").read_text(encoding="utf-8"))
    if not u or not c:
        print("Pas de serveur privé réglé : rien à réveiller."); sys.exit(0)
    if not c.startswith("sb_publishable_"):
        print("Par sécurité, seule une clé « sb_publishable_ » est acceptée dans js/config.js."); sys.exit(1)
    ok, m = reveiller(u, c)
    print(("" if ok else "::warning::") + m)   # avertissement visible dans l'onglet Actions, sans bloquer les calendriers
