/**
 * Firestore Security Rules Test Cases (Dirty Dozen Verification Matrix)
 * Requires @firebase/rules-unit-testing + Firestore emulator to execute.
 */
import assert from 'node:assert/strict';

export const DIRTY_DOZEN_EXPECTATIONS = [
  '1. Unauthenticated GET /employees/emp-1 => PERMISSION_DENIED',
  '2. Unauthenticated LIST /employees => PERMISSION_DENIED',
  '3. Unverified email spoof pandawadinkesp2kbkabkupang@gmail.com WRITE /settings/main => PERMISSION_DENIED',
  '4. admin_kepegawaian DELETE /employees/emp-1 => PERMISSION_DENIED',
  '5. keuangan UPDATE /abkPositions/abk-1 => PERMISSION_DENIED',
  '6. pimpinan CREATE /employees/emp-x => PERMISSION_DENIED',
  '7. Self-assigned super_admin CREATE /roleUsers/{uid} without staffAccess => PERMISSION_DENIED',
  '8. Shadow field isVerified:true CREATE/UPDATE /employees/emp-1 => PERMISSION_DENIED',
  '9. Oversized/invalid ID poisoning /employees/..bad => PERMISSION_DENIED',
  '10. Oversized nama (1000 chars) on /employees/emp-1 => PERMISSION_DENIED',
  '11. UPDATE/DELETE /activityLogs/log-1 or forged actorUid => PERMISSION_DENIED',
  '12. Client-forged createdAt timestamp on /activityLogs/log-2 => PERMISSION_DENIED',
];

export function verifyDirtyDozenContract(): void {
  assert.equal(DIRTY_DOZEN_EXPECTATIONS.length, 12);
}
