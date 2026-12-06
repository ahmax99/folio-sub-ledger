// Reads context text from stdin and prints the SessionStart hook JSON envelope
// that Claude Code expects. Replaces a `jq -n` call so the hook needs only `bun`.

import { text } from 'node:stream/consumers'

const ctx = await text(process.stdin)

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext: ctx
    }
  })
)
