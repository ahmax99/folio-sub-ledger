# Jurisdiction fixes the tax treatment of fees; the firm chooses only the journal treatment

- Status: Accepted
- Proposed: 2026-12-20 by accounting-domain-expert
- Accepted: 2026-12-20 by Ahmad Danish (owner, accepted in the sprint-planner session)
- Supersedes: none

## Context

The roadmap asks for the default fee policy before R2. Folio's domain rules make fee treatment one firm-level flag: post fees to 6110, or net them against proceeds and basis. That mixes a tax rule (how a fee changes the taxable gain) with an accounting choice (where it appears in the books).

This ADR depends on `2026-12-20-mvp-jurisdiction-us-federal.md` and `2026-12-20-lot-pool-scope-per-account.md`.

Options considered: **split them**, with tax fixed by jurisdiction and journals a firm setting; **one firm flag** for both, as today; or **always post fees as an expense**.

## Decision

We will fix the **tax treatment by jurisdiction** and offer **firm settings for journal treatment only**. This narrows the current flag.

**Tax treatment, US:**

1. **Acquisition fee** (buying with cash): added to the lot's basis.
2. **Disposal fee** (selling for cash): reduces proceeds.
3. **Digital asset swapped for another:** the whole fee reduces proceeds of the asset given up. None goes to the new lot's basis.
4. **Fee paid in a digital asset:** the fee units are also a disposal at fair value, drawn FIFO from the account that paid. Their value is then treated under 1, 2, 3 or 5.
5. **Network fee on a transfer between own wallets:** the fee units are a disposal at fair value. The value is **not** added to the moved lots' basis and **not** deducted; it is listed as "transfer fees" for the preparer. Gas on failed transactions is treated the same way.

When one transaction pays a fee and moves the same asset, the fee units are drawn first. A fee with no known fair value is flagged for review, never valued at zero.

**Journal treatment, two firm settings:**

- **Acquisition fees:** `capitalize` (default) adds them to book basis; `expense` posts them to 6110. Capitalizing is common US GAAP practice outside specialised industries, so `expense` is for a firm that has a reason.
- **Disposal fees, including swaps:** `expense` (default) posts them to 6110; `net` deducts them from proceeds.

Transfer fees always post to 6110. Every entry records the settings used, and a change applies to later entries only. Journals are R8; only the stored data matters now.

**Technical reason.** Storing gross amounts and fees separately lets every treatment be computed from one record.

**Business reason.** A client's taxable gain must not depend on which firm prepares it.

### Worked examples

**Purchase.** Buy 0.5 BTC at $60,000 with a $45.00 fee. Tax basis, and book basis by default: **$30,045.00**. Under `expense`, book basis is $30,000.00 and 6110 is $45.00.

**Sale.** Sell 0.6 BTC for $34,350.00, basis $26,230.00, fee $24.05. Tax gain 34,325.95 − 26,230.00 = **$8,095.95**. The default journal shows $8,120.00 in 4210 and $24.05 in 6110, the same net effect.

**Transfer.** Send 0.40000 BTC, receive 0.39972, at $57,250; the lot cost is $42,180 per BTC.

- Fee units: 0.00028 × 57,250 = $16.03 proceeds; 0.00028 × 42,180 = $11.81 basis; gain **$4.22**.
- Moved basis: 0.39972 × 42,180 = $16,860.19. Check: 16,860.19 + 11.81 = 16,872.00 = 0.4 × 42,180.

**Swap with gas in another asset.** Swap 2,000 USDC (basis $2,000.00) for 100 TKN worth $2,000.00, paying 0.003 ETH gas at $3,000; the ETH cost $1,900.

- ETH: 9.00 − 5.70 = **$3.30** gain.
- USDC: 1,991.00 − 2,000.00 = **$9.00** loss.
- TKN: basis $2,000.00. Net result −$5.70, the cost of the ETH spent.

## Consequences

- Data model: a fee is its own record: amount, asset, paying account, fair value with price source and time, its event, and its role (`acquisition`, `disposal`, `transfer`, `failed`).
- Data model: lots store price paid and acquisition fee separately; disposals store gross proceeds and disposal fee separately.
- Harder: every Ethereum transaction the client pays for creates a small disposal and needs an ETH price. Reports may group these but must allow drill-down.
- Harder: under `expense`, book and tax basis differ by the acquisition fee. Reports say which one they show.
- Must happen if Accepted: the domain rules change. Tax gain uses proceeds net of fees, so the $8,120.00 example is the book gain.
- Pending law could leave gains on small fees untaxed: see "Pending law" in `2026-12-20-mvp-jurisdiction-us-federal.md`. As introduced, and if no exclusion applies, the $3.30 gain on the $9.00 fee would go, and the $4.22 gain on the $16.03 fee would stay.

## Compliance

- Golden cases from the examples: 30,045.00; 8,095.95; 4.22; 3.30 and −9.00.
- The import story tests that fee amount and asset are kept as imported, and that a missing fee price is flagged.
- A test asserts that changing a journal setting changes no tax gain.
- `accounting-domain-expert` flags a spec that stores only net amounts or makes tax fee treatment a setting.

## Owner must confirm

- **Tax professional:** rule 5. The IRS says these costs are not digital asset transaction costs, which supports keeping them out of basis, but it does not address basis directly.
- **Tax professional:** drawing fee units first is our tie-break, not a published rule.
- **Tax professional:** when an exchange withholds its fee in the asset bought for cash, we give the full cash cost to the net units received.
- **Business:** the journal defaults: capitalize acquisition fees, expense disposal fees, set per firm.

## Alternatives

- **One firm flag.** Rejected: one flag value would report a wrong taxable gain.
- **Always expense.** Rejected: wrong for tax, and for acquisition fees it goes against common GAAP practice.
- **Add transfer fees to basis.** Used by some preparers. Rejected: IRS guidance points the other way.

## Sources

Settled:

- Treas. Reg. §1.1001-7(b)(1)(ii): paying for services with digital assets is a disposal. §1.1001-7(b)(2)(ii)(A) and §1.1012-1(h)(2)(ii)(B): swap fees go to the disposal. §1.1012-1(h)(2)(ii)(C): cascading fees.
- IRC §67(h) (formerly (g); Pub. L. 119-21 §70110): no miscellaneous itemized deductions for individuals, with no end date.

Guidance, not binding authority:

- [IRS digital asset FAQs](https://www.irs.gov/individuals/international-taxpayers/frequently-asked-questions-on-digital-asset-transactions): 53 (transfer costs are not digital asset transaction costs), 72 (swap fees), 81 (own transfers are non-taxable except for digital assets used or withheld as fees).
- Books: ASU 2023-08 (ASC 350-60) is silent on acquisition costs. Deloitte, PwC and Grant Thornton guidance generally points to capitalizing under ASC 350-30-30-1.

Our reading, not settled: no basis increase under rule 5, the draw order, and fees withheld on cash purchases.
