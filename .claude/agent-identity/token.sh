#!/usr/bin/env bash
# token.sh — print an installation token for the agents' GitHub App.
#
# Tokens last 1 hour, so one is cached and replaced 10 minutes before it expires.
# Setup and key rotation: docs/runbook.md, "Agent GitHub App".
set -euo pipefail
umask 077

config="${FOLIO_AGENT_CONFIG_DIR:-$HOME/.config/folio-agent}"
cache="${XDG_CACHE_HOME:-$HOME/.cache}/folio-agent/token.json"
api="https://api.github.com"
repo="ahmax99/folio-sub-ledger"

fail() {
  echo "agent-identity: $*" >&2
  exit 1
}

if [ -s "$cache" ]; then
  token=$(jq -r 'select((.expires_at | fromdateiso8601) > now + 600) | .token' "$cache" 2>/dev/null) || token=""
  if [ -n "$token" ]; then
    printf '%s\n' "$token"
    exit 0
  fi
fi

key="$config/private-key.pem"
[ -s "$config/client-id" ] || fail "missing $config/client-id"
[ -s "$key" ] || fail "missing $key"
case "$(stat -c %a "$key" 2>/dev/null || stat -f %Lp "$key")" in
  600 | 400) ;;
  *) fail "$key must be readable only by you (chmod 600)" ;;
esac

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }

now=$(date +%s)
client_id=$(tr -d '[:space:]' <"$config/client-id")
# GitHub allows at most 10 minutes; starting a minute ago absorbs clock drift.
claims=$(jq -nc --arg iss "$client_id" --argjson now "$now" '{iat: ($now - 60), exp: ($now + 540), iss: $iss}')
unsigned="$(printf '{"alg":"RS256","typ":"JWT"}' | b64url).$(printf '%s' "$claims" | b64url)"
signature=$(printf '%s' "$unsigned" | openssl dgst -sha256 -sign "$key" -binary | b64url) || fail "cannot sign with $key"

# The header goes through stdin, so the credential never shows in the process list.
call() {
  printf 'header = "Authorization: Bearer %s"\n' "$unsigned.$signature" |
    curl -fsS --max-time 20 -K - -H 'Accept: application/vnd.github+json' "$@"
}

installation=$(call "$api/repos/$repo/installation" | jq -er .id) || fail "the App is not installed on $repo"
response=$(call -d "$(jq -nc --arg repo "${repo#*/}" '{repositories: [$repo]}')" \
  "$api/app/installations/$installation/access_tokens") || fail "GitHub refused to issue a token"
token=$(jq -er .token <<<"$response") || fail "GitHub returned no token"

mkdir -p "$(dirname "$cache")"
tmp=$(mktemp "$cache.XXXXXX")
jq '{token, expires_at}' <<<"$response" >"$tmp"
mv "$tmp" "$cache"
printf '%s\n' "$token"
