# One portfolio per spouse, and a separate one for jointly owned accounts

- Status: Accepted
- Proposed: 2026-12-20 by accounting-domain-expert
- Accepted: 2026-12-20 by Ahmad Danish (owner, accepted in the sprint-planner session)
- Supersedes: none

## Context

`2026-12-18-portfolio-is-one-reporting-entity.md` (Accepted) says a portfolio holds one client reporting entity, an account belongs to exactly one portfolio, and nothing is matched across portfolios. It leaves joint filers and jointly held wallets open and requires an answer before the sources story. A married couple may file one US return, but each spouse still owns their own assets, and some accounts belong to both.

This ADR depends on `2026-12-20-mvp-jurisdiction-us-federal.md` and `2026-12-20-lot-pool-scope-per-account.md`.

Options considered:

1. **One portfolio per spouse, plus one for jointly owned accounts.**
2. **One portfolio for the couple.**
3. **One portfolio per spouse, with each joint account placed in one spouse's portfolio.**
4. **Split ownership:** an account belongs to two portfolios by percentage.

## Decision

We will give **each spouse a portfolio**, and put jointly owned accounts in **a separate joint portfolio for that set of owners**. A couple with no joint accounts has two portfolios.

- **Ownership decides, not filing status.** Filing jointly or separately does not change where an account goes. If the addresses of one wallet have different owners, the wallet becomes one account per owner, each in that owner's portfolio.
- **Joint portfolio.** We treat the co-ownership as the one reporting entity the Accepted ADR requires. It holds only accounts that all its owners own.
- **No split.** Folio reports the joint portfolio's full gains. It does not divide them between owners. The firm adds portfolios together for a joint return, or divides the joint result for separate returns.
- **Movements between these portfolios** follow the Accepted ADR: never auto-matched, never auto-disposed. A person classifies each side. For spouses, the choice is `spousal_transfer`:
  - The outflow removes lots FIFO, with no gain.
  - The inflow opens lots with the original acquisition time and cost, entered from the sending portfolio's export and citing it. No lot is shared between portfolios.
  - Until that basis is entered, the inflow is `missing_basis`.
- **Co-owners who are not spouses** also get a joint portfolio, but `spousal_transfer` is not available to them. A gift or a sale is classified by a person.

Because lots pool per account, this choice does not change the gain on any account. It decides whose books the gain is in, and which transfers need a person.

**Technical reason.** It needs no exception to the portfolio boundary and no fractional lots.

**Business reason.** Couples separate, die, or change filing status. Separate books survive that; a merged set has to be untangled lot by lot.

### Worked example

Ann owns 1.0 ETH bought 2024-02-10 for $2,400.00. On 2026-03-01, at $3,000, she moves it to a wallet she owns with her husband. On 2026-09-01 the joint wallet sells it for $3,100.00. Fees are left out.

- **Ann's portfolio:** 1.0 ETH leaves as `spousal_transfer`. Basis removed $2,400.00, gain **$0.00**.
- **Joint portfolio:** opens 1.0 ETH, acquired 2024-02-10, cost $2,400.00. On sale: 3,100.00 − 2,400.00 = **$700.00** gain, long-term.
- **If booked as a sale instead:** Ann shows 3,000.00 − 2,400.00 = $600.00 in March and the joint portfolio shows $100.00, now short-term. The total is the same, but Ann's $600.00 gain never happened, and $100.00 is in the wrong rate class.

## Consequences

- Data model: portfolios get `ownership_type` (`individual`, `joint` or `entity`), set before the first account is added. Reports print it.
- Data model: an account has exactly one portfolio and no ownership percentage.
- Data model: an opening lot may cite another portfolio's export as evidence. It holds no foreign key to the other portfolio's lots.
- Harder: a couple may need three portfolios and a manual classification for each movement between them.
- Must happen: R3 adds `spousal_transfer` as a human-only classification. The rules engine and the model may not choose it.
- Must happen: adding an account asks who owns it, because moving it later means reversal and re-posting.

## Compliance

- The sources story tests that an account cannot be added before `ownership_type` is set, and that one address cannot be in two portfolios of a firm.
- The classification story uses the worked example as a golden case: gains 0.00 and 700.00, acquisition date 2024-02-10.
- A test asserts that `spousal_transfer` without an approving person is rejected, and that an inflow without entered basis is `missing_basis`.
- `accounting-domain-expert` flags a spec that matches or pools across these portfolios.

## Owner must confirm

- **Business:** that a co-ownership counts as "one client reporting entity" under the Accepted ADR. If not, option 3 is the fallback.
- **Business:** whether up to three portfolios per couple is acceptable, or whether firms mostly serve couples who file jointly and want option 2.
- **Tax professional:** community property. In some states an account in one spouse's name may belong to both. Folio follows the ownership the firm states.
- **Tax professional:** that moving assets into a jointly owned wallet keeps basis and holding period for the whole amount. The spousal rule covers the half that passes; we read the kept half as no transfer at all.
- **Tax professional:** a non-resident alien spouse. The spousal rule does not apply, so the firm must not use `spousal_transfer`.

## Alternatives

- **One portfolio for the couple.** The strongest alternative: transfers between spouses would match automatically, and the total on a joint return is the same. Rejected because it loses who owned each lot, which is needed for separate returns, divorce and a spouse's death.
- **Joint accounts in one spouse's portfolio.** Simplest data. Rejected: it reports one person's books as holding assets that are half someone else's.
- **Split ownership.** Most exact. Rejected for the MVP: it breaks the rule that an account belongs to one portfolio, and every lot would need fractions.

## Sources

Settled:

- IRC §6013: spouses may file one joint return.
- IRC §1041: no gain or loss on transfers between spouses; the recipient takes the giver's basis. §1041(d): not for a non-resident alien spouse.
- IRC §1223(2): the holding period carries over with the basis.
- IRC §1014, including (b)(6) for community property: basis changes at death, so ownership must be known.
- IRC §1015: basis of gifts, for co-owners who are not spouses.

Our reading, not settled: the joint portfolio as one reporting entity, one account per owner when a wallet's addresses have different owners, and the treatment of the half the giver keeps.
