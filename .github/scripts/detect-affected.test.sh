#!/bin/bash
# Checks detect-affected.sh against a throwaway repo built from this repo's real
# workspace manifests, so the dependency graph under test is the current one.
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/detect-affected.sh"
repo_root="$(git rev-parse --show-toplevel)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

cd "$work"
git init -q
git config user.name test
git config user.email test@example.invalid
(cd "$repo_root" && tar -cf - package.json apps/*/package.json shared/*/package.json) | tar -xf -
git add -A
git commit -qm base
base="$(git rev-parse HEAD)"

failures=0
check() {
  local path=$1 expected=$2 out
  git checkout -q "$base"
  mkdir -p "$(dirname "$path")"
  echo change >>"$path"
  git add -A
  git commit -qm "change $path"
  out="$(mktemp)"
  GITHUB_OUTPUT="$out" EVENT_NAME=push REF_TYPE=branch BEFORE_SHA="$base" \
    HEAD_SHA="$(git rev-parse HEAD)" bash "$script" >/dev/null
  local actual
  actual="$(sort "$out" | tr '\n' ' ' | sed 's/ $//')"
  rm -f "$out"
  if [[ "$actual" == "$expected" ]]; then
    echo "ok   $path"
  else
    echo "FAIL $path: expected '$expected', got '$actual'"
    failures=$((failures + 1))
  fi
}

check shared/neon/src/x.ts 'backend=true frontend=false infra=false'
check shared/config/src/x.ts 'backend=true frontend=true infra=false'
check apps/api/src/x.ts 'backend=true frontend=false infra=false'
check apps/web/src/x.ts 'backend=false frontend=true infra=false'
check docs/x.md 'backend=false frontend=false infra=false'
check README.md 'backend=false frontend=false infra=false'
check .github/workflows/x.yml 'backend=false frontend=false infra=false'
check infra/main.tf 'backend=false frontend=false infra=true'
check bun.lock 'backend=true frontend=true infra=false'
check package.json 'backend=true frontend=true infra=false'
check tsconfig.json 'backend=true frontend=true infra=false'

[[ $failures -eq 0 ]] || { echo "$failures case(s) failed"; exit 1; }
