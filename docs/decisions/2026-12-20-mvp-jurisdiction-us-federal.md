# The MVP supports US federal income tax only, stored per portfolio

- Status: Accepted
- Proposed: 2026-12-20 by accounting-domain-expert
- Accepted: 2026-12-20 by Ahmad Danish (owner, accepted in the sprint-planner session)
- Supersedes: none

## Context

The roadmap asks for the MVP jurisdiction before R2, because it decides how lots pool, which lots a disposal consumes and how fees count. `2026-12-18-portfolio-is-one-reporting-entity.md` (Accepted) already makes jurisdiction, reporting currency, tax-year start and cost-basis method portfolio attributes that must be set before the first lot. This ADR sets their allowed values.

Options considered:

1. **US federal only**, stored per portfolio.
2. **US federal and UK** from the start.
3. **No jurisdiction**: one generic FIFO engine, and the firm judges whether it fits.

The same data gives different gains by country. Buy 1.0 ETH at 1,000, buy 1.0 at 3,000, sell 1.0 at 4,000, then buy 1.0 at 3,800 ten days later (all in one account, one currency, no fees):

- **US, FIFO:** basis 1,000, gain 4,000 − 1,000 = **3,000**.
- **UK, individual:** the purchase within 30 days is matched first, so basis is 3,800 and the gain is 4,000 − 3,800 = **200**. Without the repurchase, the pool average applies: (1,000 + 3,000) ÷ 2 = 2,000, gain **2,000**.

## Decision

We will support **US federal income tax only** in the MVP, and store the jurisdiction on each portfolio.

- **Attributes.** Each portfolio gets `tax_jurisdiction` (country code; MVP accepts only `US`), `reporting_currency` (only `USD`), `tax_year_start` (month and day; `01-01` unless the client has a fiscal year) and `cost_basis_method` (only `FIFO`; the lot ADR covers accounts that used another method).
- **Set by a person.** A portfolio without a jurisdiction cannot receive lots. Folio never assumes `US`: existing portfolios stay unset until someone chooses.
- **Fixed after the first lot.** A change after that is a reversal and re-posting of the whole portfolio, not an edit.
- **Jurisdiction selects the rules.** Lot-pool scope, lot order and the tax treatment of fees follow from the jurisdiction. They are not firm settings.
- **Unsupported clients are refused.** A UK client cannot be set up as `US` "for now"; the product says the jurisdiction is not supported.
- **Out of scope:** state tax, filing forms, dealers and traders who mark to market (IRC §475), and non-US taxpayers.
- **Holding period is in scope.** Every lot draw is marked short-term or long-term, because US rates differ. One disposal can contain both.

**Technical reason.** One rule set keeps the first engine small, and the per-portfolio column lets a second one be added without migrating lots. Lots always record their account (`2026-12-20-lot-pool-scope-per-account.md`), so a later UK rule set can pool upwards from the same records.

**Business reason.** A supported jurisdiction is a promise that the numbers can be defended. A generic FIFO engine would give UK firms wrong gains with no warning.

## Consequences

- Easier: every R2 to R6 acceptance criterion can state one expected number.
- Easier: UK support later is a new rule set and a new allowed value.
- Harder: Folio cannot serve firms with UK or EU clients in the MVP.
- Must happen: the story that creates lots adds the four attributes first, and reports print jurisdiction, method and "not tax advice".
- Must happen: the engine needs a time zone to decide which day, and which tax year, an event near midnight falls in. See "Owner must confirm".

### Pending law

As of December 2026 we found no enacted law that extends the wash-sale rule (IRC §1091) to digital assets. H.R. 10357, the Digital Asset Tax Certainty Act, would. House Ways and Means approved it 38–5 on 2026-09-16; we found no floor vote, and have not read the committee substitute. As introduced, it would change:

- **Lots** (`2026-12-20-lot-pool-scope-per-account.md`): wash-sale rules for disposals after the bill's introduction (reported as 2026-09-14), so retroactively. The engine would need to disallow a loss and add it to the replacement lot's basis.
- **Fees** (`2026-12-20-fee-treatment.md`): no gain or loss on paying network or transaction fees up to $10, with exclusions (for example more than 5,000 transfers a year).
- **This ADR:** an elective year-end mark-to-market for widely traded assets, which FIFO alone cannot support.

We do not design for it now. The lots story must check the bill's status before it starts.

## Compliance

- The lots story adds tests that: creating a lot in a portfolio with no jurisdiction fails; any jurisdiction other than `US` is rejected at the API boundary and by a database constraint; changing an attribute after the first lot fails.
- The gains story adds the example above as a golden case: FIFO gain 3,000.
- `accounting-domain-expert` flags any spec that applies `US` rules by default or makes a tax rule a firm setting.

## Owner must confirm

- **Business:** are the first firms US-only? If a UK firm is a likely first client, this decision changes.
- **Business:** is refusing state tax output acceptable to those firms?
- **Tax professional:** which time zone sets the tax day: the client's local zone (recommended, stored per portfolio) or UTC.
- **Business:** whether to accept fiscal-year clients in the MVP, or calendar years only.

## Alternatives

- **US and UK together.** Fits firms with clients in both. Rejected for the MVP: UK share matching looks 30 days forward, so a gain can change after the disposal, and it doubles the golden cases.
- **No jurisdiction.** Fits no country reliably. Rejected: it hides a tax decision in a default.

## Sources

Settled:

- IRS Notice 2014-21: virtual currency is property for US federal tax.
- IRC §1001 (gain or loss), §1012 (basis is cost), §1222 (long-term means held more than one year).
- UK Taxation of Chargeable Gains Act 1992, s.104 (pooling), s.105 (same day), s.106A (30 days); HMRC Cryptoassets Manual CRYPTO22200 (one s.104 pool per token type).

Pending, not law:

- [H.R. 10357](https://www.congress.gov/bill/119th-congress/house-bill/10357), 119th Congress, checked 2026-12-20 in its introduced text.
