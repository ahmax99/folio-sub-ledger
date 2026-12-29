#!/usr/bin/env bash
# run_tests.sh — prove the agent identity scripts offline.
# Uses a throwaway key and fake curl and gh, so no network or login is needed.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -r "$tmp"' EXIT
status=0

check() {
  local name="$1"
  shift
  if "$@"; then echo "ok   $name"; else
    echo "FAIL $name"
    status=1
  fi
}

export FOLIO_AGENT_CONFIG_DIR="$tmp/config" XDG_CACHE_HOME="$tmp/cache" FAKE="$tmp"
unset FOLIO_AGENT_IDENTITY
key="$tmp/config/private-key.pem"
cache="$tmp/cache/folio-agent/token.json"
mkdir -p "$tmp/config" "$tmp/bin"
openssl genrsa -out "$key" 2048 2>/dev/null
openssl rsa -in "$key" -pubout -out "$tmp/public" 2>/dev/null
chmod 600 "$key"
echo "test-client" >"$tmp/config/client-id"

# Answers as GitHub does, but only when the request carries a correctly signed JWT.
cat >"$tmp/bin/curl" <<'CURL'
#!/usr/bin/env bash
jwt=$(sed -E 's/.*Bearer ([^"]+)".*/\1/')
pad() { local s; s=$(tr '_-' '/+'); while [ $((${#s} % 4)) -ne 0 ]; do s="$s="; done; printf '%s' "$s"; }
printf '%s' "${jwt##*.}" | pad | openssl base64 -d -A >"$FAKE/signature"
printf '%s' "${jwt%.*}" | openssl dgst -sha256 -verify "$FAKE/public" -signature "$FAKE/signature" >/dev/null || exit 22
claims=${jwt#*.}
printf '%s' "${claims%.*}" | pad | openssl base64 -d -A |
  jq -e '.iss == "test-client" and .exp - .iat <= 600' >/dev/null || exit 22
echo call >>"$FAKE/calls"
[ ! -e "$FAKE/down" ] || exit 22
case "${*: -1}" in
  */installation) echo '{"id": 7}' ;;
  */installations/7/access_tokens)
    jq -n '{token: "app-token", expires_at: (now + 3600 | todateiso8601), permissions: {}}' ;;
  *) exit 22 ;;
esac
CURL
cat >"$tmp/bin/gh" <<'GH'
#!/usr/bin/env bash
echo "${GH_TOKEN-owner} $*"
GH
chmod +x "$tmp/bin/curl" "$tmp/bin/gh"
PATH="$tmp/bin:$PATH"

prints() { [ "$("${@:2}" 2>/dev/null)" = "$1" ]; }
fails() { ! "$@" >/dev/null 2>&1; }
calls() { [ "$(wc -l <"$tmp/calls")" -eq "$1" ]; }
private() { [ "$(stat -c %a "$cache" 2>/dev/null || stat -f %Lp "$cache")" = 600 ]; }
expire() { jq '.expires_at = (now + 300 | todateiso8601)' "$cache" >"$tmp/x" && cp "$tmp/x" "$cache"; }
as_session() { bash -c "$("$here/session-exports.sh")"$'\n'"$1"; }
ask_git() { as_session "printf 'protocol=https\nhost=github.com\n\n' | GIT_TERMINAL_PROMPT=0 git credential fill | grep ^password="; }

# Stands in for the owner's own helper, which must never answer.
export GIT_CONFIG_GLOBAL="$tmp/gitconfig" GIT_CONFIG_NOSYSTEM=1
git config --global credential.https://github.com.helper '!echo password=owner-token; echo username=owner; :'

check "a signed request gets a token" prints app-token "$here/token.sh"
check "the token cache is private" private
"$here/token.sh" >/dev/null
check "a fresh token is reused" calls 2
expire
check "a token about to expire is replaced" prints app-token "$here/token.sh"
check "the replacement asked GitHub again" calls 4
check "gh runs as the App in a session" prints "app-token pr list" as_session "gh pr list"
check "git push uses the App's token" prints password=app-token ask_git

touch "$tmp/down"
rm "$cache"
check "no token: gh stops instead of acting as the owner" fails as_session "gh pr list"
check "no token: git stops instead of acting as the owner" fails ask_git
rm "$tmp/down"

chmod 644 "$key"
check "a key other users can read is refused" fails "$here/token.sh"
chmod 600 "$key"
export FOLIO_AGENT_IDENTITY=off
check "the owner can switch it off for a session" prints "" "$here/session-exports.sh"
unset FOLIO_AGENT_IDENTITY
rm "$tmp/config/client-id"
check "nothing changes on a machine without the App" prints "" "$here/session-exports.sh"
exit $status
