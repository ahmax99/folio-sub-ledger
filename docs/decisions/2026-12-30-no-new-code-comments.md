# Code carries no new comments

- Status: Proposed
- Proposed: 2026-12-30 by Claude, at the owner's request
- Accepted:
- Supersedes: none

## Context

Agents write most of this code, and they copy what they read. A comment that repeats the code costs reading time, a stale one misleads, and one that excuses a hack spreads the hack. On 2026-12-30 we sorted the 479 comments in `apps/` and `shared/`: about 35 repeated the code, 16 excused a workaround, 9 were stale, and the rest recorded a reason, a rule or how to use something. The previous rule asked for short comments that explain why.

## Decision

We will write no new code comments in `apps/` and `shared/`. A reason goes in a name, a type, a test or an ADR. A hack becomes a fix or an issue. The approach is Matt Pocock's, with a ratchet: existing comments stay until someone removes them area by area, and the allowed number per file only goes down.

We differ from the source in one point. A one-line pointer to an ADR is allowed, because most existing comments protect something a reader can break from that line, such as a lock order or a hook order.

## Consequences

- Easier: less text to read and keep correct, and no comment for an agent to hide a hack behind.
- Harder: a small reason that fits no name, type or test ends up only in the commit message. An author who needs one must find a better place first.
- This overrides the advice on interface comments in _A Philosophy of Software Design_, which `principles.md` followed.
- A renamed or split file needs its baseline entry moved by hand.

## Compliance

- `folio/no-new-comments` in `lint/folio-plugin.js`, an error in `vp check`, compares each TS and JS file with `lint/comment-baseline.json`. `bun run comments:tighten` lowers the baseline and never raises it.
- `correctness-reviewer` checks SQL, CSS, Dockerfiles and any raised baseline number.

## Alternatives

- **Keep comments that explain why.** This was the rule. Rejected by the owner.
- **Delete every comment now.** Rejected: many are the only record of a lock order, a hook order or a privacy rule.
- **Review only, no lint rule.** Rejected: the previous rule had no check, and tautologies still got in.

## Sources

- https://x.com/mattpocockuk/status/2123798388227403983 (read 2026-12-30).
