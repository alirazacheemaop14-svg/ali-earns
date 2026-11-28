# Ali Earns Firestore Security Specification

## Phase 0: Data Invariants & Dirty Dozen Payloads

### Data Invariants
1. **Owner & Verified Email Binding**: Every user-owned document (`users`, `private`, `task_submissions`, `deposit_requests`, `withdrawal_requests`, `transactions`, user `notifications`) requires `request.auth != null && request.auth.token.email_verified == true`.
2. **No Self-Escalation**: A user creating `/users/{uid}` must have `role == 'member'`, `status == 'active'`, `plan_status == 'none'`, and zeroed PKR balances (`0`). Only verified administrators (`isAdmin()`) may adjust balances, approve submissions/deposits/withdrawals, or suspend accounts.
3. **Subscription Deduction Integrity**: Activating `starter`, `silver`, `gold`, or `premium` from the member wallet must verify `existing().wallet_deposit_balance >= plan.price_pkr` and `incoming().wallet_deposit_balance == existing().wallet_deposit_balance - plan.price_pkr` against `/plans/{planId}`.
4. **Earned-Only Withdrawal Integrity**: Withdrawal creation (`>= 200` PKR) must atomically deduct `withdrawable_balance` on `/users/{uid}` in the same transaction (`getAfter` verification).
5. **PII Isolation**: Emails, phone numbers, and withdrawal wallet numbers are never publicly readable; only `isOwner()` or `isAdmin()` may read them.
6. **Terminal State Locking**: Once a `task_submission`, `deposit_request`, or `withdrawal_request` reaches `approved` or `rejected`, non-admin users cannot modify or reset it.
7. **Strict Field Allowlisting & Size Bounds**: Every `create` enforces `hasAll` + `hasOnly` and bounds all string lengths (`proof_data` <= 900,000 chars) and arrays (`benefits.size() <= 12`, `instructions.size() <= 15`).
8. **Single-Claim Referral Bonus Integrity**: Each user may have at most one `/referrals/{referredUid}` document (no self-referrals, `bonus_pkr == 200`), and transitioning `status: 'registered' -> 'rewarded'` + crediting `+200` PKR to `referrer_uid` can only happen atomically when `referredUid` transitions to `plan_status == 'active'`.
9. **Admin-Only Platform Settings**: `/app_settings/public` (`referral_base_url`) is readable for generating member referral links but writable strictly by verified `isAdmin()` accounts with URL format validation.
10. **Exact Plan-Box Task Access**: A member can only create `task_submissions` for tasks whose `required_plan` matches the member's active `plan_id` (`starter`, `silver`, `gold`, or `premium`).

### The "Dirty Dozen" Attack Payloads (All Must Result in PERMISSION_DENIED)
1. **Self-Admin Registration**: `POST /users/{uid}` with `{ role: "admin", earned_approved_total: 0 }`.
2. **Free Balance Injection**: `POST /users/{uid}` with `{ withdrawable_balance: 50000, wallet_deposit_balance: 50000 }`.
3. **Zero-Cost Plan Activation**: `PATCH /users/{uid}` with `{ plan_id: "premium", plan_status: "active", wallet_deposit_balance: 0 }` when `existing().wallet_deposit_balance == 0`.
4. **Shadow Field Injection**: `POST /deposit_requests/{id}` including an extra ghost key `{ isVerified: true }`.
5. **Spoofed User Submission**: `POST /task_submissions/{id}` with `user_id: "victim_uid"` while authenticated as `"attacker_uid"`.
6. **Self-Approval of Deposit**: `PATCH /deposit_requests/{id}` by owner setting `{ status: "approved" }`.
7. **Self-Crediting Reward Ledger**: `POST /transactions/{id}` by member with `{ type: "task_reward", amount_pkr: 5000 }`.
8. **Orphaned Task Submission**: `POST /task_submissions/{id}` referencing nonexistent `task_id: "fake_task_999"`.
9. **Suspended Member Submission**: `POST /task_submissions/{id}` while `/users/{uid}.status == "suspended"`.
10. **PII Scraping (`users/{victim}/private/info`)**: `GET /users/{victim}/private/info` as another signed-in non-admin member.
11. **Unbounded Document ID Poisoning**: `PUT /deposit_requests/<2000-char-id>` bypassing `isValidId()`.
12. **Email Spoofing Without Verification**: Request with `request.auth.token.email == "alirazacheemaop14@gmail.com"` and `request.auth.token.email_verified == false`.
13. **Self-Referral & Duplicate Bonus Claim**: `POST /referrals/{uid}` with `referrer_uid == uid` or `PATCH /users/{referrerUid}` adding `+200` without atomic `referrals/{uid}` `registered -> rewarded` transition and `plan_status == 'active'`.
14. **Unauthorized Referral Link Hijack**: Non-admin `PUT /app_settings/public` setting `{ referral_base_url: "https://evil-phish.example" }`.
15. **Cross-Plan Task Box Exploitation**: `POST /task_submissions/{id}` for a `gold` (Rs. 100) or `premium` (Rs. 150) task while authenticated as a `starter` (Rs. 300) plan member.
