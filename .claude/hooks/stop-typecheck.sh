#!/bin/sh
# Stop hook: blocks the turn from ending if TypeScript errors are found.
# Runs `bun run check-types` (`tsc --noEmit` per package; unchanged packages
# replay from the Vite Task cache). Any non-zero exit blocks, not only `error TS`,
# so a check that could not run never passes. Needs `@shared/*` built (`bun run build`).
# A stop already continued by this hook (`stop_hook_active`) is let through, so it never loops.

input=$(cat)
printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true' && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

output=$(bun run check-types 2>&1) && exit 0
# Exit 2 is what makes Claude Code block the stop; it reads the reason from stderr.
{
  echo "$output" | grep -E 'error|Error' | head -20
  echo 'TYPE CHECK FAILED — fix before stopping'
} >&2
exit 2
