#!/usr/bin/env bash
# git-credential.sh — git credential helper that answers with the App's token.
set -euo pipefail
[ "${1-}" = get ] || exit 0
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# `quit` stops git from asking another helper, which would answer as the owner.
token=$("$here/token.sh") || {
  echo "quit=1"
  exit 0
}
printf 'username=x-access-token\npassword=%s\n' "$token"
