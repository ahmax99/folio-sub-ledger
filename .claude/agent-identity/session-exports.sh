#!/usr/bin/env bash
# session-exports.sh — print the exports that make gh and git act as the App.
# The SessionStart hook adds them to every Bash command of a session.
# Prints nothing when the App is not set up on this machine, or when the owner
# started the session with FOLIO_AGENT_IDENTITY=off.
set -euo pipefail
config="${FOLIO_AGENT_CONFIG_DIR:-$HOME/.config/folio-agent}"
if [ "${FOLIO_AGENT_IDENTITY-}" = off ] || [ ! -s "$config/client-id" ]; then
  exit 0
fi
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

printf 'export PATH=%q:"$PATH"\n' "$here/bin"
printf 'unset GH_TOKEN GITHUB_TOKEN\n'
printf 'export GIT_CONFIG_COUNT=2\n'
# The empty first helper clears the owner's helpers from the git config.
printf 'export GIT_CONFIG_KEY_0=credential.https://github.com.helper GIT_CONFIG_VALUE_0=\n'
printf 'export GIT_CONFIG_KEY_1=credential.https://github.com.helper GIT_CONFIG_VALUE_1=%q\n' "!'$here/git-credential.sh'"
