#!/usr/bin/env bash
# Prepara uma versão X.Y.Z: atualiza VERSION e o Cargo.toml do painel, confere o CHANGELOG,
# faz o commit "Release vX.Y.Z" e cria a tag anotada. Depois: git push --follow-tags
# e publique a release no GitHub (o script imprime o comando).
#
# Uso: scripts/release.sh 1.2.0
set -euo pipefail
cd "$(dirname "$0")/.."

v="${1:-}"
if ! [[ "$v" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
  echo "uso: $0 X.Y.Z  (versionamento semântico, sem 'v' na frente)" >&2; exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "há alterações não commitadas; commite ou descarte antes de lançar" >&2; exit 1
fi
if git rev-parse -q --verify "refs/tags/v$v" >/dev/null; then
  echo "a tag v$v já existe" >&2; exit 1
fi
cur="$(cat VERSION)"
if [ "$(printf '%s\n%s\n' "$cur" "$v" | sort -V | tail -1)" != "$v" ] || [ "$cur" = "$v" ]; then
  echo "a nova versão ($v) precisa ser maior que a atual ($cur)" >&2; exit 1
fi
if ! grep -q "^## \[$v\] - " CHANGELOG.md; then
  echo "CHANGELOG.md não tem a seção '## [$v] - AAAA-MM-DD'. Mova os itens de [Unreleased] para ela." >&2; exit 1
fi

echo "$v" > VERSION
sed -i -E "0,/^version = \".*\"/s//version = \"$v\"/" panel-rs/Cargo.toml
# mantém o Cargo.lock coerente (só a entrada do próprio painel)
python3 - "$v" <<'PY'
import re, sys
p = "panel-rs/Cargo.lock"; v = sys.argv[1]
s = open(p).read()
s = re.sub(r'(\[\[package\]\]\nname = "pzpanel"\nversion = ")[^"]+(")', lambda m: m.group(1) + v + m.group(2), s, count=1)
open(p, "w").write(s)
PY

git add VERSION panel-rs/Cargo.toml panel-rs/Cargo.lock
git commit -q -m "Release v$v"
notes="$(awk -v v="$v" '$0 ~ "^## \\[" v "\\]" {f=1; next} /^## \[/ {f=0} f' CHANGELOG.md)"
git tag -a --cleanup=verbatim "v$v" -m "v$v" -m "$notes"
echo "Pronto: commit e tag v$v criados."
echo "Envie:     git push --follow-tags"
echo "Release:   gh release create v$v --title v$v --notes-from-tag   (ou pela página Releases do GitHub)"
