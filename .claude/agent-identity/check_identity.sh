#!/usr/bin/env bash
# check_identity.sh — exit 0 only when gh acts as a GitHub App installation.
# Only an installation token can list its installation's repositories.
set -euo pipefail

if gh api installation/repositories --jq .total_count >/dev/null; then
  echo "agent-identity: acting as the GitHub App"
  exit 0
fi
echo "agent-identity: not acting as the GitHub App; see docs/runbook.md, \"Agent GitHub App\"" >&2
exit 1
