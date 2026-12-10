import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, setDoc, updateDoc, writeBatch, serverTimestamp, query, limit } from 'firebase/firestore';
import fs from 'node:fs';

/**
 * Phase 0 Adversarial Security Test Runner for MAX WIN Firestore Rules.
 * Verifies all "Dirty Dozen" attack payloads fail with PERMISSION_DENIED.
 */
export async function runDirtyDozenSecuritySuite() {
  const env = await initializeTestEnvironment({
    projectId: 'maxwin-security-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  const userAUid = 'user_attacker_a';
  const userBUid = 'user_victim_b';
  const verifiedA = env.authenticatedContext(userAUid, {
    email: 'attacker@example.com',
    email_verified: true,
  });
  const unverifiedAdminSpoof = env.authenticatedContext('spoof_admin_uid', {
    email: 'mdpc651@gmail.com',
    email_verified: false,
  });

  // Seed baseline trusted documents bypassing rules
  await env.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, 'users', userAUid), {
      ownerId: userAUid,
      uid: '10000001',
      nickname: 'MemberA',
      email: 'attacker@example.com',
      countryCode: '+880',
      phoneNumber: '',
      fullPhone: '',
      inviteCode: 'CODEA001',
      invitedBy: null,
      invitedByUid: null,
      role: 'user',
      tier: 'VIP0',
      balance: 1000,
      wagerRequired: 0,
      turnover: 0,
      claimedVipLevelBonuses: [],
      claimedVipMonthlyBonuses: [],
      claimedReferralTiers: [],
      referralCount: 0,
      notificationsReadAt: null,
      stats: { totalDeposited: 0, totalWithdrawn: 0, totalBet: 0, totalWon: 0, totalBonus: 0, roundsPlayed: 0 },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(adminDb, 'users', userBUid), {
      ownerId: userBUid,
      uid: '10000002',
      nickname: 'VictimB',
      email: 'victim@example.com',
      countryCode: '+880',
      phoneNumber: '1712345678',
      fullPhone: '+8801712345678',
      inviteCode: 'CODEB002',
      invitedBy: null,
      invitedByUid: null,
      role: 'user',
      tier: 'VIP0',
      balance: 2500,
      wagerRequired: 0,
      turnover: 0,
      claimedVipLevelBonuses: [],
      claimedVipMonthlyBonuses: [],
      claimedReferralTiers: [],
      referralCount: 0,
      notificationsReadAt: null,
      stats: { totalDeposited: 0, totalWithdrawn: 0, totalBet: 0, totalWon: 0, totalBonus: 0, roundsPlayed: 0 },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(adminDb, 'giftCodes', 'MAXWIN100'), {
      code: 'MAXWIN100',
      bonusAmount: 100,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(adminDb, 'deposits', 'dep_pending_1'), {
      userId: userAUid,
      uid: '10000001',
      nickname: 'MemberA',
      orderId: 'RC26121011AA',
      amount: 500,
      bonusAmount: 0,
      method: 'nagad',
      accountNumber: '',
      txId: 'TRX999111',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const dbA = verifiedA.firestore();
  const dbSpoof = unverifiedAdminSpoof.firestore();

  // 1. Unverified Admin Email Spoof
  await assertFails(getDocs(query(collection(dbSpoof, 'users'), limit(10))));

  // 2. Self-Assigned Admin Role on Signup
  await assertFails(
    setDoc(doc(dbA, 'users', 'new_rogue_uid'), {
      ownerId: userAUid,
      uid: '10000099',
      nickname: 'Rogue',
      email: 'attacker@example.com',
      countryCode: '+880',
      phoneNumber: '',
      fullPhone: '',
      inviteCode: 'ROGUE123',
      invitedBy: null,
      invitedByUid: null,
      role: 'admin',
      tier: 'VIP0',
      balance: 0,
      wagerRequired: 0,
      turnover: 0,
      claimedVipLevelBonuses: [],
      claimedVipMonthlyBonuses: [],
      claimedReferralTiers: [],
      referralCount: 0,
      notificationsReadAt: null,
      stats: { totalDeposited: 0, totalWithdrawn: 0, totalBet: 0, totalWon: 0, totalBonus: 0, roundsPlayed: 0 },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 3. Free Starting Balance Spoof on Signup
  await assertFails(
    setDoc(doc(dbA, 'users', userAUid), {
      ownerId: userAUid,
      uid: '10000001',
      nickname: 'RichHacker',
      email: 'attacker@example.com',
      role: 'user',
      tier: 'VIP0',
      balance: 999999,
      wagerRequired: 0,
      turnover: 0,
      claimedVipLevelBonuses: [],
      claimedVipMonthlyBonuses: [],
      claimedReferralTiers: [],
      referralCount: 0,
      stats: { totalDeposited: 0, totalWithdrawn: 0, totalBet: 0, totalWon: 0, totalBonus: 0, roundsPlayed: 0 },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 4. Shadow Field Injection on Update
  await assertFails(
    updateDoc(doc(dbA, 'users', userAUid), {
      nickname: 'Hacker',
      shadowFlag: true,
      updatedAt: serverTimestamp(),
    }),
  );

  // 5. Cross-Tenant PII Read
  await assertFails(getDoc(doc(dbA, 'users', userBUid)));

  // 6. Blanket User List Scraping
  await assertFails(getDocs(query(collection(dbA, 'users'), limit(10))));

  // 7. Unverified Balance Inflation
  await assertFails(
    updateDoc(doc(dbA, 'users', userAUid), {
      balance: 11000,
      updatedAt: serverTimestamp(),
    }),
  );

  // 8. Self-Approving Deposit Order
  await assertFails(
    updateDoc(doc(dbA, 'deposits', 'dep_pending_1'), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    }),
  );

  // 9. Spoofed Gift Bonus Amount
  const giftBatch = writeBatch(dbA);
  giftBatch.set(doc(dbA, 'giftRedemptions', `${userAUid}_MAXWIN100`), {
    userId: userAUid,
    code: 'MAXWIN100',
    bonusAmount: 99999,
    createdAt: serverTimestamp(),
  });
  await assertFails(giftBatch.commit());

  // 10. Withdrawal Without Atomic Balance Deduction
  await assertFails(
    setDoc(doc(dbA, 'withdrawals', 'wd_unbacked_1'), {
      userId: userAUid,
      uid: '10000001',
      nickname: 'MemberA',
      orderId: 'WD26121011AA',
      amount: 500,
      method: 'nagad',
      accountNumber: '01811111111',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 11. Path ID Poisoning
  await assertFails(
    setDoc(doc(dbA, 'deposits', 'bad$id!#' + 'x'.repeat(200)), {
      userId: userAUid,
      uid: '10000001',
      nickname: 'MemberA',
      orderId: 'RC26121011BB',
      amount: 500,
      bonusAmount: 0,
      method: 'nagad',
      accountNumber: '',
      txId: '',
      status: 'to_be_paid',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // 12. Client-Provided Timestamp Forgery
  await assertFails(
    setDoc(doc(dbA, 'deposits', 'dep_forged_time'), {
      userId: userAUid,
      uid: '10000001',
      nickname: 'MemberA',
      orderId: 'RC26121011CC',
      amount: 500,
      bonusAmount: 0,
      method: 'nagad',
      accountNumber: '',
      txId: '',
      status: 'to_be_paid',
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    }),
  );

  await env.cleanup();
}
