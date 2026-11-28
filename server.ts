import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { db, seedInitialCatalog, withTransaction } from './server/db.ts';
import {
  AuthedRequest,
  getPublicUserById,
  hashPassword,
  hashResetCode,
  requireAdmin,
  requireAuth,
  signToken,
  verifyPassword,
} from './server/auth.ts';

dotenv.config();
seedInitialCatalog();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DEMO_MODE = process.env.DEMO_MODE !== 'false';

app.use(express.json({ limit: '4mb' }));

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizePhone(phone: string): string {
  return phone.replace(/[\s-]/g, '').trim();
}

function isValidPakistanPhone(phone: string): boolean {
  const clean = normalizePhone(phone);
  return /^(\+92|0)?3\d{9}$/.test(clean);
}

function validateAttachmentData(data: unknown): string | null {
  if (data === null || data === undefined || data === '') return null;
  if (typeof data !== 'string') return null;
  if (data.length > 2_500_000) {
    throw new Error('Uploaded file exceeds maximum 1.8 MB limit.');
  }
  const allowed = /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(data);
  if (!allowed) {
    throw new Error('Only PNG, JPG, WEBP, or PDF files are accepted.');
  }
  return data;
}

function generateUniqueUserId(): string {
  for (let i = 0; i < 10; i++) {
    const num = 10000 + crypto.randomInt(0, 89999);
    const candidate = `AE-${num}`;
    const exists = db.prepare('SELECT 1 FROM users WHERE unique_id = ?').get(candidate);
    if (!exists) return candidate;
  }
  return `AE-${Date.now().toString().slice(-6)}`;
}

// ---------- Public & Health Routes ----------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, demoMode: DEMO_MODE, country: 'Pakistan', currency: 'PKR' });
});

app.get('/api/plans', (_req, res) => {
  const rows = db.prepare('SELECT * FROM membership_plans WHERE is_active = 1 ORDER BY price_pkr ASC').all() as Array<{
    id: string;
    name: string;
    tagline: string;
    price_pkr: number;
    billing_cycle: string;
    benefits_json: string;
    cancellation_terms: string;
    is_active: number;
    updated_at: string;
  }>;
  res.json({
    plans: rows.map((r) => ({
      ...r,
      benefits: JSON.parse(r.benefits_json),
    })),
  });
});

app.get('/api/public-tasks', (_req, res) => {
  const rows = db.prepare(`
    SELECT id, title, category, description, reward_pkr, required_plan, deadline, status, created_at
    FROM tasks WHERE status = 'open' ORDER BY id DESC LIMIT 12
  `).all();
  res.json({ tasks: rows });
});

app.get('/api/payment-methods', (_req, res) => {
  const rows = db.prepare('SELECT * FROM payment_settings ORDER BY id ASC').all();
  res.json({ paymentMethods: rows });
});

// ---------- Authentication Routes ----------

app.get('/api/auth/admin-status', (_req, res) => {
  const adminRow = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number };
  const envPasscodeConfigured = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE && process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0);
  res.json({
    adminClaimed: adminRow.cnt > 0,
    envPasscodeConfigured,
    demoMode: DEMO_MODE,
  });
});

app.post('/api/auth/claim-admin', (req, res) => {
  const { name, email, phone, password, bootstrapPasscode } = req.body ?? {};
  const adminCount = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number }).cnt;
  if (adminCount > 0) {
    res.status(409).json({ error: 'Administrator account has already been claimed. Please sign in.' });
    return;
  }

  const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
  if (configuredPasscode) {
    const provided = typeof bootstrapPasscode === 'string' ? bootstrapPasscode.trim() : '';
    if (!provided || provided.length !== configuredPasscode.length || !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configuredPasscode))) {
      res.status(403).json({ error: 'Invalid admin bootstrap passcode.' });
      return;
    }
  }

  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    res.status(400).json({ error: 'Enter a valid administrator name (2-80 characters).' });
    return;
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  const cleanPhone = typeof phone === 'string' ? normalizePhone(phone) : '';
  if (!isValidPakistanPhone(cleanPhone)) {
    res.status(400).json({ error: 'Enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const existingEmail = db.prepare('SELECT 1 FROM users WHERE email = ?').get(cleanEmail);
  if (existingEmail) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const uniqueId = generateUniqueUserId();
  const passwordHash = hashPassword(password);

  const userId = withTransaction(() => {
    const recheck = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'").get() as { cnt: number }).cnt;
    if (recheck > 0) throw new Error('ADMIN_EXISTS');
    const info = db.prepare(`
      INSERT INTO users (unique_id, name, email, phone, password_hash, role, status, plan_id, plan_status, created_at)
      VALUES (?, ?, ?, ?, ?, 'admin', 'active', 'premium', 'active', ?)
    `).run(uniqueId, name.trim(), cleanEmail, cleanPhone, passwordHash, now);
    return Number(info.lastInsertRowid);
  });

  const user = getPublicUserById(userId)!;
  const token = signToken(user.id, user.role);
  res.status(201).json({ token, user });
});

app.post('/api/auth/signup', (req, res) => {
  const { name, email, phone, password } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
    res.status(400).json({ error: 'Full name must be 2-80 characters.' });
    return;
  }
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  const cleanPhone = typeof phone === 'string' ? normalizePhone(phone) : '';
  if (!isValidPakistanPhone(cleanPhone)) {
    res.status(400).json({ error: 'Please enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email is already registered.' });
    return;
  }

  const now = new Date().toISOString();
  const uniqueId = generateUniqueUserId();
  const passwordHash = hashPassword(password);

  const info = db.prepare(`
    INSERT INTO users (unique_id, name, email, phone, password_hash, role, status, plan_id, plan_status, created_at)
    VALUES (?, ?, ?, ?, ?, 'member', 'active', NULL, 'none', ?)
  `).run(uniqueId, name.trim(), cleanEmail, cleanPhone, passwordHash, now);

  const userId = Number(info.lastInsertRowid);
  db.prepare(`
    INSERT INTO notifications (user_id, type, title, message, created_at)
    VALUES (?, 'membership_update', ?, ?, ?)
  `).run(
    userId,
    'Welcome to Ali Earns',
    `Your account (${uniqueId}) is ready. Choose the Starter or Premium plan to unlock tasks and start earning PKR rewards.`,
    now
  );

  const user = getPublicUserById(userId)!;
  const token = signToken(user.id, user.role);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const cleanEmail = email.trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as (Record<string, unknown> & {
    id: number;
    password_hash: string;
    status: string;
    role: 'member' | 'admin';
  }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (row.status === 'suspended') {
    res.status(403).json({ error: 'This account is currently suspended. Contact support for review.' });
    return;
  }

  const user = getPublicUserById(row.id)!;
  const token = signToken(user.id, user.role);
  res.json({ token, user });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  if (typeof email !== 'string' || !isValidEmail(email.trim().toLowerCase())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  const cleanEmail = email.trim().toLowerCase();
  const userRow = db.prepare('SELECT id, email FROM users WHERE email = ?').get(cleanEmail) as { id: number; email: string } | undefined;

  if (!userRow) {
    res.json({
      message: 'If an account matches this email, a 6-digit password reset code has been generated.',
      demoResetCode: null,
    });
    return;
  }

  const code = String(100000 + crypto.randomInt(0, 899999));
  const codeHash = hashResetCode(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  db.prepare('UPDATE password_resets SET used = 1 WHERE user_id = ?').run(userRow.id);
  db.prepare(`
    INSERT INTO password_resets (user_id, code_hash, expires_at, used, created_at)
    VALUES (?, ?, ?, 0, ?)
  `).run(userRow.id, codeHash, expiresAt, now.toISOString());

  res.json({
    message: 'A 6-digit password reset code has been generated (valid for 15 minutes).',
    demoResetCode: DEMO_MODE ? code : null,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { email, code, newPassword } = req.body ?? {};
  if (typeof email !== 'string' || typeof code !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'Email, reset code, and new password are required.' });
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be 8-128 characters.' });
    return;
  }
  const cleanEmail = email.trim().toLowerCase();
  const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail) as { id: number } | undefined;
  if (!userRow) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const resetRow = db.prepare(`
    SELECT * FROM password_resets
    WHERE user_id = ? AND used = 0
    ORDER BY id DESC LIMIT 1
  `).get(userRow.id) as { id: number; code_hash: string; expires_at: string } | undefined;

  if (!resetRow || new Date(resetRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const incomingHash = hashResetCode(code.trim());
  const a = Buffer.from(incomingHash);
  const b = Buffer.from(resetRow.code_hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const newHash = hashPassword(newPassword);
  withTransaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userRow.id);
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
  });

  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const { name, phone } = req.body ?? {};
  const user = req.user!;
  const nextName = typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 80 ? name.trim() : null;
  const nextPhone = typeof phone === 'string' && isValidPakistanPhone(phone) ? normalizePhone(phone) : null;
  if (!nextName || !nextPhone) {
    res.status(400).json({ error: 'Valid name and Pakistani mobile number are required.' });
    return;
  }
  db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(nextName, nextPhone, user.id);
  res.json({ user: getPublicUserById(user.id) });
});

app.post('/api/profile/change-password', requireAuth, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and new password (min 8 chars) are required.' });
    return;
  }
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as { password_hash: string };
  if (!verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), req.user!.id);
  res.json({ message: 'Password changed successfully.' });
});

// ---------- Member Dashboard & Marketplace ----------

app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const completedTasksCount = (db.prepare("SELECT COUNT(*) as cnt FROM task_submissions WHERE user_id = ? AND status = 'approved'").get(user.id) as { cnt: number }).cnt;
  const pendingTasksCount = (db.prepare("SELECT COUNT(*) as cnt FROM task_submissions WHERE user_id = ? AND status = 'pending'").get(user.id) as { cnt: number }).cnt;

  const transactions = db.prepare(`
    SELECT id, type, amount_pkr, reference, description, created_at
    FROM transactions WHERE user_id = ?
    ORDER BY id DESC LIMIT 30
  `).all(user.id);

  const deposits = db.prepare(`
    SELECT id, amount_pkr, method, transaction_id, proof_name, purpose, is_simulated, status, admin_note, created_at, reviewed_at
    FROM deposit_requests WHERE user_id = ?
    ORDER BY id DESC LIMIT 30
  `).all(user.id);

  const withdrawals = db.prepare(`
    SELECT id, amount_pkr, method, account_holder_name, wallet_number, is_simulated, status, admin_note, created_at, reviewed_at
    FROM withdrawal_requests WHERE user_id = ?
    ORDER BY id DESC LIMIT 30
  `).all(user.id);

  // Build 7-day earnings series from real approved task rewards
  const earningsSeries: Array<{ date: string; label: string; earned: number; withdrawn: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const isoDay = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-PK', { month: 'short', day: 'numeric' });
    const earnedRow = db.prepare(`
      SELECT COALESCE(SUM(amount_pkr), 0) as total
      FROM transactions
      WHERE user_id = ? AND type = 'task_reward' AND substr(created_at, 1, 10) = ?
    `).get(user.id, isoDay) as { total: number };
    const withdrawnRow = db.prepare(`
      SELECT COALESCE(SUM(amount_pkr), 0) as total
      FROM transactions
      WHERE user_id = ? AND type = 'withdrawal_approved' AND substr(created_at, 1, 10) = ?
    `).get(user.id, isoDay) as { total: number };
    earningsSeries.push({
      date: isoDay,
      label,
      earned: Number(earnedRow.total || 0),
      withdrawn: Number(withdrawnRow.total || 0),
    });
  }

  res.json({
    user,
    stats: {
      totalApprovedEarnings: user.earned_approved_total,
      availableWithdrawalBalance: user.withdrawable_balance,
      walletDepositBalance: user.wallet_deposit_balance,
      completedTasks: completedTasksCount,
      pendingTasks: pendingTasksCount,
    },
    earningsSeries,
    transactions,
    deposits,
    withdrawals,
  });
});

app.get('/api/tasks', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const tasks = db.prepare(`
    SELECT id, title, category, description, instructions_json, reward_pkr, required_plan, deadline, status, created_at
    FROM tasks ORDER BY id DESC
  `).all() as Array<{
    id: number;
    title: string;
    category: string;
    description: string;
    instructions_json: string;
    reward_pkr: number;
    required_plan: 'starter' | 'premium';
    deadline: string;
    status: string;
    created_at: string;
  }>;

  const submissions = db.prepare(`
    SELECT id, task_id, proof_text, proof_attachment_name, status, admin_note, submitted_at, reviewed_at
    FROM task_submissions WHERE user_id = ? ORDER BY id DESC
  `).all(user.id) as Array<{
    id: number;
    task_id: number;
    proof_text: string;
    proof_attachment_name: string | null;
    status: 'pending' | 'approved' | 'rejected';
    admin_note: string | null;
    submitted_at: string;
    reviewed_at: string | null;
  }>;

  const subByTask = new Map<number, typeof submissions[number]>();
  for (const s of submissions) {
    if (!subByTask.has(s.task_id)) {
      subByTask.set(s.task_id, s);
    }
  }

  res.json({
    tasks: tasks.map((t) => ({
      ...t,
      instructions: JSON.parse(t.instructions_json) as string[],
      mySubmission: subByTask.get(t.id) ?? null,
    })),
    submissions,
  });
});

app.post('/api/tasks/:id/submit', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }

  if (user.plan_status !== 'active' || !user.plan_id) {
    res.status(403).json({ error: 'An active Starter or Premium membership subscription is required to submit tasks.' });
    return;
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as {
    id: number;
    title: string;
    required_plan: 'starter' | 'premium';
    status: string;
    reward_pkr: number;
  } | undefined;

  if (!task || task.status !== 'open') {
    res.status(404).json({ error: 'This task is no longer open for submissions.' });
    return;
  }

  if (task.required_plan === 'premium' && user.plan_id !== 'premium') {
    res.status(403).json({ error: 'This task requires an active Premium Plan subscription.' });
    return;
  }

  const existing = db.prepare(`
    SELECT id, status FROM task_submissions
    WHERE task_id = ? AND user_id = ? AND status IN ('pending', 'approved')
  `).get(taskId, user.id) as { id: number; status: string } | undefined;

  if (existing) {
    res.status(409).json({
      error: existing.status === 'approved'
        ? 'You have already completed and been rewarded for this task.'
        : 'Your submission for this task is currently pending review.',
    });
    return;
  }

  const { proofText, attachmentName, attachmentData } = req.body ?? {};
  if (typeof proofText !== 'string' || proofText.trim().length < 15 || proofText.trim().length > 4000) {
    res.status(400).json({ error: 'Please provide clear work proof details (15-4000 characters).' });
    return;
  }

  let validatedData: string | null = null;
  try {
    validatedData = validateAttachmentData(attachmentData);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid attachment.' });
    return;
  }

  const cleanFileName = typeof attachmentName === 'string' && attachmentName.trim()
    ? attachmentName.trim().slice(0, 120)
    : null;

  const now = new Date().toISOString();
  const info = db.prepare(`
    INSERT INTO task_submissions (task_id, user_id, proof_text, proof_attachment_name, proof_attachment_data, status, submitted_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `).run(taskId, user.id, proofText.trim(), cleanFileName, validatedData, now);

  res.status(201).json({
    submissionId: Number(info.lastInsertRowid),
    message: 'Work proof submitted successfully. Pending administrator review.',
  });
});

// ---------- Plans Subscription ----------

app.post('/api/plans/subscribe', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { planId } = req.body ?? {};
  if (planId !== 'starter' && planId !== 'premium') {
    res.status(400).json({ error: 'Invalid membership plan selected.' });
    return;
  }

  const plan = db.prepare('SELECT * FROM membership_plans WHERE id = ? AND is_active = 1').get(planId) as {
    id: string;
    name: string;
    price_pkr: number;
  } | undefined;

  if (!plan) {
    res.status(404).json({ error: 'Membership plan is unavailable.' });
    return;
  }

  try {
    withTransaction(() => {
      const fresh = db.prepare('SELECT wallet_deposit_balance, plan_id, plan_status FROM users WHERE id = ?').get(user.id) as {
        wallet_deposit_balance: number;
        plan_id: string | null;
        plan_status: string;
      };
      if (fresh.plan_status === 'active' && fresh.plan_id === plan.id) {
        throw new Error('ALREADY_ACTIVE');
      }
      if (fresh.wallet_deposit_balance < plan.price_pkr) {
        throw new Error('INSUFFICIENT_DEPOSIT_BALANCE');
      }
      const now = new Date().toISOString();
      db.prepare(`
        UPDATE users
        SET wallet_deposit_balance = wallet_deposit_balance - ?,
            plan_id = ?,
            plan_status = 'active',
            plan_subscribed_at = ?
        WHERE id = ?
      `).run(plan.price_pkr, plan.id, now, user.id);

      db.prepare(`
        INSERT INTO transactions (user_id, type, amount_pkr, reference, description, created_at)
        VALUES (?, 'plan_subscription', ?, ?, ?, ?)
      `).run(
        user.id,
        plan.price_pkr,
        `PLAN-${plan.id.toUpperCase()}-${Date.now().toString().slice(-5)}`,
        `Subscribed to ${plan.name} (Monthly Service Subscription)`,
        now
      );

      db.prepare(`
        INSERT INTO notifications (user_id, type, title, message, created_at)
        VALUES (?, 'membership_update', ?, ?, ?)
      `).run(
        user.id,
        `${plan.name} Activated`,
        `Your ${plan.name} subscription is now active for Rs. ${plan.price_pkr.toLocaleString()} PKR. Eligible tasks are unlocked.`,
        now
      );
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ALREADY_ACTIVE') {
      res.status(409).json({ error: `You already have an active ${plan.name} subscription.` });
      return;
    }
    if (msg === 'INSUFFICIENT_DEPOSIT_BALANCE') {
      res.status(400).json({
        error: `Insufficient approved deposit balance. Please submit an EasyPaisa or JazzCash deposit of at least Rs. ${plan.price_pkr.toLocaleString()} PKR first.`,
      });
      return;
    }
    throw err;
  }

  res.json({ user: getPublicUserById(user.id), message: `${plan.name} activated successfully.` });
});

app.post('/api/plans/cancel', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.plan_status !== 'active') {
    res.status(400).json({ error: 'No active subscription to cancel.' });
    return;
  }
  const now = new Date().toISOString();
  withTransaction(() => {
    db.prepare("UPDATE users SET plan_status = 'cancelled' WHERE id = ?").run(user.id);
    db.prepare(`
      INSERT INTO notifications (user_id, type, title, message, created_at)
      VALUES (?, 'membership_update', 'Subscription Cancelled', 'Your membership renewal has been cancelled. Your verified earnings remain safe in your account.', ?)
    `).run(user.id, now);
  });
  res.json({ user: getPublicUserById(user.id), message: 'Membership subscription cancelled.' });
});

// ---------- Deposits (Simulated Demo Mode) ----------

app.post('/api/deposits', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { amountPkr, method, transactionId, proofName, proofData, purpose } = req.body ?? {};
  const amount = Number(amountPkr);
  if (!Number.isFinite(amount) || amount < 100 || amount > 50000) {
    res.status(400).json({ error: 'Deposit amount must be between Rs. 100 and Rs. 50,000 PKR.' });
    return;
  }
  if (method !== 'EasyPaisa' && method !== 'JazzCash') {
    res.status(400).json({ error: 'Payment method must be EasyPaisa or JazzCash.' });
    return;
  }
  const pm = db.prepare('SELECT deposit_enabled FROM payment_settings WHERE method_name = ?').get(method) as { deposit_enabled: number } | undefined;
  if (pm && pm.deposit_enabled === 0) {
    res.status(400).json({ error: `${method} deposits are currently disabled by the administrator.` });
    return;
  }
  if (typeof transactionId !== 'string' || !/^[A-Za-z0-9_-]{6,36}$/.test(transactionId.trim())) {
    res.status(400).json({ error: 'Enter a valid Transaction ID (6-36 alphanumeric characters).' });
    return;
  }

  let validatedProof: string | null = null;
  try {
    validatedProof = validateAttachmentData(proofData);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid payment proof file.' });
    return;
  }

  const cleanPurpose = purpose === 'plan_starter' || purpose === 'plan_premium' ? purpose : 'wallet_topup';
  const cleanProofName = typeof proofName === 'string' && proofName.trim() ? proofName.trim().slice(0, 120) : null;
  const now = new Date().toISOString();

  const info = db.prepare(`
    INSERT INTO deposit_requests (user_id, amount_pkr, method, transaction_id, proof_name, proof_data, purpose, is_simulated, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(user.id, Math.round(amount), method, transactionId.trim(), cleanProofName, validatedProof, cleanPurpose, DEMO_MODE ? 1 : 0, now);

  res.status(201).json({
    depositId: Number(info.lastInsertRowid),
    message: 'Deposit request submitted for administrator verification.',
  });
});

// ---------- Withdrawals (Earned Task Rewards Only) ----------

app.post('/api/withdrawals', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const { amountPkr, method, accountHolderName, walletNumber } = req.body ?? {};
  const amount = Number(amountPkr);
  if (!Number.isFinite(amount) || amount < 200 || amount > 100000) {
    res.status(400).json({ error: 'Minimum withdrawal is Rs. 200 PKR (max Rs. 100,000 PKR).' });
    return;
  }
  if (method !== 'EasyPaisa' && method !== 'JazzCash') {
    res.status(400).json({ error: 'Withdrawal method must be EasyPaisa or JazzCash.' });
    return;
  }
  const pmW = db.prepare('SELECT withdrawal_enabled FROM payment_settings WHERE method_name = ?').get(method) as { withdrawal_enabled: number } | undefined;
  if (pmW && pmW.withdrawal_enabled === 0) {
    res.status(400).json({ error: `${method} withdrawals are currently disabled by the administrator.` });
    return;
  }
  if (typeof accountHolderName !== 'string' || accountHolderName.trim().length < 2 || accountHolderName.trim().length > 80) {
    res.status(400).json({ error: 'Enter the full account holder name.' });
    return;
  }
  const cleanWallet = typeof walletNumber === 'string' ? normalizePhone(walletNumber) : '';
  if (!isValidPakistanPhone(cleanWallet)) {
    res.status(400).json({ error: 'Enter a valid EasyPaisa/JazzCash mobile wallet number (03XXXXXXXXX).' });
    return;
  }

  const roundedAmount = Math.round(amount);
  const now = new Date().toISOString();

  try {
    withTransaction(() => {
      const fresh = db.prepare('SELECT withdrawable_balance FROM users WHERE id = ?').get(user.id) as { withdrawable_balance: number };
      if (fresh.withdrawable_balance < roundedAmount) {
        throw new Error('INSUFFICIENT_EARNED_BALANCE');
      }
      db.prepare('UPDATE users SET withdrawable_balance = withdrawable_balance - ? WHERE id = ?').run(roundedAmount, user.id);
      const info = db.prepare(`
        INSERT INTO withdrawal_requests (user_id, amount_pkr, method, account_holder_name, wallet_number, is_simulated, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)
      `).run(user.id, roundedAmount, method, accountHolderName.trim(), cleanWallet, DEMO_MODE ? 1 : 0, now);

      db.prepare(`
        INSERT INTO transactions (user_id, type, amount_pkr, reference, description, created_at)
        VALUES (?, 'withdrawal_request', ?, ?, ?, ?)
      `).run(
        user.id,
        roundedAmount,
        `WDR-${info.lastInsertRowid}`,
        `${method} withdrawal request to ${cleanWallet} (pending verification)`,
        now
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_EARNED_BALANCE') {
      res.status(400).json({
        error: 'Insufficient verified earned balance. Only approved task rewards can be withdrawn.',
      });
      return;
    }
    throw err;
  }

  res.status(201).json({
    user: getPublicUserById(user.id),
    message: 'Withdrawal request submitted and verified earned balance reserved.',
  });
});

// ---------- Notifications ----------

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const rows = db.prepare(`
    SELECT id, user_id, type, title, message, is_read, created_at
    FROM notifications
    WHERE user_id = ? OR user_id IS NULL
    ORDER BY id DESC LIMIT 30
  `).all(user.id);
  res.json({ notifications: rows });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ---------- Admin Panel APIs ----------

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const membersCount = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'member'").get() as { cnt: number }).cnt;
  const activeSubsCount = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'member' AND plan_status = 'active'").get() as { cnt: number }).cnt;
  const openTasksCount = (db.prepare("SELECT COUNT(*) as cnt FROM tasks WHERE status = 'open'").get() as { cnt: number }).cnt;
  const pendingWorkCount = (db.prepare("SELECT COUNT(*) as cnt FROM task_submissions WHERE status = 'pending'").get() as { cnt: number }).cnt;
  const pendingDepositsCount = (db.prepare("SELECT COUNT(*) as cnt FROM deposit_requests WHERE status = 'pending'").get() as { cnt: number }).cnt;
  const pendingWithdrawalsCount = (db.prepare("SELECT COUNT(*) as cnt FROM withdrawal_requests WHERE status = 'pending'").get() as { cnt: number }).cnt;

  const totalRewardsPaid = (db.prepare("SELECT COALESCE(SUM(amount_pkr), 0) as total FROM transactions WHERE type = 'task_reward'").get() as { total: number }).total;
  const totalSimulatedDeposits = (db.prepare("SELECT COALESCE(SUM(amount_pkr), 0) as total FROM deposit_requests WHERE status = 'approved'").get() as { total: number }).total;

  const users = db.prepare(`
    SELECT id, unique_id, name, email, phone, role, status, plan_id, plan_status,
           wallet_deposit_balance, earned_approved_total, withdrawable_balance, created_at
    FROM users ORDER BY id DESC
  `).all();

  const tasks = db.prepare('SELECT * FROM tasks ORDER BY id DESC').all() as Array<{
    id: number;
    title: string;
    category: string;
    description: string;
    instructions_json: string;
    reward_pkr: number;
    required_plan: 'starter' | 'premium';
    deadline: string;
    status: string;
    created_at: string;
  }>;

  const submissions = db.prepare(`
    SELECT s.*, t.title as task_title, t.category as task_category, t.reward_pkr,
           u.name as user_name, u.unique_id as user_unique_id, u.email as user_email
    FROM task_submissions s
    JOIN tasks t ON s.task_id = t.id
    JOIN users u ON s.user_id = u.id
    ORDER BY CASE WHEN s.status = 'pending' THEN 0 ELSE 1 END, s.id DESC
    LIMIT 100
  `).all();

  const deposits = db.prepare(`
    SELECT d.*, u.name as user_name, u.unique_id as user_unique_id, u.email as user_email
    FROM deposit_requests d
    JOIN users u ON d.user_id = u.id
    ORDER BY CASE WHEN d.status = 'pending' THEN 0 ELSE 1 END, d.id DESC
    LIMIT 100
  `).all();

  const withdrawals = db.prepare(`
    SELECT w.*, u.name as user_name, u.unique_id as user_unique_id, u.email as user_email,
           u.earned_approved_total, u.withdrawable_balance
    FROM withdrawal_requests w
    JOIN users u ON w.user_id = u.id
    ORDER BY CASE WHEN w.status = 'pending' THEN 0 ELSE 1 END, w.id DESC
    LIMIT 100
  `).all();

  const transactions = db.prepare(`
    SELECT tr.*, u.name as user_name, u.unique_id as user_unique_id
    FROM transactions tr
    JOIN users u ON tr.user_id = u.id
    ORDER BY tr.id DESC LIMIT 100
  `).all();

  const plans = db.prepare('SELECT * FROM membership_plans ORDER BY price_pkr ASC').all() as Array<{
    id: string;
    name: string;
    tagline: string;
    price_pkr: number;
    billing_cycle: string;
    benefits_json: string;
    cancellation_terms: string;
    is_active: number;
    updated_at: string;
  }>;

  res.json({
    stats: {
      membersCount,
      activeSubsCount,
      openTasksCount,
      pendingWorkCount,
      pendingDepositsCount,
      pendingWithdrawalsCount,
      totalRewardsPaid,
      totalSimulatedDeposits,
    },
    users,
    tasks: tasks.map((t) => ({ ...t, instructions: JSON.parse(t.instructions_json) })),
    submissions,
    deposits,
    withdrawals,
    transactions,
    plans: plans.map((p) => ({ ...p, benefits: JSON.parse(p.benefits_json) })),
    paymentMethods: db.prepare('SELECT * FROM payment_settings ORDER BY id ASC').all(),
  });
});

app.patch('/api/admin/users/:id/status', requireAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!Number.isInteger(targetId) || (status !== 'active' && status !== 'suspended')) {
    res.status(400).json({ error: 'Invalid user ID or status.' });
    return;
  }
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    return;
  }
  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(targetId) as { id: number; role: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId);
  res.json({ ok: true, status });
});

app.post('/api/admin/tasks', requireAdmin, (req, res) => {
  const { title, category, description, instructions, rewardPkr, requiredPlan, deadline } = req.body ?? {};
  const validCategories = ['Data Entry', 'Typing Jobs', 'Excel Tasks', 'Research Tasks', 'Content Writing', 'Document Formatting'];
  if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 140) {
    res.status(400).json({ error: 'Task title must be 4-140 characters.' });
    return;
  }
  if (!validCategories.includes(category)) {
    res.status(400).json({ error: 'Invalid task category.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 15) {
    res.status(400).json({ error: 'Task description must be at least 15 characters.' });
    return;
  }
  const reward = Number(rewardPkr);
  if (!Number.isFinite(reward) || reward < 20 || reward > 50000) {
    res.status(400).json({ error: 'Reward must be between Rs. 20 and Rs. 50,000 PKR.' });
    return;
  }
  if (requiredPlan !== 'starter' && requiredPlan !== 'premium') {
    res.status(400).json({ error: 'Required plan must be starter or premium.' });
    return;
  }
  if (typeof deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
    res.status(400).json({ error: 'Deadline must be in YYYY-MM-DD format.' });
    return;
  }
  const steps = Array.isArray(instructions)
    ? instructions.map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (steps.length === 0) {
    res.status(400).json({ error: 'Provide at least one step-by-step instruction.' });
    return;
  }

  const now = new Date().toISOString();
  const taskId = withTransaction(() => {
    const info = db.prepare(`
      INSERT INTO tasks (title, category, description, instructions_json, reward_pkr, required_plan, deadline, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `).run(title.trim(), category, description.trim(), JSON.stringify(steps), Math.round(reward), requiredPlan, deadline, now);

    db.prepare(`
      INSERT INTO notifications (user_id, type, title, message, created_at)
      VALUES (NULL, 'task_new', ?, ?, ?)
    `).run(
      `New ${category} Task Published`,
      `${title.trim()} — Earn Rs. ${Math.round(reward).toLocaleString()} PKR (${requiredPlan === 'premium' ? 'Premium' : 'Starter'} tier).`,
      now
    );

    return Number(info.lastInsertRowid);
  });

  res.status(201).json({ taskId, message: 'Task published and members notified.' });
});

app.put('/api/admin/tasks/:id', requireAdmin, (req, res) => {
  const taskId = Number(req.params.id);
  const { title, category, description, instructions, rewardPkr, requiredPlan, deadline, status } = req.body ?? {};
  const validCategories = ['Data Entry', 'Typing Jobs', 'Excel Tasks', 'Research Tasks', 'Content Writing', 'Document Formatting'];
  if (!Number.isInteger(taskId) || !validCategories.includes(category)) {
    res.status(400).json({ error: 'Invalid task parameters.' });
    return;
  }
  const reward = Number(rewardPkr);
  if (!Number.isFinite(reward) || reward < 20 || reward > 50000) {
    res.status(400).json({ error: 'Invalid PKR reward amount.' });
    return;
  }
  const steps = Array.isArray(instructions) ? instructions.map((s) => String(s).trim()).filter(Boolean) : [];
  if (typeof title !== 'string' || typeof description !== 'string' || steps.length === 0) {
    res.status(400).json({ error: 'Title, description, and instructions are required.' });
    return;
  }
  const nextStatus = status === 'closed' ? 'closed' : 'open';
  const nextPlan = requiredPlan === 'premium' ? 'premium' : 'starter';

  db.prepare(`
    UPDATE tasks
    SET title = ?, category = ?, description = ?, instructions_json = ?, reward_pkr = ?, required_plan = ?, deadline = ?, status = ?
    WHERE id = ?
  `).run(title.trim(), category, description.trim(), JSON.stringify(steps), Math.round(reward), nextPlan, String(deadline), nextStatus, taskId);

  res.json({ ok: true });
});

app.delete('/api/admin/tasks/:id', requireAdmin, (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId)) {
    res.status(400).json({ error: 'Invalid task ID.' });
    return;
  }
  db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  res.json({ ok: true });
});

app.post('/api/admin/submissions/:id/review', requireAdmin, (req, res) => {
  const submissionId = Number(req.params.id);
  const { decision, adminNote } = req.body ?? {};
  if (!Number.isInteger(submissionId) || (decision !== 'approved' && decision !== 'rejected')) {
    res.status(400).json({ error: 'Invalid submission review decision.' });
    return;
  }
  const note = typeof adminNote === 'string' ? adminNote.trim().slice(0, 400) : '';
  const now = new Date().toISOString();

  try {
    withTransaction(() => {
      const sub = db.prepare(`
        SELECT s.*, t.title as task_title, t.reward_pkr
        FROM task_submissions s
        JOIN tasks t ON s.task_id = t.id
        WHERE s.id = ?
      `).get(submissionId) as {
        id: number;
        user_id: number;
        status: string;
        task_title: string;
        reward_pkr: number;
      } | undefined;

      if (!sub) throw new Error('NOT_FOUND');
      if (sub.status !== 'pending') throw new Error('ALREADY_REVIEWED');

      db.prepare(`
        UPDATE task_submissions SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?
      `).run(decision, note || null, now, submissionId);

      if (decision === 'approved') {
        db.prepare(`
          UPDATE users
          SET earned_approved_total = earned_approved_total + ?,
              withdrawable_balance = withdrawable_balance + ?
          WHERE id = ?
        `).run(sub.reward_pkr, sub.reward_pkr, sub.user_id);

        db.prepare(`
          INSERT INTO transactions (user_id, type, amount_pkr, reference, description, created_at)
          VALUES (?, 'task_reward', ?, ?, ?, ?)
        `).run(sub.user_id, sub.reward_pkr, `TSK-${submissionId}`, `Approved task reward: ${sub.task_title}`, now);

        db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, created_at)
          VALUES (?, 'task_approved', ?, ?, ?)
        `).run(
          sub.user_id,
          'Task Submission Approved',
          `Your work for "${sub.task_title}" was approved. Rs. ${sub.reward_pkr.toLocaleString()} PKR added to your withdrawable earnings.`,
          now
        );
      } else {
        db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, created_at)
          VALUES (?, 'task_rejected', ?, ?, ?)
        `).run(
          sub.user_id,
          'Task Submission Rejected',
          `Your submission for "${sub.task_title}" was not approved.${note ? ` Reviewer note: ${note}` : ''}`,
          now
        );
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    if (msg === 'ALREADY_REVIEWED') {
      res.status(409).json({ error: 'This submission has already been reviewed.' });
      return;
    }
    throw err;
  }

  res.json({ ok: true });
});

app.post('/api/admin/deposits/:id/review', requireAdmin, (req, res) => {
  const depositId = Number(req.params.id);
  const { decision, adminNote } = req.body ?? {};
  if (!Number.isInteger(depositId) || (decision !== 'approved' && decision !== 'rejected')) {
    res.status(400).json({ error: 'Invalid deposit review decision.' });
    return;
  }
  const note = typeof adminNote === 'string' ? adminNote.trim().slice(0, 400) : '';
  const now = new Date().toISOString();

  try {
    withTransaction(() => {
      const dep = db.prepare('SELECT * FROM deposit_requests WHERE id = ?').get(depositId) as {
        id: number;
        user_id: number;
        amount_pkr: number;
        method: string;
        transaction_id: string;
        status: string;
      } | undefined;
      if (!dep) throw new Error('NOT_FOUND');
      if (dep.status !== 'pending') throw new Error('ALREADY_REVIEWED');

      db.prepare('UPDATE deposit_requests SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?')
        .run(decision, note || null, now, depositId);

      if (decision === 'approved') {
        db.prepare('UPDATE users SET wallet_deposit_balance = wallet_deposit_balance + ? WHERE id = ?')
          .run(dep.amount_pkr, dep.user_id);

        db.prepare(`
          INSERT INTO transactions (user_id, type, amount_pkr, reference, description, created_at)
          VALUES (?, 'deposit_approved', ?, ?, ?, ?)
        `).run(
          dep.user_id,
          dep.amount_pkr,
          `DEP-${dep.transaction_id}`,
          `${dep.method} deposit approved (for membership subscriptions)`,
          now
        );

        db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, created_at)
          VALUES (?, 'deposit_status', 'Deposit Approved', ?, ?)
        `).run(
          dep.user_id,
          `Your ${dep.method} deposit of Rs. ${dep.amount_pkr.toLocaleString()} PKR (Ref: ${dep.transaction_id}) was approved.`,
          now
        );
      } else {
        db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, created_at)
          VALUES (?, 'deposit_status', 'Deposit Rejected', ?, ?)
        `).run(
          dep.user_id,
          `Your ${dep.method} deposit request (Ref: ${dep.transaction_id}) was rejected.${note ? ` Reason: ${note}` : ''}`,
          now
        );
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') {
      res.status(404).json({ error: 'Deposit request not found.' });
      return;
    }
    if (msg === 'ALREADY_REVIEWED') {
      res.status(409).json({ error: 'Deposit request already reviewed.' });
      return;
    }
    throw err;
  }

  res.json({ ok: true });
});

app.post('/api/admin/withdrawals/:id/review', requireAdmin, (req, res) => {
  const withdrawalId = Number(req.params.id);
  const { decision, adminNote } = req.body ?? {};
  if (!Number.isInteger(withdrawalId) || (decision !== 'approved' && decision !== 'rejected')) {
    res.status(400).json({ error: 'Invalid withdrawal review decision.' });
    return;
  }
  const note = typeof adminNote === 'string' ? adminNote.trim().slice(0, 400) : '';
  const now = new Date().toISOString();

  try {
    withTransaction(() => {
      const w = db.prepare('SELECT * FROM withdrawal_requests WHERE id = ?').get(withdrawalId) as {
        id: number;
        user_id: number;
        amount_pkr: number;
        method: string;
        wallet_number: string;
        status: string;
      } | undefined;
      if (!w) throw new Error('NOT_FOUND');
      if (w.status !== 'pending') throw new Error('ALREADY_REVIEWED');

      db.prepare('UPDATE withdrawal_requests SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?')
        .run(decision, note || null, now, withdrawalId);

      if (decision === 'approved') {
        db.prepare(`
          INSERT INTO transactions (user_id, type, amount_pkr, reference, description, created_at)
          VALUES (?, 'withdrawal_approved', ?, ?, ?, ?)
        `).run(
          w.user_id,
          w.amount_pkr,
          `WDR-${withdrawalId}`,
          `${w.method} payout approved to ${w.wallet_number}`,
          now
        );

        db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, created_at)
          VALUES (?, 'withdrawal_status', 'Withdrawal Approved', ?, ?)
        `).run(
          w.user_id,
          `Your ${w.method} withdrawal of Rs. ${w.amount_pkr.toLocaleString()} PKR to ${w.wallet_number} has been approved.`,
          now
        );
      } else {
        db.prepare('UPDATE users SET withdrawable_balance = withdrawable_balance + ? WHERE id = ?')
          .run(w.amount_pkr, w.user_id);

        db.prepare(`
          INSERT INTO transactions (user_id, type, amount_pkr, reference, description, created_at)
          VALUES (?, 'withdrawal_refund', ?, ?, ?, ?)
        `).run(
          w.user_id,
          w.amount_pkr,
          `WDR-REF-${withdrawalId}`,
          `Withdrawal request #${withdrawalId} rejected; earned balance restored`,
          now
        );

        db.prepare(`
          INSERT INTO notifications (user_id, type, title, message, created_at)
          VALUES (?, 'withdrawal_status', 'Withdrawal Rejected', ?, ?)
        `).run(
          w.user_id,
          `Your withdrawal request for Rs. ${w.amount_pkr.toLocaleString()} PKR was rejected and returned to your earned balance.${note ? ` Note: ${note}` : ''}`,
          now
        );
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') {
      res.status(404).json({ error: 'Withdrawal request not found.' });
      return;
    }
    if (msg === 'ALREADY_REVIEWED') {
      res.status(409).json({ error: 'Withdrawal request already reviewed.' });
      return;
    }
    throw err;
  }

  res.json({ ok: true });
});

app.put('/api/admin/plans/:id', requireAdmin, (req, res) => {
  const planId = req.params.id;
  if (planId !== 'starter' && planId !== 'premium') {
    res.status(400).json({ error: 'Invalid plan ID.' });
    return;
  }
  const { name, tagline, pricePkr, benefits, cancellationTerms } = req.body ?? {};
  const price = Number(pricePkr);
  if (typeof name !== 'string' || typeof tagline !== 'string' || !Number.isFinite(price) || price < 50 || price > 100000) {
    res.status(400).json({ error: 'Valid plan name, tagline, and PKR price are required.' });
    return;
  }
  const cleanBenefits = Array.isArray(benefits) ? benefits.map((b) => String(b).trim()).filter(Boolean) : [];
  if (cleanBenefits.length === 0 || typeof cancellationTerms !== 'string' || cancellationTerms.trim().length < 15) {
    res.status(400).json({ error: 'Benefits list and transparent cancellation terms are required.' });
    return;
  }

  db.prepare(`
    UPDATE membership_plans
    SET name = ?, tagline = ?, price_pkr = ?, benefits_json = ?, cancellation_terms = ?, updated_at = ?
    WHERE id = ?
  `).run(name.trim(), tagline.trim(), Math.round(price), JSON.stringify(cleanBenefits), cancellationTerms.trim(), new Date().toISOString(), planId);

  res.json({ ok: true });
});

app.put('/api/admin/payment-methods/:id', requireAdmin, (req, res) => {
  const id = req.params.id;
  if (id !== 'easypaisa' && id !== 'jazzcash') {
    res.status(400).json({ error: 'Invalid payment method ID.' });
    return;
  }
  const { accountTitle, mobileNumber, depositEnabled, withdrawalEnabled, instructions } = req.body ?? {};
  if (typeof accountTitle !== 'string' || accountTitle.trim().length < 2 || accountTitle.trim().length > 80) {
    res.status(400).json({ error: 'Account holder/title must be 2-80 characters.' });
    return;
  }
  const cleanPhone = typeof mobileNumber === 'string' ? normalizePhone(mobileNumber) : '';
  if (!isValidPakistanPhone(cleanPhone)) {
    res.status(400).json({ error: 'Enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).' });
    return;
  }
  const cleanInstr = typeof instructions === 'string' && instructions.trim().length >= 5
    ? instructions.trim().slice(0, 300)
    : 'Send simulated payment and upload Transaction ID.';

  db.prepare(`
    UPDATE payment_settings
    SET account_title = ?, mobile_number = ?, deposit_enabled = ?, withdrawal_enabled = ?, instructions = ?, updated_at = ?
    WHERE id = ?
  `).run(
    accountTitle.trim(),
    cleanPhone,
    depositEnabled === false ? 0 : 1,
    withdrawalEnabled === false ? 0 : 1,
    cleanInstr,
    new Date().toISOString(),
    id
  );

  res.json({ ok: true });
});

app.patch('/api/admin/withdrawals/:id', requireAdmin, (req, res) => {
  const withdrawalId = Number(req.params.id);
  const { method, accountHolderName, walletNumber } = req.body ?? {};
  if (!Number.isInteger(withdrawalId)) {
    res.status(400).json({ error: 'Invalid withdrawal ID.' });
    return;
  }
  if (method !== 'EasyPaisa' && method !== 'JazzCash') {
    res.status(400).json({ error: 'Method must be EasyPaisa or JazzCash.' });
    return;
  }
  if (typeof accountHolderName !== 'string' || accountHolderName.trim().length < 2 || accountHolderName.trim().length > 80) {
    res.status(400).json({ error: 'Enter a valid account holder name.' });
    return;
  }
  const cleanWallet = typeof walletNumber === 'string' ? normalizePhone(walletNumber) : '';
  if (!isValidPakistanPhone(cleanWallet)) {
    res.status(400).json({ error: 'Enter a valid Pakistani mobile wallet number (03XXXXXXXXX).' });
    return;
  }

  const row = db.prepare('SELECT id, status FROM withdrawal_requests WHERE id = ?').get(withdrawalId) as { id: number; status: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Withdrawal request not found.' });
    return;
  }
  if (row.status !== 'pending') {
    res.status(400).json({ error: 'Only pending withdrawal requests can be edited.' });
    return;
  }

  db.prepare(`
    UPDATE withdrawal_requests
    SET method = ?, account_holder_name = ?, wallet_number = ?
    WHERE id = ?
  `).run(method, accountHolderName.trim(), cleanWallet, withdrawalId);

  res.json({ ok: true });
});

// ---------- Vite / Static Serving ----------

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ali Earns server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
