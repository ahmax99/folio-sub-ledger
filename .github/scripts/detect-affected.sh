#!/bin/bash
set -euo pipefail

if [[ -z "${GITHUB_OUTPUT:-}" ]]; then
  echo "❌ Error: GITHUB_OUTPUT is not set" >&2
  exit 1
fi

BACKEND_PACKAGE="api"
FRONTEND_PACKAGE="web"

deploy_both() {
  echo "backend=true" >> "$GITHUB_OUTPUT"
  echo "frontend=true" >> "$GITHUB_OUTPUT"
}

base_usable() {
  [[ -n "${BEFORE_SHA:-}" && ! "$BEFORE_SHA" =~ ^0+$ ]] && git cat-file -e "${BEFORE_SHA}^{commit}" 2>/dev/null
}

SCOPE="${SCOPE:-}"
[[ -z "$SCOPE" ]] && SCOPE='infra-and-apps' # push events carry no scope input
case "$SCOPE" in
  infra-and-apps | infra-only | apps-only) ;;
  *)
    echo "❌ Unknown SCOPE '$SCOPE'" >&2
    exit 1
    ;;
esac

if [[ "${EVENT_NAME:-}" == 'workflow_dispatch' ]]; then
  echo "🚀 workflow_dispatch (scope=${SCOPE})"
  [[ "$SCOPE" == 'apps-only' ]] && echo "infra=false" >> "$GITHUB_OUTPUT" || echo "infra=true" >> "$GITHUB_OUTPUT"
  if [[ "$SCOPE" == 'infra-only' ]]; then
    echo "backend=false" >> "$GITHUB_OUTPUT"
    echo "frontend=false" >> "$GITHUB_OUTPUT"
  else
    deploy_both
  fi
  exit 0
fi

if [[ "${EVENT_NAME:-}" != "push" || "${REF_TYPE:-}" == "tag" ]]; then
  echo "🚀 ${EVENT_NAME:-unknown} on ${REF_TYPE:-unknown}: deploying both apps."
  echo "infra=false" >> "$GITHUB_OUTPUT"
  deploy_both
  exit 0
fi

infra_changed() {
  if ! base_usable; then
    echo "true" # fail safe, same reasoning as deploy_both below
  elif git diff --name-only --no-renames "$BEFORE_SHA" "$HEAD_SHA" -- infra/ | grep -q .; then
    echo "true"
  else
    echo "false"
  fi
}
echo "infra=$(infra_changed)" >> "$GITHUB_OUTPUT"

# Fail safe: no usable base (first push or force-push) => deploy both.
if ! base_usable; then
  echo "⚠️  Base commit '${BEFORE_SHA:-}' unavailable; deploying both apps (fail-safe)."
  deploy_both
  exit 0
fi

echo "🔍 Computing affected packages between $BEFORE_SHA and $HEAD_SHA"
# --no-renames lists a moved file under both paths, so the package it left counts too.
changed="$(git diff --name-only --no-renames "$BEFORE_SHA" "$HEAD_SHA")"

# Any change outside the workspaces and outside this list of files that never reach an
# app image (docs, CI, editor and repo tooling) deploys both apps: unknown means affected.
NOT_APP_INPUTS='^((\.agents|\.claude|\.github|\.vite-hooks|\.vscode|docs|infra)/|[^/]+\.md$|(commitlint\.config\.js|\.editorconfig|\.fallowrc\.json|\.gitattributes|\.gitignore|\.gitleaks\.toml|\.graphifyignore|\.hadolint\.yaml|\.mcp\.json|\.postgres-version|release-please-config\.json|\.release-please-manifest\.json|skills-lock\.json|sonar-project\.properties|\.terraform-version)$)'
root_inputs="$(grep -vE '^(apps|shared)/' <<<"$changed" | grep -vE "$NOT_APP_INPUTS" || true)"
if [[ -n "$root_inputs" ]]; then
  echo "Root build input changed; deploying both apps:"
  echo "$root_inputs"
  deploy_both
  exit 0
fi

# One line per workspace package: name<TAB>dir<TAB>its workspace:* deps.
graph="$(for manifest in apps/*/package.json shared/*/package.json; do
  jq -r --arg dir "$(dirname "$manifest")" '[
    .name, $dir,
    ([.dependencies, .devDependencies, .peerDependencies, .optionalDependencies] | add // {} | to_entries
      | map(select(.value | startswith("workspace:")) | .key) | join(" "))
  ] | @tsv' "$manifest"
done)"

# A package is affected when a file under it changed...
affected=""
while IFS=$'\t' read -r name dir _; do
  if grep -q "^$dir/" <<<"$changed"; then affected+="$name"$'\n'; fi
done <<<"$graph"

# ...or when one of its workspace deps is affected (repeat until nothing is added).
grew=true
while $grew; do
  grew=false
  while IFS=$'\t' read -r name _ deps; do
    grep -qx "$name" <<<"$affected" && continue
    for dep in $deps; do
      if grep -qx "$dep" <<<"$affected"; then
        affected+="$name"$'\n'
        grew=true
        break
      fi
    done
  done <<<"$graph"
done
affected="${affected%$'\n'}"

if [[ -z "$affected" ]]; then
  echo "✅ No affected packages; skipping deployment."
  echo "backend=false" >> "$GITHUB_OUTPUT"
  echo "frontend=false" >> "$GITHUB_OUTPUT"
  exit 0
fi

echo "Affected packages:"
echo "$affected"

if echo "$affected" | grep -qx "$BACKEND_PACKAGE"; then
  echo "backend=true" >> "$GITHUB_OUTPUT"
else
  echo "backend=false" >> "$GITHUB_OUTPUT"
fi

if echo "$affected" | grep -qx "$FRONTEND_PACKAGE"; then
  echo "frontend=true" >> "$GITHUB_OUTPUT"
else
  echo "frontend=false" >> "$GITHUB_OUTPUT"
fi
