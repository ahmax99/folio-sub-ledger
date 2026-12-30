# Changelog

## 1.0.0 (2026-12-30)


### ⚠ BREAKING CHANGES

* **web:** POST setup now takes { name } instead of { firmName }. Deploy the web app and the API together.

### Features

* **agents:** add product-side agents (accounting, PM, UX, AI eval, compliance) and sprint-runner loop ([#15](https://github.com/ahmax99/folio-sub-ledger/issues/15)) ([955346b](https://github.com/ahmax99/folio-sub-ledger/commit/955346b4acbaa77b666a373a1257178d8cbb72fd))
* **api:** portfolios per firm with forced RLS ([#155](https://github.com/ahmax99/folio-sub-ledger/issues/155)) ([#158](https://github.com/ahmax99/folio-sub-ledger/issues/158)) ([8ba3146](https://github.com/ahmax99/folio-sub-ledger/commit/8ba3146f7bb1a6d622b475f696262bf352040686))
* **ci:** write the runtime database credential once on deploy ([#85](https://github.com/ahmax99/folio-sub-ledger/issues/85)) ([19deafd](https://github.com/ahmax99/folio-sub-ledger/commit/19deafdb057a63d1edccbb5b011c6edc91b77167))
* **claude:** design and critique in Figma through the Figma MCP server ([#35](https://github.com/ahmax99/folio-sub-ledger/issues/35)) ([7562fb4](https://github.com/ahmax99/folio-sub-ledger/commit/7562fb4601b1320d798d12b8f553bc8fe734f374))
* **compliance:** add operations needed before real client data ([#190](https://github.com/ahmax99/folio-sub-ledger/issues/190)) ([313943e](https://github.com/ahmax99/folio-sub-ledger/commit/313943ec9efd5c320c853c0db272274e33187e77))
* **design:** move the design workflow from Figma to Penpot ([#61](https://github.com/ahmax99/folio-sub-ledger/issues/61)) ([dfb2913](https://github.com/ahmax99/folio-sub-ledger/commit/dfb29138c55fd67a4d9affccb0118c7188d60937))
* **harness:** add read-only Neon diagnostics to /db-check ([#78](https://github.com/ahmax99/folio-sub-ledger/issues/78)) ([f41d23c](https://github.com/ahmax99/folio-sub-ledger/commit/f41d23c00b2a41b3a6be8c87dabb7c5358ad4ce3))
* **harness:** ban new code comments; bump packages and actions ([#207](https://github.com/ahmax99/folio-sub-ledger/issues/207)) ([b26318b](https://github.com/ahmax99/folio-sub-ledger/commit/b26318b833b9f4f81c4c59f1b0dadb6ac10d2990))
* **harness:** open loop gates only on the owner's approval label ([#191](https://github.com/ahmax99/folio-sub-ledger/issues/191)) ([73d28da](https://github.com/ahmax99/folio-sub-ledger/commit/73d28da13c81b83a5fc7f8c61ba5b929185d9dbe))
* **harness:** record architecture decisions as ADRs ([#68](https://github.com/ahmax99/folio-sub-ledger/issues/68)) ([85851bf](https://github.com/ahmax99/folio-sub-ledger/commit/85851bf7d18499685afd4511d24078f86e8e1ce6))
* **infra:** manage the Neon projects in Terraform ([#80](https://github.com/ahmax99/folio-sub-ledger/issues/80)) ([2508f17](https://github.com/ahmax99/folio-sub-ledger/commit/2508f1754e598ed5bba5e37de9fea9cbd65def97))
* **infra:** stop managing the runtime secret's value in Terraform ([#83](https://github.com/ahmax99/folio-sub-ledger/issues/83)) ([be9a078](https://github.com/ahmax99/folio-sub-ledger/commit/be9a078c622d6ef417c95a3530472742456ca2d9))
* isolate each firm's data with CASL and Postgres RLS ([#56](https://github.com/ahmax99/folio-sub-ledger/issues/56)) ([ecd1115](https://github.com/ahmax99/folio-sub-ledger/commit/ecd11154af191ba27af2feea45f571506144481f))
* keep a lasting record of portfolio renames ([#172](https://github.com/ahmax99/folio-sub-ledger/issues/172)) ([#184](https://github.com/ahmax99/folio-sub-ledger/issues/184)) ([7733b9e](https://github.com/ahmax99/folio-sub-ledger/commit/7733b9ebbdf3a51f4b8a148d70359f0604a9dcd7))
* **members:** add the firm members page at /organization/members ([#96](https://github.com/ahmax99/folio-sub-ledger/issues/96)) ([1d64a88](https://github.com/ahmax99/folio-sub-ledger/commit/1d64a88eafcb4f3c0248ad6a948077ee26b37df1))
* **members:** let Owners change a member's role or remove them ([#110](https://github.com/ahmax99/folio-sub-ledger/issues/110)) ([a6f428d](https://github.com/ahmax99/folio-sub-ledger/commit/a6f428d1c9b1b0300106b299dd57f130b436f2e7))
* **neon:** log the API in as rotating runtime database users ([#79](https://github.com/ahmax99/folio-sub-ledger/issues/79)) ([223a8bc](https://github.com/ahmax99/folio-sub-ledger/commit/223a8bc220775ad0704050c979ec614f3ab7275a))
* **observability:** carry one request id through the BFF, the API and Sentry ([#94](https://github.com/ahmax99/folio-sub-ledger/issues/94)) ([7d4a165](https://github.com/ahmax99/folio-sub-ledger/commit/7d4a1654a98fe8ff5accc804ff68a6e6ef6c6c6a))
* **observability:** report backend 5xx errors to Sentry, scrubbed and tagged ([#92](https://github.com/ahmax99/folio-sub-ledger/issues/92)) ([8df2b56](https://github.com/ahmax99/folio-sub-ledger/commit/8df2b56d0b7cfe89c7d8e6c0b86eaf108971b7e0))
* **observability:** service metrics as CloudWatch EMF, with a dashboard and cost budget ([#99](https://github.com/ahmax99/folio-sub-ledger/issues/99)) ([d8c4366](https://github.com/ahmax99/folio-sub-ledger/commit/d8c43666fac3c41067d5517d5d3d3b29cca7a70b))
* Owner invites a member by email; invitee joins the firm ([#70](https://github.com/ahmax99/folio-sub-ledger/issues/70)) ([#111](https://github.com/ahmax99/folio-sub-ledger/issues/111)) ([1704ec2](https://github.com/ahmax99/folio-sub-ledger/commit/1704ec2786b1b63d604a858688c1dfa6f9f17f7a))
* portfolio creator and form follow-ups ([#160](https://github.com/ahmax99/folio-sub-ledger/issues/160), [#161](https://github.com/ahmax99/folio-sub-ledger/issues/161), [#162](https://github.com/ahmax99/folio-sub-ledger/issues/162), [#163](https://github.com/ahmax99/folio-sub-ledger/issues/163)) ([#166](https://github.com/ahmax99/folio-sub-ledger/issues/166)) ([a3e318f](https://github.com/ahmax99/folio-sub-ledger/commit/a3e318f1f06b7fdd08c1cea7802b3d5a893e90a8))
* several firms per sign-in; delete replaced and removed profile photos ([#149](https://github.com/ahmax99/folio-sub-ledger/issues/149)) ([acc93c3](https://github.com/ahmax99/folio-sub-ledger/commit/acc93c31b68eb540a03d65da59917ae331727787))
* signup creates the firm and its Owner ([#46](https://github.com/ahmax99/folio-sub-ledger/issues/46)) ([36187b8](https://github.com/ahmax99/folio-sub-ledger/commit/36187b8febc253fe41a0dd6a080359b7a31d0b44))
* **web:** add the Folio fold logo, brand masters and web icons ([#67](https://github.com/ahmax99/folio-sub-ledger/issues/67)) ([3911e7c](https://github.com/ahmax99/folio-sub-ledger/commit/3911e7ceb043222e1b2522e62f03dcad054b71de))
* **web:** migrate frontend from Next.js 16 to TanStack Start v1 ([#18](https://github.com/ahmax99/folio-sub-ledger/issues/18)) ([f423af5](https://github.com/ahmax99/folio-sub-ledger/commit/f423af51dbe9d4540a54c2f86eda9a10804c5802))
* **web:** move forms to TanStack Form and data fetching to TanStack Query ([#33](https://github.com/ahmax99/folio-sub-ledger/issues/33)) ([164a3e9](https://github.com/ahmax99/folio-sub-ledger/commit/164a3e9f431170b25e92bdc3f26508853c6db67e))
* **web:** portfolio list and create screen ([#156](https://github.com/ahmax99/folio-sub-ledger/issues/156)) ([#159](https://github.com/ahmax99/folio-sub-ledger/issues/159)) ([ea8fe1b](https://github.com/ahmax99/folio-sub-ledger/commit/ea8fe1b573c9fda30c7bf1f17f5b137bbbb0da6b))
* **web:** portfolio page with the client in view, and rename ([#157](https://github.com/ahmax99/folio-sub-ledger/issues/157)) ([#164](https://github.com/ahmax99/folio-sub-ledger/issues/164)) ([dd7cfac](https://github.com/ahmax99/folio-sub-ledger/commit/dd7cfac8df3ceb2e32b06a95be7cec47be63cc38))
* **web:** swap React's client runtime for TanStack Redact; upgrade all packages ([#31](https://github.com/ahmax99/folio-sub-ledger/issues/31)) ([6b37f14](https://github.com/ahmax99/folio-sub-ledger/commit/6b37f1431f0601784a86eef9410fd1b7d8d420a2))


### Bug Fixes

* **ci:** close the Neon review's high and medium findings ([#87](https://github.com/ahmax99/folio-sub-ledger/issues/87)) ([9f87070](https://github.com/ahmax99/folio-sub-ledger/commit/9f870703c75aba0f498d70b3b4da8d71e078a05d))
* **config:** make the User schema match the API wire shape ([#136](https://github.com/ahmax99/folio-sub-ledger/issues/136)) ([db6665f](https://github.com/ahmax99/folio-sub-ledger/commit/db6665fd973e66c8bec9df25513c631cea1b55d9))
* **web:** align routing, session and auth flow with TanStack conventions ([#59](https://github.com/ahmax99/folio-sub-ledger/issues/59)) ([79c9f34](https://github.com/ahmax99/folio-sub-ledger/commit/79c9f34e647897ec6f95d5684a88f39014254597))
* **web:** bump TanStack Redact to 0.3.1 so loader errors reach the error screen ([#55](https://github.com/ahmax99/folio-sub-ledger/issues/55)) ([ff0fd63](https://github.com/ahmax99/folio-sub-ledger/commit/ff0fd6316f21798be0f3f5c4ed904aaf4a2ef2b4))
* **web:** install bun outside /root so the Lambda user can run it ([#20](https://github.com/ahmax99/folio-sub-ledger/issues/20)) ([f485525](https://github.com/ahmax99/folio-sub-ledger/commit/f4855251590a5cd19ac4f5662fca17afa8542cd1))
* **web:** keep raw error text out of BFF error responses ([#185](https://github.com/ahmax99/folio-sub-ledger/issues/185)) ([#189](https://github.com/ahmax99/folio-sub-ledger/issues/189)) ([7901c30](https://github.com/ahmax99/folio-sub-ledger/commit/7901c3068d6434c91e3c7240923fdb8ba1bee6a3))
* **web:** keep the signed-in header on one line at 375px and focus the firm field on invalid submit ([#47](https://github.com/ahmax99/folio-sub-ledger/issues/47)) ([6237e74](https://github.com/ahmax99/folio-sub-ledger/commit/6237e745083361b1e3fbd46cb5ccc6b02e165658))
* **web:** offline firm switch and failed rename ([#167](https://github.com/ahmax99/folio-sub-ledger/issues/167), [#168](https://github.com/ahmax99/folio-sub-ledger/issues/168)) ([#170](https://github.com/ahmax99/folio-sub-ledger/issues/170)) ([18326b3](https://github.com/ahmax99/folio-sub-ledger/commit/18326b315005d997141e67ee4fc68bdefcf701a7))
* **web:** restore form spacing and give stacked member rows room ([#97](https://github.com/ahmax99/folio-sub-ledger/issues/97)) ([28a13fe](https://github.com/ahmax99/folio-sub-ledger/commit/28a13fe9a9a85699793d88ca81c11f0f092d79b5))
* **web:** run bun with --no-install so Lambda's read-only disk doesn't crash it ([#21](https://github.com/ahmax99/folio-sub-ledger/issues/21)) ([c9a56ca](https://github.com/ahmax99/folio-sub-ledger/commit/c9a56cafb91c5598187557b93e7d6430eef3b050))
* **web:** scope Tailwind's class scan to src so SSR and client CSS match ([#22](https://github.com/ahmax99/folio-sub-ledger/issues/22)) ([a6ceaaa](https://github.com/ahmax99/folio-sub-ledger/commit/a6ceaaa277861754ffc839cc8f834e6a06a4c05d))
