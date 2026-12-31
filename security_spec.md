# Security Specification — PANDAWA-DINKESP2KB Firestore

## 1. Data Invariants
1. **Zero Public PII Exposure**: `employees`, `settings/main`, `cutiRecords`, `mutasiRecords`, `kpLogs`, `kgbRecords`, `activityLogs`, `roleUsers`, `staffAccess`, and `admins` are strictly inaccessible to unauthenticated requests. Only `publicMeta/summary`, `publicMeta/settings`, `articles`, and `gallery` are publicly readable.
2. **Verified Identity & Bootstrapped Super Admin**: Writes and privileged reads require `request.auth != null && request.auth.token.email_verified == true`. Super Admin is `pandawadinkesp2kbkabkupang@gmail.com` (verified) or owner backup `baitanueckhy@gmail.com` (verified), or a UID present in `/admins/{uid}`.
3. **RBAC Role Isolation**: Operational roles (`super_admin`, `admin_kepegawaian`, `keuangan`, `pimpinan`) are read from `/roleUsers/{request.auth.uid}` (never from client claims). Self-escalation of `role` or `aktif` is strictly blocked.
4. **No Plaintext Passwords in Firestore**: Credentials are delegated to Firebase Google Sign-In.
5. **Immutable Audit Logs**: `activityLogs/{logId}` requires `actorUid == request.auth.uid` on create and forbids `update` and `delete`.
6. **Strict Schema & ID Guards**: Every document write validates `isValidId(id)`, exact allowed/required keys (`hasAll` + `hasOnly`), field types, numeric bounds, enums, and `.size()` caps on every string.
7. **Server Timestamps**: `activityLogs.createdAt`, `meta/state.updatedAt`, `publicMeta/*.updatedAt`, and `roleUsers.updatedAt` require `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` on `/employees/emp-1` (PII leak attempt).
2. Unauthenticated `list` on `/employees` (collection scraping attempt).
3. Spoofed unverified admin email (`email: 'pandawadinkesp2kbkabkupang@gmail.com', email_verified: false`) writing to `/settings/main`.
4. Non-admin `admin_kepegawaian` sending `delete` on `/employees/emp-1` (data sabotage attempt).
5. `keuangan` role attempting to `update` `/abkPositions/abk-1` (cross-module sabotage).
6. `pimpinan` (read-only) attempting to `create` `/employees/emp-x`.
7. Self-registration creating `/roleUsers/{uid}` with `role: 'super_admin'` without a matching `staffAccess` doc or admin status.
8. Shadow field injection on `/employees/emp-1` adding `isVerified: true`.
9. Oversized ID poisoning on `/employees/` with 200-char ID or invalid characters (`../bad`).
10. Oversized string value poisoning (`nama` length 1000 chars) on `/employees/emp-1`.
11. Tampering with `/activityLogs/log-1` via `update` or `delete`, or forging `actorUid` to another user.
12. Client-forged `createdAt` timestamp (non-`request.time`) on `/activityLogs/log-2`.
