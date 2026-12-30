---
name: delete-comment
description: Use when the user types `/delete-comment`, or asks to remove, clean up, audit or reduce code comments. Sorts every comment in one area of the code, removes it or moves its content to a test or an ADR, and tightens the comment baseline.
---

# Delete comments

Removes the comments in one area of the code without losing what they protect. The rule behind it is `.claude/rules/conventions.md` **Comments**.

## Scope

Take the path from the arguments. Without one, ask which feature or module to clean. Work on one area per PR, so a reviewer can check each deletion.

If the user asks for a report only, do step 1 and stop.

## 1. Sort

Read every comment in the area with the code it describes. Give each one a type:

- **Tautology**: repeats what the code already shows.
- **Stale**: describes code, a config or a workflow that is gone. Search the whole repo first, docs and rule files included, because a comment can refer to something outside its folder.
- **Excuse**: explains a hack that the code could avoid.
- **Decision record**: gives an important reason that the code does not show.

Skip tool directives, `// See docs/decisions/<file>.md` pointers, generated files and applied migrations (Prisma checksums them).

## 2. Act

- **Tautology or stale**: delete it.
- **Excuse**: fix the hack if the fix is small and inside the area. Otherwise list it with its `path:line` and a suggested issue title, and keep the comment until the user approves the issue. File the issue, then delete the comment.
- **Decision record**: find what holds the decision, in this order.
  1. A test already fails when someone breaks it: delete the comment.
  2. A test can hold it: write the test, see it fail without the behaviour, then delete the comment.
  3. An ADR covers it: replace the comment with a pointer, or delete it if nobody could break the decision at that line.
  4. It passes the ADR test in `docs/decisions/README.md`: draft one `Proposed` ADR per decision, not per comment, and point to it.
  5. None of these: a clearer name or type. If that is not enough, keep the comment and report it.

Never delete a comment about a lock order, a hook order, tenant isolation or personal data on the strength of step 5.

## 3. Check

1. Run `bun run comments:tighten`. It lowers `lint/comment-baseline.json` to the new counts and never raises one.
2. Run `bun run check` and `bun run test`.
3. Read the diff. Apart from hacks you fixed and tests you added, only comments change.

## Report

Give the count per type, the lines removed, the comments you kept and why, and the issues you suggest. Don't commit unless the user asks.
