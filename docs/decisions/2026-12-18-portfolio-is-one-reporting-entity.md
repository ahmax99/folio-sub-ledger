# A portfolio is one client reporting entity and one set of books

- Status: Accepted
- Proposed: 2026-12-18 by planner, from spec `docs/specs/2026-12-18-portfolios-api-isolated-per-firm.md` (#155)
- Accepted: 2026-12-18 by Ahmad Danish (owner, accepted in the #155 backlog-runner terminal session)
- Supersedes: none

## Context

Story 2.1 (#155) adds the portfolio, the container every later R2 to R6 feature scopes its data by: sources, imports, lots, transfer matching, reconciliation, gains and reports. Before the first of those stories, the product needs one fixed answer to "what does a portfolio hold, and what may cross it?". R3's transfer matcher and R6's reports cite this answer, so it has to be written down once and not re-argued per story.

Options considered:

1. **One reporting entity, one set of books.** A portfolio holds exactly one client entity (a person, a company, a trust); no accounting computation crosses two portfolios.
2. **One client relationship.** A portfolio holds everything a firm does for one client, which may span several entities (a person and their company).
3. **A free-form grouping.** The firm decides what a portfolio means; computation may span portfolios when the firm links them.

## Decision

We will define a portfolio as **one set of books for exactly one client reporting entity, inside one firm**. It is the outer boundary of all accounting computation.

- **(a) Boundary.** Every lot pool, transfer match, reconciliation and gain calculation stays inside one portfolio. Folio never pools lots, matches transfers, reconciles or computes gains across two portfolios, even when both belong to the same firm. A client with two entities (for example a person and their company, including a US disregarded LLC) is two portfolios; how portfolios map to taxpayers is a later attribute.
- **(b) Movements between portfolios** are never auto-matched and never auto-disposed. Each shows as an unmatched outflow in one portfolio and an unmatched inflow in the other, and a human classifies each side (sale, contribution, loan, non-event).
- **(c) Source ownership.** A source or wallet belongs to exactly one portfolio. Moving one after postings exist happens only by reversal and re-posting, never by re-pointing it.
- **(d) Tax attributes.** Jurisdiction, reporting currency, tax-year start and cost-basis method are attributes of the portfolio and must be set before its first lot. They are out of scope for #155; the story that creates lots must add them first. Firm-wide aggregates read computed results only and never share lots.
- **(e) Identity in outputs.** The portfolio `id` is the only key any record uses to reference a portfolio; `name` is a display label nothing keys on, so a rename changes no lot, disposal, approval or audit link. Every later report or export carries `portfolio.id` together with the portfolio name as of the export.

Whether lots pool per portfolio+asset or per wallet _inside_ a portfolio stays a separate open R2 decision (`docs/product/roadmap.md`, "Decisions needed before an item starts"). Both options sit inside this boundary.

**Technical reason.** A hard boundary keyed by one id gives every later table one scoping column (`portfolio_id`, composite with `org_id`) and keeps matching and gain computation to a bounded, single-entity data set. Cross-entity cases become explicit human classifications instead of special cases in the matcher.

**Business reason.** Tax returns are filed per taxpayer or entity. Pooling lots or auto-matching transfers across two entities would produce gains the client cannot file, and an auditor would reject the work. A clear boundary also prevents importing one client's data into another client's books.

## Consequences

- Easier: R3 and R6 specs cite one definition; every later query scopes by `portfolio_id` inside the firm's RLS scope.
- Easier: renaming a client never touches accounting records, because only the id is referenced.
- Harder: a person and their company need two portfolios and a human classification for every movement between them. That is the intended cost.
- Harder: joint filers and jointly held wallets must be decided before the sources story; accounting review leans to one portfolio per spouse.
- Must happen: the story that creates lots adds the per-portfolio tax attributes (d) and requires them to be set before the first lot; the lot-pool scope and the MVP jurisdiction must be Accepted first.
- Must happen: every report or export schema includes `portfolio.id` and the name as of export (e).

## Compliance

- #155: `portfolio.schema.test.ts` asserts no foreign key in the schema references `portfolios.name`, and `portfolio.controller.test.ts` asserts a rename keeps `id` and `createdAt`.
- Later stories: `correctness-reviewer` rejects any lot, match, reconciliation or gain query that does not filter by one `portfolio_id`, any foreign key to a portfolio that is not `(org_id, portfolio_id)` → `portfolios(org_id, id)`, and any report or export schema without `portfolio.id`.
- `accounting-domain-expert` checks R3 and R6 specs against (a) to (e).

## Alternatives

- **One client relationship (several entities per portfolio).** Rejected: lots and gains would have to be split per entity inside a portfolio, which re-creates the boundary one level down and makes cross-entity pooling one bug away.
- **Free-form grouping with linked portfolios.** Rejected: computation across portfolios would make the boundary optional, and tenant-style scoping of later tables would no longer hold.

## Sources

- `docs/specs/2026-12-18-portfolios-api-isolated-per-firm.md`, Glossary and AC1
- `docs/product/roadmap.md`, R2 story 2.1 and "Decisions needed before an item starts"
