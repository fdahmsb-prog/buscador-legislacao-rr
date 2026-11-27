#!/usr/bin/env python3
"""Gera data/leis/*.json: índice dos arquivos do acervo github.com/ctresb/leis
(texto integral de normas em Markdown, MIT) usado pelo Buscador.
Uso: python3 tools/build_leis_indice.py <clone-do-ctresb-leis> <saida>
O clone pode ser 'git clone --filter=blob:none --sparse --depth 1' (só a árvore)."""
import json, os, subprocess, sys
from collections import defaultdict

PASTAS = {
  "lcp": "federal/leis-complementares", "lei": "federal/leis-ordinarias", "del": "federal/decretos-lei",
  "emc": "federal/emendas-constitucionais", "mpv": "federal/medidas-provisorias", "dec": "federal/decretos",
  "rr-lei": "estaduais/RR/leis-ordinarias", "rr-lcp": "estaduais/RR/leis-complementares",
  "rr-emc": "estaduais/RR/emendas-constitucionais", "rr-ce": "estaduais/RR/constituicao",
  "cfz-cv": "reguladores/confaz/convenios", "cfz-atos": "reguladores/confaz/atos-normativos",
}
repo, saida = sys.argv[1], sys.argv[2]
os.makedirs(saida, exist_ok=True)
resumo = {}
for chave, pasta in PASTAS.items():
    out = subprocess.run(["git", "-C", repo, "ls-tree", "-r", "--name-only", "HEAD:" + pasta], capture_output=True, text=True).stdout
    anos = defaultdict(list)
    for linha in out.splitlines():
        if not linha.endswith(".md") or "/" not in linha: continue
        ano, nome = linha.rsplit("/", 1)
        if not ano.isdigit(): continue
        anos[ano].append(nome[:-3])
    todos = [n for v in anos.values() for n in v]
    pref = os.path.commonprefix(todos) if len(todos) > 1 else ""
    for a in anos: anos[a] = sorted(n[len(pref):] for n in anos[a])
    with open(os.path.join(saida, chave + ".json"), "w", encoding="utf-8") as f:
        json.dump({"pasta": pasta, "pref": pref, "anos": anos}, f, ensure_ascii=False, separators=(",", ":"))
    resumo[chave] = sum(len(v) for v in anos.values())
rev = subprocess.run(["git", "-C", repo, "log", "-1", "--format=%H %cs"], capture_output=True, text=True).stdout.split()
with open(os.path.join(saida, "meta.json"), "w", encoding="utf-8") as f:
    json.dump({"repo": "ctresb/leis", "commit": rev[0] if rev else "", "data": rev[1] if len(rev) > 1 else "", "arquivos": resumo}, f, ensure_ascii=False)
print(resumo)
