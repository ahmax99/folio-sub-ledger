# Lots pool per asset and per account inside a portfolio

- Status: Accepted
- Proposed: 2026-12-20 by accounting-domain-expert
- Accepted: 2026-12-20 by Ahmad Danish (owner, accepted in the sprint-planner session)
- Supersedes: none

## Context

A disposal consumes lots from a pool. The roadmap leaves open whether that pool is the whole portfolio or one wallet or account. `2026-12-18-portfolio-is-one-reporting-entity.md` (Accepted) allows either. Under `2026-12-20-mvp-jurisdiction-us-federal.md`, US rules apply: since 2025-01-01, lots are relieved within one wallet or account.

Options considered: **per asset, per account**; **per asset across the portfolio** ("universal"); or **a firm setting** that chooses.

## Decision

We will pool lots **per asset, per account**, and consume them FIFO inside each pool.

**Account.** A place that holds units for the client, in exactly one portfolio:

- **Exchange account:** one customer account at one exchange.
- **On-chain account:** one wallet, with **one or more addresses, all in one pool**. The firm states which addresses belong to one wallet. Moving units between them moves no lots; only the network fee counts.
- If the firm does not know, each address becomes its own account marked **"wallet grouping not confirmed"**, shown on every gains report. Regrouping later is a reversal and re-posting.
- A **source** (a CSV file, a chain import) is how data arrives. It is not a pool.

**FIFO order** is the original acquisition time, not the arrival time in the account. Equal times are ordered by a stable lot id.

**FIFO is only the legal default.** A lot identification or standing order the client gave, or a broker that offers only one method, overrides it. The MVP would compute a wrong gain there, so Folio asks for every account:

- **Other method used:** Folio imports the account but computes no gains for it, and says why. Units it sends elsewhere arrive as `missing_basis` until the firm enters their basis.
- **Not known:** Folio computes FIFO and marks the results "FIFO not confirmed".

**Transfers between accounts.** A matched transfer takes lots FIFO from the sender and opens them in the receiver with the original acquisition time and unit cost. It is not a disposal. Fees follow `2026-12-20-fee-treatment.md`.

**Shortfall.** Quantity an account cannot cover is `missing_basis`. Folio never borrows from another account.

**Opening lots.** Folio computes disposals from a `books_start_date` per portfolio, no earlier than **2025-01-01**. Earlier history arrives as opening lots with account, quantity, original acquisition time, cost and evidence.

- Each account and asset records how basis was assigned: `safe_harbor_specific_unit`, `safe_harbor_global`, `traced_per_account` or `unknown`.
- Folio records an allocation the client made. It never makes or suggests one. A client who described a global method before 2025 may still be completing it; opening lots wait until it is complete.
- Opening quantity is compared with the actual balance and any gap shown. Units without evidence are `missing_basis`.

**Technical reason.** With the account on every lot, a later jurisdiction can pool upwards. The reverse would need evidence nobody kept.

**Business reason.** A universal pool gives US clients gains that break the rules.

### Worked example

Exchange account X holds 1.0 ETH bought 2024-02-10 at $2,400. Wallet W holds 1.0 ETH bought 2025-03-05 at $1,900. Fees are left out.

1. **2026-05-20, sell 0.5 from W at $3,000.** 1,500.00 − 950.00 = **$550.00** gain. A universal pool would use X's lot: 1,500.00 − 1,200.00 = $300.00.
2. **2026-06-01, move 0.4 from X to W.** No gain. W holds 0.4 at $2,400 and 0.5 at $1,900.
3. **2026-06-15, sell 0.6 from W at $3,100.** Basis 0.4 × 2,400 + 0.2 × 1,900 = $1,340.00. Gain 1,860.00 − 1,340.00 = **$520.00**.

Left: X $1,440.00 and W $570.00. Check: 4,300.00 − 950.00 − 1,340.00 = 2,010.00. If W now sells 1.0, then 0.3 has basis and 0.7 is `missing_basis`, though X still holds 0.6.

**Two addresses, one wallet.** Address A holds 1.0 ETH bought 2025-02-01 at $1,000; address B holds 1.0 bought 2025-06-01 at $2,000. Selling 1.0 from B at $3,000 uses A's lot: gain **$2,000.00**. Treated as two accounts, it would show $1,000.00.

## Consequences

- Data model: `accounts` with child addresses, a grouping status and a lot-method answer. An address belongs to one account in a firm.
- Data model: lots carry account, asset, original acquisition time, time received, quantity, cost, and the parent lot or opening evidence.
- Harder: an unmatched transfer leaves one account long and another short.
- Harder: late data can change earlier draws, which are reversed and re-posted. What happens after a year is filed is still open.
- Harder: a Form 1099-DA can differ from a correct Folio result, because a broker without the client's acquisition information must treat transferred-in units as bought on arrival.
- Pending law could add basis adjustments: see "Pending law" in `2026-12-20-mvp-jurisdiction-us-federal.md`. Check it when the lots story starts.

## Compliance

- Golden cases from the example: gains 550.00, 520.00 and 2,000.00; remaining basis 2,010.00; 0.7 `missing_basis`.
- Tests: a matched transfer keeps total basis, acquisition times and quantity (before fee); an account on another method returns no gains; both "not confirmed" marks reach the report; a start date before 2025-01-01 fails; an opening gap is shown, not plugged.
- `correctness-reviewer` rejects a lot query without one `account_id`, except read-only totals.

## Owner must confirm

- **Tax professional:** what "one wallet" means in practice, for example one seed phrase used in two apps, or several accounts in one app.
- **Tax professional:** the position for clients with no safe-harbor allocation.
- **Business:** no gains for accounts on another lot method, and no pre-2025 disposals.

## Alternatives

- **Per portfolio.** Common US practice before 2025, and closer to UK pooling. Rejected: wrong for US disposals from 2025.
- **Firm setting.** Rejected: pool scope is a tax rule.

## Sources

Settled:

- Treas. Reg. §1.1012-1(j)(1) (not broker-held) and (j)(3)(i) (broker-held): FIFO by acquisition date, ignoring transfer-in date. (j)(3)(ii): identification to the broker.
- Treas. Reg. §1.6045-1(a)(25)(i)–(iv): an asset at an address generated by a wallet is held in that wallet. §1.6045-1(d)(2)(ii)(B): broker ordering of transferred-in units.
- [IRS digital asset FAQs](https://www.irs.gov/individuals/international-taxpayers/frequently-asked-questions-on-digital-asset-transactions) 86, 87 and 89 (not binding authority).
- [Rev. Proc. 2024-28](https://www.irs.gov/pub/irs-drop/rp-24-28.pdf). Specific-unit, §5.02(4): due before the earlier of the first sale, disposition or transfer of that asset type from 2025, and the 2025 return's due date with extensions. Global, §5.02(5): method described before 2025-01-01, allocation completed before the later of those two dates.
- [Notice 2025-7](https://www.irs.gov/pub/irs-drop/n-25-07.pdf), extended by [Notice 2026-20](https://www.irs.gov/pub/irs-drop/n-26-20.pdf): own-books identification for broker-held units through 2026-12-31. No relief is known for 2027.

Our reading, not settled: keeping unconfirmed addresses apart, and tracing per account where no allocation was made.
