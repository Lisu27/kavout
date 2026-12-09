#!/usr/bin/env python3
"""Garde-fous PreToolUse de Kavout (cf. CLAUDE.md « Règles de travail »).

- Base = production, sans sauvegarde : toute écriture (apply_migration, execute_sql modifiant,
  `supabase db push`, `db query` modifiant, `psql`) demande confirmation.
- La fonction Edge serveur/kavout.ts est redéployée à la main par l'utilisateur : tout
  déploiement par un agent est refusé, toute modification du fichier demande confirmation.
Les lectures (SELECT, `db dump`, `db query` en lecture, `--local`) passent sans question.
C'est une aide, pas une barrière : une commande déguisée peut passer. La vraie protection est dans les droits Supabase et les règles écrites.
"""
import json
import re
import sys

WRITE_SQL = re.compile(
    r"\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|comment\s+on|merge|upsert|vacuum|reindex|"
    r"do|call|copy|lock|analyze|refresh|nextval|setval|set_config|reveil|pg_terminate_backend|pg_cancel_backend|"
    r"demander_synchro|demande_synchro_faite)\b|\bpousser\s*\(",
    re.IGNORECASE,
)
# Début d'une commande : début de la chaîne ou après ; & | ( — pas après un saut de ligne, pour ne pas réagir
# à un message de commit. Préfixes admis : VAR=x, env, sudo, npx, bunx, timeout N, chemin complet, bash -c.
DEBUT = (r"(?:^|[;&|(]|\b(?:bash|sh|zsh)\s+-c\s+[\"'])\s*(?:\S+=\S+\s+|env\s+|sudo\s+|npx\s+|bunx\s+|timeout\s+\d+\s+)*(?:\S*/)?")
DEPLOIEMENT = re.compile(DEBUT + r"supabase\s+functions\s+deploy\b", re.IGNORECASE)
ECRITURE_CLI = re.compile(
    DEBUT + r"(supabase\s+(?:migration\s+(?:up|repair|down)|secrets\s+(?:set|unset)|db\s+(?:push|reset|query))|psql)\b",
    re.IGNORECASE,
)
TOUCHE_FONCTION = re.compile(r"sed\s+-i|perl\s+-\w*i|\btee\b|\bmv\b|\brm\b|deno\s+fmt|(?<![0-9&])>(?!\s*/dev/null)|git\s+(?:checkout|restore|apply)\b", re.IGNORECASE)
MCP_SENSIBLES = ("merge_branch", "reset_branch", "rebase_branch", "delete_branch", "pause_project", "restore_project")
SANS_ACCORD_EDGE = "La fonction Edge est redéployée à la main par l'utilisateur, jamais par un agent (CLAUDE.md)."
FICHIER_EDGE = "Modification de serveur/kavout.ts : l'utilisateur la redéploie à la main ; le dire dans la PR."


def ecrit_sql(texte: str, brut: bool = False) -> bool:
    """Vrai si ce SQL peut modifier. Commentaires et textes entre quotes sont ignorés (`where cmd = 'UPDATE'` est une lecture)."""
    if not brut:
        texte = re.sub(r"--[^\n]*|/\*.*?\*/", " ", texte, flags=re.DOTALL)
        texte = re.sub(r"'(?:[^']|'')*'", "''", texte)
    return bool(WRITE_SQL.search(texte))


def decider(decision: str, raison: str) -> None:
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": decision,
        "permissionDecisionReason": raison,
    }}))


def ecrit_en_base(cible: str, cmd: str) -> bool:
    """Vrai si cette commande Supabase ou psql peut modifier une base distante."""
    if "--local" in cmd or "--dry-run" in cmd:
        return False
    if cible == "supabase db reset":
        return "--linked" in cmd or "--db-url" in cmd   # sans option : base locale
    if cible == "supabase db query":
        return ecrit_sql(cmd, brut=True) or bool(re.search(r"\s(?:-f|--file)\b", cmd))
    return True   # db push, migration, secrets, psql


def commande(cmd: str) -> None:
    trouve = ECRITURE_CLI.search(cmd)
    if DEPLOIEMENT.search(cmd):
        decider("deny", SANS_ACCORD_EDGE)
    elif "kavout.ts" in cmd and TOUCHE_FONCTION.search(cmd):
        decider("ask", FICHIER_EDGE)
    elif trouve and ecrit_en_base(re.sub(r"\s+", " ", trouve.group(1).lower()), cmd):
        decider("ask", "Écriture possible sur la base de PRODUCTION (sans sauvegarde automatique) : accord explicite, 5 lignes et export avant (CLAUDE.md).")


def main() -> None:
    try:
        data = json.load(sys.stdin)
    except ValueError:
        return
    if not isinstance(data, dict):
        return
    tool = str(data.get("tool_name") or "")
    inp = data.get("tool_input") if isinstance(data.get("tool_input"), dict) else {}
    # Plusieurs bases peuvent être branchées : nommer la cible (projet passé à l'outil, sinon le connecteur).
    cible = inp.get("project_id") or (tool.split("__") + ["", ""])[1]
    if tool.endswith("__deploy_edge_function"):
        decider("deny", SANS_ACCORD_EDGE)
    elif tool.endswith("__apply_migration"):
        decider("ask", f"Migration sur « {cible} » (base de production, sans sauvegarde) : accord explicite, 5 lignes et export avant.")
    elif tool.endswith("__execute_sql") and ecrit_sql(str(inp.get("query") or "")):
        decider("ask", f"SQL modifiant sur « {cible} » (base de production, sans sauvegarde) : accord explicite requis.")
    elif tool.endswith(MCP_SENSIBLES):
        decider("ask", f"Opération sur le projet « {cible} » (production) : accord explicite requis.")
    elif tool in ("Edit", "Write", "MultiEdit") and str(inp.get("file_path") or "").replace("\\", "/").endswith("serveur/kavout.ts"):
        decider("ask", FICHIER_EDGE)
    elif tool == "Bash":
        commande(str(inp.get("command") or ""))


if __name__ == "__main__":
    main()
