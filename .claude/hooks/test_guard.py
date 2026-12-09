#!/usr/bin/env python3
"""Vérifie guard.py sans réseau : `python3 .claude/hooks/test_guard.py` (ne se lance pas tout seul : pas de CI de tests dans ce dépôt)."""
import json
import subprocess
import sys
from pathlib import Path

GARDE = Path(__file__).with_name("guard.py")
MCP = "mcp__connecteur__"


def decision(tool: str, **entree) -> str:
    sortie = subprocess.run([sys.executable, "-I", str(GARDE)], input=json.dumps({"tool_name": tool, "tool_input": entree}),
                            capture_output=True, text=True, check=True).stdout
    return json.loads(sortie)["hookSpecificOutput"]["permissionDecision"] if sortie.strip() else "libre"


CAS = [
    # (résultat attendu, outil, entrée)
    ("libre", MCP + "execute_sql", {"query": "select count(*) from public.recs where type = 'liste'"}),
    ("libre", MCP + "execute_sql", {"query": "select updated_at from t"}),
    ("ask", MCP + "execute_sql", {"query": "insert into public.recs values (1)"}),
    ("ask", MCP + "execute_sql", {"query": "select public.pousser('[]')"}),
    ("ask", MCP + "execute_sql", {"query": "SELECT public.demander_synchro()"}),
    ("ask", MCP + "apply_migration", {"name": "x", "query": "select 1"}),
    ("deny", MCP + "deploy_edge_function", {"name": "kavout"}),
    ("ask", MCP + "merge_branch", {}),
    ("libre", MCP + "list_tables", {}),
    ("ask", "Edit", {"file_path": "/a/b/serveur/kavout.ts"}),
    ("ask", "Write", {"file_path": "serveur/kavout.ts"}),
    ("libre", "Edit", {"file_path": "/a/b/serveur/1-base.sql"}),
    ("libre", "Edit", {"file_path": "/a/b/js/app.js"}),
    ("ask", "Bash", {"command": "supabase db push"}),
    ("ask", "Bash", {"command": "cd x && supabase  db push --linked"}),
    ("libre", "Bash", {"command": "supabase db push --dry-run"}),
    ("ask", "Bash", {"command": "supabase migration repair 2026 --status applied"}),
    ("ask", "Bash", {"command": "supabase secrets set BSD_KEY=x"}),
    ("ask", "Bash", {"command": "psql \"$URL\" -c 'select 1'"}),
    ("libre", "Bash", {"command": "supabase db dump --linked -f ../sauvegardes/essai.sql"}),
    ("libre", "Bash", {"command": "supabase db reset"}),
    ("ask", "Bash", {"command": "supabase db reset --linked"}),
    ("libre", "Bash", {"command": "supabase db query --linked 'select 1'"}),
    ("ask", "Bash", {"command": "supabase db query --linked 'delete from public.recs'"}),
    ("ask", "Bash", {"command": "supabase db query --linked -f serveur/1-base.sql"}),
    ("libre", "Bash", {"command": "supabase db query --local -f serveur/3-verifier.sql"}),
    ("deny", "Bash", {"command": "supabase functions deploy kavout"}),
    ("deny", "Bash", {"command": "git status && npx supabase functions deploy kavout --project-ref x"}),
    ("libre", "Bash", {"command": "git commit -m \"doc: supabase functions deploy et supabase db push\""}),
    ("ask", "Bash", {"command": "sed -i '' 's/a/b/' serveur/kavout.ts"}),
    ("libre", "Bash", {"command": "cat serveur/kavout.ts"}),
    ("libre", "Bash", {"command": "deno check serveur/kavout.ts 2>&1"}),
    ("libre", "Bash", {"command": "python3 robot/test_robot.py"}),
    # Revue : messages multi-lignes, préfixes, SQL déguisé, entrées inattendues.
    ("libre", "Bash", {"command": "git commit -m \"$(cat <<'EOF'\ntitre\nsupabase functions deploy kavout\nEOF\n)\""}),
    ("deny", "Bash", {"command": "SUPABASE_ACCESS_TOKEN=x supabase functions deploy kavout"}),
    ("deny", "Bash", {"command": "env supabase functions deploy kavout"}),
    ("deny", "Bash", {"command": "timeout 5 supabase functions deploy kavout"}),
    ("deny", "Bash", {"command": "/opt/homebrew/bin/supabase functions deploy kavout"}),
    ("deny", "Bash", {"command": "bash -c \"supabase functions deploy kavout\""}),
    ("ask", MCP + "execute_sql", {"query": "select setval('prive.suite', 1)"}),
    ("ask", MCP + "execute_sql", {"query": "do $$ begin perform 1; end $$"}),
    ("ask", MCP + "execute_sql", {"query": "select public.reveil()"}),
    ("libre", MCP + "execute_sql", {"query": "select * from pg_policies where cmd = 'UPDATE' -- insert"}),
    ("libre", MCP + "execute_sql", {"query": "select pg_get_functiondef('public.pousser(jsonb)'::regprocedure)"}),
    ("libre", MCP + "execute_sql", {"query": "select proname from pg_proc where proname = 'pousser'"}),
    ("libre", MCP + "execute_sql", {"query": None}),
    ("libre", "Bash", {"command": "deno check serveur/kavout.ts > /dev/null"}),
    ("ask", "Bash", {"command": "deno fmt serveur/kavout.ts"}),
]

if __name__ == "__main__":
    echecs = []
    for attendu, outil, entree in CAS:
        obtenu = decision(outil, **entree)
        if obtenu != attendu:
            echecs.append(f"{outil} {entree} : attendu {attendu}, obtenu {obtenu}")
    # Une entrée illisible ne doit jamais bloquer le travail.
    vide = subprocess.run([sys.executable, "-I", str(GARDE)], input="pas du json", capture_output=True, text=True)
    if vide.returncode != 0 or vide.stdout.strip():
        echecs.append("entrée illisible : le garde-fou aurait dû se taire")
    for brut in ("[]", "null", '{"tool_name": null, "tool_input": []}'):
        autre = subprocess.run([sys.executable, "-I", str(GARDE)], input=brut, capture_output=True, text=True)
        if autre.returncode != 0 or autre.stdout.strip():
            echecs.append(f"entrée inattendue {brut} : le garde-fou aurait dû se taire")
    if echecs:
        sys.exit("ÉCHEC\n" + "\n".join(echecs))
    print(f"guard.py : {len(CAS) + 4} cas vérifiés")
