#!/usr/bin/env bash
# run_approval_fixtures.sh — prove check_approval.sh accepts only the owner's own label.
# A fake `gh` serves each fixture, so no network or login is needed.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -r "$tmp"' EXIT
status=0

cat >"$tmp/gh" <<'GH'
#!/usr/bin/env bash
case "$1" in
  repo) echo owner ;;
  api) cat "$FIXTURE" ;;
esac
GH
chmod +x "$tmp/gh"

expect() {
  local want="$1" name="$2" issue="${3-1}" got
  FIXTURE="$here/fixtures/$name" PATH="$tmp:$PATH" "$here/check_approval.sh" "$issue" >/dev/null 2>&1
  got=$?
  if [ "$got" -eq "$want" ]; then
    echo "ok   exit $got  $name"
  else
    echo "FAIL want $want got $got  $name"
    status=1
  fi
}

expect 0 approval-owner.json
expect 0 approval-owner-reapplied.json
expect 1 approval-none.json
expect 1 approval-removed.json
expect 1 approval-agent.json
expect 1 approval-agent-after-owner.json
expect 1 approval-owner-via-app.json
expect 2 approval-malformed.json
expect 2 approval-does-not-exist.json
expect 2 approval-owner.json not-a-number
exit $status
