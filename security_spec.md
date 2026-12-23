# Obsidian Arcade — Security Specification

## 1. Data Invariants
1. **PII Isolation**: User email addresses exist exclusively in `/users/{userId}` and can only be read by `userId == request.auth.uid` or a verified admin. Public `/scores/{scoreId}` documents never include email addresses.
2. **Owner Integrity**: Every user-owned document (`users`, `scores`, `researchReports`, `studioAssets`) must bind `userId` or `ownerId` strictly to `request.auth.uid` on create and keep it immutable on update.
3. **Admin Boundary**: Only verified admins (`request.auth.token.email_verified == true` and either `/admins/{uid}` exists or email equals `earningmoony@gmail.com`) may mutate `/games/{gameId}` or `/portalSettings/{settingId}`.
4. **Strict Keys & Size Bounds**: Every write validates allowed keys via `hasAll` / `hasOnly` on create and `diff().affectedKeys().hasOnly(...)` on update, with explicit `.size()` checks on every string.
5. **Server Timestamps**: `createdAt` on create and `updatedAt` on update must equal `request.time`.
6. **ID Hardening**: Single-document operations validate document IDs against `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
7. **Terminal Research State**: Once a `researchReports` document reaches `status == 'completed'` or `'failed'`, non-admin updates are blocked.
8. **Query Enforcer**: Every `allow list` validates `resource.data` directly against access boundaries instead of relying on client queries.

## 2. The Dirty Dozen Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated write to `/scores/bad1`
2. Authenticated write to `/users/other_uid` (Identity Spoofing)
3. Creating `/scores/shadow1` with extra field `isVerified: true` (Shadow Field)
4. Creating `/games/hacked` as non-admin user (Privilege Escalation)
5. Updating `/games/pulse-reflex` as non-admin user
6. Reading `/users/other_uid` as non-owner authenticated user (PII Leak)
7. Creating `/scores/fake_time` with client timestamp instead of `request.time`
8. Updating `/scores/existing` to change immutable `score` or `userId`
9. Creating `/researchReports/other` with `ownerId: 'victim_uid'`
10. Updating `/researchReports/done1` after `status == 'completed'` (Terminal State Bypass)
11. Creating `/games/bad_id` with 200-char ID or invalid characters (ID Poisoning)
12. Spoofing admin email with `email_verified: false` attempting `/portalSettings/ad_config` write
