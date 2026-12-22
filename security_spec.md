# TruckClock Security Specification

## 1. Data Invariants
1. **Strict Workspace Ownership**: Every document under `/workspaces/{workspaceId}` (including `crewMembers` and `shifts`) belongs strictly to the verified Firebase Auth user whose `uid == workspaceId` and `email_verified == true`.
2. **Referential Integrity**: A `Shift` document cannot be created unless `workspaces/{workspaceId}/crewMembers/{incoming().memberId}` exists.
3. **Temporal Integrity**: On every `create`, `createdAt == request.time` and `updatedAt == request.time`. On every `update`, `createdAt == existing().createdAt` and `updatedAt == request.time`.
4. **Immutable Ownership & Lineage**: `ownerUid`, `id`, and `createdAt` can never change on update. For shifts, `memberId` is also immutable.
5. **Valid Shift State & Bounds**:
   - `shiftType` is strictly `'morning'` or `'night'`.
   - `status` is strictly `'active'` or `'completed'`.
   - If `status == 'active'`, `clockOutMs == 0` and `durationMinutes == 0`.
   - If `status == 'completed'`, `clockOutMs >= clockInMs`, `durationMinutes >= 0`, and `durationMinutes <= 1440` (24 hours max per single shift).
   - `payPeriodStart` matches `^\d{4}-\d{2}-\d{2}$`.
6. **Zero Shadow Fields & Bounded Strings**: Every `create` enforces `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` enforces `affectedKeys().hasOnly(...)` inside named action branches. Every string is strictly bounded with `.size()`.
7. **Zero Client Query Trust**: Every `allow list` verifies `isWorkspaceOwner(workspaceId)` and `resource.data.ownerUid == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/workspaces/userA/shifts`.
2. **Unverified email write** (`email_verified: false`) to `/workspaces/userA`.
3. **Cross-tenant read/write**: `userB` attempting to list `/workspaces/userA/crewMembers` or create a shift under `/workspaces/userA/shifts`.
4. **Owner spoofing**: `userA` creating a `CrewMember` under `/workspaces/userA/crewMembers/m1` with `ownerUid: "userB"`.
5. **Shadow field injection**: `userA` creating a `CrewMember` with extra key `isAdmin: true`.
6. **Orphaned shift creation**: `userA` creating a `Shift` pointing to non-existent `memberId: "ghost_member"`.
7. **ID poisoning**: `userA` creating a document with a 200-character ID or invalid characters (`../bad`).
8. **String size overflow**: `userA` writing a 500-character `notes` field (max is 200) or 100-character `name` (max is 60).
9. **Client-forged timestamp**: `userA` creating a `Shift` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Negative / inverted shift duration**: `userA` creating a completed `Shift` with `clockOutMs < clockInMs` or `durationMinutes: 9999`.
11. **Value poisoning on update**: `userA` updating `hourlyRate` to `"free"` (string instead of number) or `shiftType` to `"graveyard"`.
12. **Immortal field tampering**: `userA` updating a `Shift` to change `memberId` or `ownerUid` or `createdAt`.
