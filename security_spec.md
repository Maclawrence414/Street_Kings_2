# STREET KINGS 2 — Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: Account emails and private save payloads live strictly in `/users/{userId}` (`allow get, create, update` restricted to `isOwner(userId)` or `isAdmin()`). Public racer profiles, leaderboards, and lobbies never store email or contact fields.
2. **Ownership & Identity Integrity**: Every write to `/users/{userId}`, `/publicProfiles/{userId}`, and `/leaderboardEntries/{entryId}` requires `incoming().uid == request.auth.uid` and `isValidId(...)`.
3. **Immutable Audit & History**: `/raceHistory/{raceId}` records require valid `serverSignature`, `participantIds` bounded to 8 racers, and cannot be modified or deleted after creation (`allow update, delete: if false`).
4. **Friendship & Room Containment**: `/friendships/{friendshipId}` documents are readable/writable only by the two UIDs in `userIds`; `/rooms/{roomId}` documents can only be modified by the `hostId` or joining/leaving authenticated participants cleanly.
5. **Server Timestamps & Bounded Payloads**: Every `createdAt` on create and `updatedAt` on create/update must equal `request.time`. Every string and list has explicit `.size()` ceilings.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-User Profile Overwrite**: Authenticated user `uid_A` attempts `update` on `/users/uid_B`.
2. **PII Scraping**: Authenticated user `uid_A` runs `list` on `/users` to dump emails.
3. **Shadow Field Injection**: User injects `isAdmin: true` or `banned: false` on `/users/{uid}` or `/publicProfiles/{uid}` (blocked by `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`).
4. **Unverified Admin Spoof**: Token has `email: "maclawrencebabaomoile@gmail.com"` with `email_verified: false` (blocked by `request.auth.token.email_verified == true`).
5. **Backdated Timestamp Forge**: Client sets `createdAt` or `updatedAt` to a past timestamp instead of `request.time`.
6. **ID Poisoning**: Client writes document with 256-char or slash-containing ID (blocked by `isValidId()`).
7. **Unbounded List Exhaustion**: Client injects 50-element `achievements` or `participantIds` array (blocked by `.size()` bounds).
8. **Friendship Impersonation**: User `uid_C` attempts to accept or read `/friendships/uid_A_uid_B` where `uid_C` is not in `userIds`.
9. **Forced Accept Shortcut**: Requester `uid_A` tries to create a friendship with `status: 'accepted'` immediately instead of `'pending'`.
10. **Fake Race History Injection**: Client tries to mutate an existing `/raceHistory/{raceId}` document (`allow update: if false`).
11. **Negative / Overflow Economy Poisoning**: Client sets `cash: -500` or `racingPoints: 999999999`.
12. **Private Room Intrusion**: Uninvited user `uid_X` tries to read or join a `'private'` room where `uid_X` is neither `hostId` nor in `invitedUids` / `participantIds`.
