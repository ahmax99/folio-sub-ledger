#!/usr/bin/env bash
# check_approval.sh — deterministic check that the repo owner approved a gate.
#
# Usage: check_approval.sh <issue-number>
# Exit 0 = the owner applied the current `agent:approved` label;
# 1 = the label is missing, or someone or something else applied it;
# 2 = misuse, or GitHub could not be read (anomaly — never treat as approval).
set -uo pipefail

label="agent:approved"

anomaly() {
  echo "check_approval.sh: $*" >&2
  exit 2
}

[[ $# -eq 1 && $1 =~ ^[0-9]+$ ]] || anomaly "usage: check_approval.sh <issue-number>"

owner=$(gh repo view --json owner --jq .owner.login) || anomaly "cannot read the repo owner"
[ -n "$owner" ] || anomaly "the repo owner is empty"
events=$(gh api --paginate --slurp "repos/{owner}/{repo}/issues/$1/events") ||
  anomaly "cannot read the events of #$1"

# The last add or remove decides: an approval that was later removed is not one.
# An app acting for the owner keeps the owner as actor, so it is rejected by its app.
verdict=$(jq -r --arg label "$label" --arg owner "$owner" '
  [.[][] | select((.event == "labeled" or .event == "unlabeled") and .label.name == $label)]
  | sort_by(.id) | last
  | if . == null or .event == "unlabeled" then "the label is not set"
    elif .performed_via_github_app != null then "applied through the app \(.performed_via_github_app.slug)"
    elif .actor.login != $owner then "applied by \(.actor.login // "an unknown account"), not \($owner)"
    else "ok" end' <<<"$events") || anomaly "cannot parse the events of #$1"

[ "$verdict" = ok ] && exit 0
echo "check_approval.sh: #$1 is not approved: $verdict" >&2
exit 1
