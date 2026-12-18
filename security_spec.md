# SkripsiKu Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: User profile documents containing email and NIM are stored under `/users/{userId}/private/profile` and are strictly readable/writable only by `request.auth.uid == userId` with verified email.
2. **Thesis Ownership**: Every `/theses/{thesisId}` document requires `ownerId == request.auth.uid` on create, read, update, and delete. `ownerId` and `createdAt` are immutable after creation.
3. **Master Gate Relational Sync**: All subcollections under `/theses/{thesisId}` (`chapters`, `references`, `diagrams`) verify parent thesis ownership via `get(/databases/$(database)/documents/theses/$(thesisId)).data.ownerId == request.auth.uid` and require `incoming().thesisId == thesisId` and `incoming().ownerId == request.auth.uid`.
4. **Temporal & ID Integrity**: All document IDs match `^[a-zA-Z0-9_\-]+$` with length <= 128. `createdAt` and `updatedAt` must equal `request.time`.
5. **No Shadow Fields**: Strict `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `affectedKeys().hasOnly(...)` on action-based updates.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/theses/t1`.
2. Spoofed `ownerId` on thesis create (`ownerId: "victim_uid"` while signed in as `attacker_uid`).
3. Unverified email user attempting write (`email_verified: false`).
4. Ghost field injection on thesis create (`isAdmin: true` or `verified: true`).
5. Mutating immutable `ownerId` or `createdAt` on thesis update.
6. Client-forged timestamp (`updatedAt: "2020-01-01T00:00:00Z"` instead of `request.time`).
7. Cross-user chapter creation under another user's `/theses/{victimThesisId}/chapters/bab1`.
8. Oversized ID poisoning (`1500`-char chapterId or thesisId).
9. Blanket `list` query on `/theses` without `where("ownerId", "==", uid)`.
10. Reading another user's PII profile `/users/{victimUid}/private/profile`.
11. Invalid `chapterKey` enum (`"bab99"`) or oversized `content` (>200KB).
12. Modifying `thesisId` on a `references` document update to move it across theses.
