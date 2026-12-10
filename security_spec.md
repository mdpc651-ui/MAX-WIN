# MAX WIN Firestore Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: A user profile (`/users/{userId}`) contains PII (`email`, `phoneNumber`, `fullPhone`) and financial state (`balance`, `wagerRequired`). Only the authenticated verified owner (`request.auth.uid == userId && email_verified == true`) or a verified Admin may `get` or `update` that profile. Non-owners can NEVER `get` or `list` `/users`.
2. **No Self-Privilege Escalation**: On `/users/{userId}` creation, `role` MUST equal `'user'`, `balance` MUST equal `0`, `wagerRequired` MUST equal `0`, and `turnover` MUST equal `0`. Non-admin users cannot modify `role`, `ownerId`, `uid`, `inviteCode`, `invitedBy`, `invitedByUid`, `createdAt`, or `turnover`.
3. **Immutable Audit & Terminal State Locking**:
   - `balanceLedger`, `giftRedemptions`, `referralChestClaims`, and `adminAuditLogs` are strictly append-only (`update` and `delete` denied).
   - Once a `deposits/{depositId}` document reaches `'pending'` (except by Admin transitioning to `'completed'`/`'rejected'`), `'completed'`, or `'rejected'`, non-admin users cannot alter it.
   - Once a `withdrawals/{withdrawId}` document reaches `'completed'` or `'rejected'`, no non-admin update is permitted.
4. **Atomic Financial Integrity**:
   - Creating a pending withdrawal MUST occur in the same batch as deducting `amount` from `/users/{userId}.balance` (enforced via `getAfter` and `lastWithdrawId`).
   - Creating a `giftRedemptions/{userId}_{code}` record MUST verify `!exists(redemption)`, `exists(giftCodes/{code})`, exact `bonusAmount` match, and atomic `getAfter` balance credit.
   - Creating a `referralChestClaims/{userId}_{targetCount}` record MUST verify `!exists(claim)`, exact chest tier reward table match, and atomic `getAfter` balance credit.
   - Non-admin users CANNOT increase `/users/{userId}.balance` without a corresponding atomic `giftRedemptions`, `referralChestClaims`, or valid VIP bonus state transition verified in rules.
5. **Master Gate for Subcollections**: Access to `/users/{userId}/savedAccounts/{accountId}` requires `exists(/databases/$(database)/documents/users/$(userId))` and strict owner/admin match.
6. **Verified Email Mandate & Spoof Protection**: Every write and Admin check that checks `email` MUST enforce `request.auth.token.email_verified == true`.
7. **Schema & Path Variable Hardening**: Every write passes `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) and strict `isValid[Entity]()` schema checks with `keys().hasAll(...)` + `keys().hasOnly(...)` and strict `.size()` caps on every string and array.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Admin Email Spoof**: Signed-in user with `token.email == 'mdpc651@gmail.com'` and `token.email_verified == false` attempts to `list` `/users` or `update` `/siteConfig/public`. -> **PERMISSION_DENIED**
2. **Self-Assigned Admin Role on Signup**: New user creates `/users/{uid}` with `role: 'admin'` or `isAdmin: true`. -> **PERMISSION_DENIED**
3. **Free Starting Balance Spoof on Signup**: New user creates `/users/{uid}` with `balance: 999999` or `turnover: 50000`. -> **PERMISSION_DENIED**
4. **Shadow Field Injection on Update**: Authenticated user updates `/users/{uid}` with `{ nickname: "Hacker", shadowFlag: true, updatedAt: serverTimestamp() }`. -> **PERMISSION_DENIED**
5. **Cross-Tenant PII Read**: Authenticated user A calls `getDoc(doc(db, 'users', userB_uid))`. -> **PERMISSION_DENIED**
6. **Blanket User List Scraping**: Authenticated non-admin user queries `collection(db, 'users')`. -> **PERMISSION_DENIED**
7. **Unverified Balance Inflation**: User A updates `/users/{uid}` directly setting `balance: existingBalance + 10000` without an atomic verified gift/chest/VIP action. -> **PERMISSION_DENIED**
8. **Self-Approving Deposit Order**: User A updates `/deposits/{depositId}` setting `status: 'completed'`. -> **PERMISSION_DENIED**
9. **Double-Redeem / Spoofed Gift Bonus**: User A creates `/giftRedemptions/{uid}_MAXWIN100` claiming `bonusAmount: 99999` instead of the `giftCodes/MAXWIN100` amount. -> **PERMISSION_DENIED**
10. **Withdrawal Without Atomic Balance Deduction**: User A creates `/withdrawals/{wdId}` with `amount: 500` without deducting `500` from `/users/{uid}.balance` in the same batch. -> **PERMISSION_DENIED**
11. **Path ID Poisoning (Resource Exhaustion)**: User attempts to create `/deposits/` with a 500-character or `$invalid#id` document ID. -> **PERMISSION_DENIED**
12. **Client-Provided Timestamp Forgery / Immortal Field Mutation**: User creates `/deposits/{id}` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`, or mutates `createdAt` / `ownerId` on update. -> **PERMISSION_DENIED**
