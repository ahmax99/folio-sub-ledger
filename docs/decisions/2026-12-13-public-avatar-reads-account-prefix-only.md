# Public image reads serve only the account/ avatar prefix

- Status: Accepted
- Proposed: 2026-12-13 by Claude (issue #115)
- Accepted: 2026-12-13 by ahmax99
- Supersedes: none

## Context

`GET /api/v1/images/*` needs no authentication and, before this decision, read any key in `S3_BUCKET_NAME`. CloudFront forwards `/api/v1/*` straight to the API Lambda, so the BFF's path check at `/api/images?path=…` could be skipped. Responses were marked `public, max-age=31536000, immutable`. Upload keys are `account/<epoch-ms>-<filename>`: they carry no `orgId` and can be guessed. Today the bucket holds only profile photos, which are personal data. Exchange CSVs and other client files may later share the bucket.

Three policies were weighed: (a) reads stay public but serve only `account/`; (b) reads need `organization: true`, keys carry the `orgId` and CASL checks the caller's firm; (c) the API issues short-lived signed GET URLs and the proxy route goes away. The `security-reviewer` and `compliance-risk-officer` both recommended (a) now.

## Decision

We will keep image reads unauthenticated and serve only keys under the `account/` prefix.

- The API enforces the scope, not only the BFF. A key outside `account/` returns 404 with an `ErrorBody`, the same as a missing key, never 403.
- Both apps validate the path with the shared `MediaModel` schema from `@shared/config`. An empty path, a `.` or `..` segment, a leading `/` or an encoded character returns 400 with an `ErrorBody`.
- Image responses send `Cache-Control: public, max-age=86400` and `X-Content-Type-Options: nosniff`. The year-long `immutable` is gone, so a deleted photo leaves browser and proxy caches within a day.
- The API serves only raster image types (`image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/avif`) with their own content type. Any other stored type, including `image/svg+xml`, is sent as `application/octet-stream`, so it cannot run script on our origin.
- CloudFront keeps the `/api/images` behaviour on the `no_cache` policy.

Technical reason: avatars render through `<img src>`, so a public read is the simplest shape that works without a cookie-authenticated proxy, and the prefix check closes every other key. Business reason: it removes the open read of the whole bucket today at almost no cost, and leaves the larger design to the moment client files actually arrive.

`account/` is public by design. **No file other than a profile photo is ever stored under `account/`.**

## Consequences

- Easier: one prefix check and one shared schema; no change to uploads, keys or the web's `<img>` usage.
- Harder: an avatar URL is still readable by anyone who holds or guesses it. Avatars are low-sensitivity, so this is accepted.
- **Trigger for a new ADR:** before any non-avatar file (exchange CSV, report, attachment) is stored in this bucket, an ADR must choose (b) or (c) for it and supersede this one. Prefer a separate bucket or prefix with its own authenticated route, so this public route can never reach client files.
- If CloudFront ever caches `/api/images`, its cache policy must include the `path` query string in the cache key. The `no_cache` policy forwards no query string.
- Photo objects are not deleted when a photo is replaced or an account is deleted. That erasure gap is tracked separately (issue #146) and is not changed here.

## Compliance

- `apps/api/src/modules/images/__tests__/image.controller.test.ts`: a key outside `account/` returns 404 without calling S3; invalid paths return 400 with an `ErrorBody`; the `Cache-Control`, `nosniff` and content-type rules hold.
- `apps/web/src/features/media/server/__tests__/image.server.test.ts`: the BFF applies the same path and prefix rules before calling the API.
- Reviewer checklist: any new upload folder, or any new `UploadService.getPresignedUrl` caller, needs a new ADR (see the trigger above).

## Alternatives

- **(b) Organization-scoped reads.** Strongest isolation, but avatars belong to a user who may sit in several firms (`2026-12-05-several-firms-per-user.md`), so a per-firm key needs an ownership rule. It also needs a key migration. Deferred to the trigger above.
- **(c) Signed GET URLs.** Ends the long-lived cache problem, but widens the CSP `img-src` to the S3 origin and turns each URL into a bearer credential that can leak through `Referer` and logs. Deferred to the trigger above.

## Sources

- Issue #115; refactor issue #127 (image route validation).
- `infra/modules/cloudfront/main.tf` (`no_cache` policy on `/api/images`).
