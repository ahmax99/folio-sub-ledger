# Profile photo keys are scoped to the member row, and the API deletes them when they stop being used

- Status: Accepted
- Proposed: 2026-12-13 by planner (issue #146)
- Accepted: 2026-12-13 by Ahmad Danish (owner)
- Supersedes: none

## Context

Issue #146: profile photos stay in S3 after a photo is replaced or a member row is deleted, and under `docs/decisions/2026-12-13-public-avatar-reads-account-prefix-only.md` an old photo stays publicly readable by anyone holding its URL. Profile photos are personal data, so this weakens erasure.

Deleting the previous object on replace opens a hole in today's design. Upload keys are `account/<epoch-ms>-<filename>`, not tied to anyone, and `UserModel.updateUserBody` accepts any string as `imagePath`. A member could set their `imagePath` to a colleague's key, then replace it, and the API would delete the colleague's photo.

After issue #109 (`docs/decisions/2026-12-05-several-firms-per-user.md`) one person has one `users` row per firm, each with its own `imagePath`.

## Decision

We will scope every new profile photo key to the `users` row it belongs to and have the API delete a photo object when its row stops using it.

- Presigned upload keys are `account/<users.id>/<epoch-ms>-<sanitized filename>`, with the caller's row id in the active firm. The key stays under the public `account/` prefix, so the read path is unchanged.
- `PUT /users/me` and `PUT /users/:id` accept a new `imagePath` only if it is a valid `MediaModel.imagePath` (checked by Zod at the boundary) and starts with `account/<target row id>/` (checked in `UserService`, which knows the row). Anything else is 400.
- The API deletes an object only if it is the row's stored `imagePath` and is either under that row's prefix or a legacy flat key (`account/<digits>-<name>`, written before this decision). It never deletes any other key.
- Deletion happens after the database transaction commits, on: replacing a photo; and every deletion of a `users` row (admin removal, leaving a firm, deleting the last firm, and the organization delete that removes every member row).
- Deletion is best effort. A failed S3 delete is reported to Sentry (`catchAsyncError`) and does not fail the request. The bucket is versioned, so a delete adds a delete marker and the previous version expires 30 days later (`noncurrent_version_expiration` on `s3_uploads` in `infra/main.tf`).
- The API Lambda role gets `s3:DeleteObject` on `account/*` of the uploads bucket only.

Technical reason: tying the key to the row makes "whose photo is this" a string-prefix check the service can make without a lookup, so delete-on-replace cannot be turned against another member. Business reason: closes the erasure gap the compliance review found, at the cost of one IAM statement and no new infrastructure.

## Consequences

- Easier: erasure of a member's photo is automatic; the data inventory can state a bounded retention (deleted at once, gone from S3 within 30 days, out of caches within a day).
- Harder: a failed delete leaves an orphan object that only a Sentry event records. No sweep job cleans orphans; add one if Sentry shows failures.
- Legacy flat keys are deleted when their row replaces or removes them. If someone already pointed their `imagePath` at another member's legacy key before this change, that object is deleted too. Accepted: the window is short and the key had to be guessed.
- A `users` row must never copy another row's `imagePath` (for example when #109 adds a person to a second firm), or deleting one row would remove a photo the other still shows.
- Replacing the same photo twice at once can leave one orphan (both requests read the same previous key). Accepted as a rare, harmless leak.

## Compliance

- `apps/api/src/modules/users/__tests__/user.controller.test.ts`: the presigned key is under `account/<row id>/`; an `imagePath` outside the target row's prefix returns 400 and calls no S3 delete; a replace deletes exactly the previous key; a failed delete still returns 200 and reaches `captureError`.
- `apps/api/src/modules/users/__tests__/membership.test.ts`: each row-deletion path deletes the removed rows' photos and nothing else.
- Reviewer checklist: any new code path that deletes a `users` row, or sets `imagePath`, goes through the same helpers.

## Alternatives

- **Look up ownership in a table of uploads.** Precise, but a new table, migration and RLS policy for what a key prefix already says.
- **Never delete legacy flat keys; clean them up with a one-off script.** Safer against the pre-existing spoofing case, but leaves today's photos undeletable until someone runs the script.
- **Delete inside the transaction.** S3 is not transactional: a rollback after a delete would lose a photo the row still points to.

## Sources

- Issue #146; `docs/decisions/2026-12-13-public-avatar-reads-account-prefix-only.md`; `docs/decisions/2026-12-05-several-firms-per-user.md`.
- S3 behaviour on versioned buckets (DeleteObject without a version id adds a delete marker): AWS S3 user guide, "Deleting object versions" (not re-verified for this ADR).
