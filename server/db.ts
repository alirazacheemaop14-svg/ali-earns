import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'ali-earns.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    unique_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member', 'admin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
    plan_id TEXT NULL,
    plan_status TEXT NOT NULL DEFAULT 'none' CHECK(plan_status IN ('none', 'active', 'cancelled')),
    plan_subscribed_at TEXT NULL,
    wallet_deposit_balance REAL NOT NULL DEFAULT 0,
    earned_approved_total REAL NOT NULL DEFAULT 0,
    withdrawable_balance REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS membership_plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    price_pkr REAL NOT NULL,
    billing_cycle TEXT NOT NULL,
    benefits_json TEXT NOT NULL,
    cancellation_terms TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('Data Entry', 'Typing Jobs', 'Excel Tasks', 'Research Tasks', 'Content Writing', 'Document Formatting')),
    description TEXT NOT NULL,
    instructions_json TEXT NOT NULL,
    reward_pkr REAL NOT NULL,
    required_plan TEXT NOT NULL CHECK(required_plan IN ('starter', 'premium')),
    deadline TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS task_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    proof_text TEXT NOT NULL,
    proof_attachment_name TEXT NULL,
    proof_attachment_data TEXT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT NULL,
    submitted_at TEXT NOT NULL,
    reviewed_at TEXT NULL
  );

  CREATE TABLE IF NOT EXISTS deposit_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_pkr REAL NOT NULL,
    method TEXT NOT NULL CHECK(method IN ('EasyPaisa', 'JazzCash')),
    transaction_id TEXT NOT NULL,
    proof_name TEXT NULL,
    proof_data TEXT NULL,
    purpose TEXT NOT NULL DEFAULT 'wallet_topup',
    is_simulated INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT NULL,
    created_at TEXT NOT NULL,
    reviewed_at TEXT NULL
  );

  CREATE TABLE IF NOT EXISTS withdrawal_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_pkr REAL NOT NULL,
    method TEXT NOT NULL CHECK(method IN ('EasyPaisa', 'JazzCash')),
    account_holder_name TEXT NOT NULL,
    wallet_number TEXT NOT NULL,
    is_simulated INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT NULL,
    created_at TEXT NOT NULL,
    reviewed_at TEXT NULL
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('deposit_approved', 'plan_subscription', 'task_reward', 'withdrawal_request', 'withdrawal_approved', 'withdrawal_refund')),
    amount_pkr REAL NOT NULL,
    reference TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('task_new', 'task_approved', 'task_rejected', 'deposit_status', 'withdrawal_status', 'membership_update')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payment_settings (
    id TEXT PRIMARY KEY CHECK(id IN ('easypaisa', 'jazzcash')),
    method_name TEXT NOT NULL,
    account_title TEXT NOT NULL,
    mobile_number TEXT NOT NULL,
    deposit_enabled INTEGER NOT NULL DEFAULT 1,
    withdrawal_enabled INTEGER NOT NULL DEFAULT 1,
    instructions TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

export function seedInitialCatalog() {
  const now = new Date().toISOString();

  const planCount = (db.prepare('SELECT COUNT(*) as cnt FROM membership_plans').get() as { cnt: number }).cnt;
  if (planCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO membership_plans (id, name, tagline, price_pkr, billing_cycle, benefits_json, cancellation_terms, is_active, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    insertPlan.run(
      'starter',
      'Starter Plan',
      'For entry-level digital task contributors',
      300,
      'Monthly Subscription',
      JSON.stringify([
        'Basic Ali Earns member dashboard access',
        'Eligible beginner tasks (Data Entry, Typing Jobs, Document Formatting)',
        'Complete task submission & status history',
        'Transparent PKR earnings ledger'
      ]),
      'Transparent monthly service subscription—not an investment or profit scheme. Cancel anytime from your profile before the next billing cycle. No guaranteed income; rewards are paid strictly for verified completed tasks.',
      now
    );

    insertPlan.run(
      'premium',
      'Premium Plan',
      'For experienced members across all categories',
      2000,
      'Monthly Subscription',
      JSON.stringify([
        'Full Premium analytical dashboard & earnings charts',
        'Access to all 6 task categories including Excel, Research & Content Writing',
        'Priority notifications when high-reward tasks publish',
        'Detailed downloadable CSV earnings & transaction reports'
      ]),
      'Transparent monthly service subscription—not an investment or profit scheme. Cancel anytime from your profile; current cycle fees cover platform tools and verification access and are non-refundable once tasks are submitted. Rewards depend solely on approved work.',
      now
    );
  }

  const taskCount = (db.prepare('SELECT COUNT(*) as cnt FROM tasks').get() as { cnt: number }).cnt;
  if (taskCount === 0) {
    const insertTask = db.prepare(`
      INSERT INTO tasks (title, category, description, instructions_json, reward_pkr, required_plan, deadline, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `);

    const addDays = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    };

    insertTask.run(
      'Karachi Wholesale Pharmacy Directory Digitization',
      'Data Entry',
      'Standardize 45 verified pharmacy listings with city code, contact number, and street address into a clean structured table.',
      JSON.stringify([
        'Review the assigned vendor batch format: Name | Area | Phone (+92) | Timing.',
        'Format all phone numbers consistently using +92 3XX XXXXXXX or 021-XXXXXXXX.',
        'Verify zero duplicate entries and clean spelling of Clifton, Gulshan, and Saddar blocks.',
        'Paste the structured entries or upload a screenshot/CSV proof before the deadline.'
      ]),
      250,
      'starter',
      addDays(5),
      now
    );

    insertTask.run(
      'Urdu-to-English Handwritten Invoice Transcription',
      'Typing Jobs',
      'Transcribe 12 scanned retail supply receipts into plain, accurate English line items with quantities and PKR totals.',
      JSON.stringify([
        'Type each receipt header (Merchant Name, Date, City) on a new line.',
        'List item description, unit count, and PKR subtotal accurately.',
        'Double-check arithmetic totals against each receipt before submitting.',
        'Submit your transcribed summary text and attach verification screenshot.'
      ]),
      220,
      'starter',
      addDays(4),
      now
    );

    insertTask.run(
      'Corporate Policy Memo Layout & Formatting',
      'Document Formatting',
      'Reformat a 3-page raw HR policy draft into clean headings, numbered clauses, consistent margins, and table of contents.',
      JSON.stringify([
        'Apply consistent H1, H2, and numbered section hierarchy (1.1, 1.2).',
        'Align all signature blocks and date fields at the bottom of page 3.',
        'Ensure A4 page margins and clean typography without broken line wraps.',
        'Submit summary notes and upload an image preview of the formatted page.'
      ]),
      300,
      'starter',
      addDays(6),
      now
    );

    insertTask.run(
      'Monthly E-Commerce COD Reconciliation Sheet',
      'Excel Tasks',
      'Build a clean Excel reconciliation summary comparing 60 Cash-on-Delivery parcel statuses, courier fees, and net PKR payouts.',
      JSON.stringify([
        'Use SUMIFS and COUNTIF formulas to total Delivered vs Returned parcels by city.',
        'Highlight discrepancies greater than Rs. 50 PKR in a dedicated audit column.',
        'Include a top summary block showing Net Settlement in PKR.',
        'Provide your formula summary and attach a clear screenshot of the completed sheet.'
      ]),
      650,
      'premium',
      addDays(7),
      now
    );

    insertTask.run(
      'Pakistani EdTech Competitor Pricing Benchmark',
      'Research Tasks',
      'Compile an objective comparison table of 8 Pakistani online skill platforms covering fee structure, local payment options, and certificate offerings.',
      JSON.stringify([
        'Document each platform name, official URL, primary skill tracks, and PKR pricing.',
        'Note whether EasyPaisa, JazzCash, or bank transfer is supported.',
        'Write a 150-word factual synthesis of gaps observed for Urdu/English learners.',
        'Submit your structured research summary and source links.'
      ]),
      750,
      'premium',
      addDays(8),
      now
    );

    insertTask.run(
      'SME Guide: Preparing Clean Digital Invoices in Pakistan',
      'Content Writing',
      'Write a practical 700-word original guide helping Lahore and Islamabad freelancers structure professional PKR invoices.',
      JSON.stringify([
        'Include clear sections: Mandatory Invoice Fields, NTN/Tax Notes, Payment Terms, and Follow-Up Etiquette.',
        'Maintain clear, grounded business English suitable for Pakistani freelancers.',
        'Ensure 100% original human-written prose with zero copied filler.',
        'Paste your full article draft or upload your document preview for editorial review.'
      ]),
      850,
      'premium',
      addDays(9),
      now
    );
  }

  const paymentCount = (db.prepare('SELECT COUNT(*) as cnt FROM payment_settings').get() as { cnt: number }).cnt;
  if (paymentCount === 0) {
    const insertPayment = db.prepare(`
      INSERT INTO payment_settings (id, method_name, account_title, mobile_number, deposit_enabled, withdrawal_enabled, instructions, updated_at)
      VALUES (?, ?, ?, ?, 1, 1, ?, ?)
    `);
    insertPayment.run(
      'easypaisa',
      'EasyPaisa',
      'Ali Earns Official Account',
      '03450000000',
      'Send your PKR subscription deposit to this EasyPaisa wallet, then submit your Transaction ID and receipt screenshot.',
      now
    );
    insertPayment.run(
      'jazzcash',
      'JazzCash',
      'Ali Earns Official Account',
      '03000000000',
      'Send your PKR subscription deposit to this JazzCash wallet, then submit your Transaction ID and receipt screenshot.',
      now
    );
  } else {
    db.prepare(`
      UPDATE payment_settings
      SET account_title = 'Ali Earns Official Account'
      WHERE account_title = 'Ali Earns Demo Account'
    `).run();
    db.prepare(`
      UPDATE payment_settings
      SET instructions = 'Send your PKR subscription deposit to this ' || method_name || ' wallet, then submit your Transaction ID and receipt screenshot.'
      WHERE instructions LIKE 'Send simulated deposit amount%'
    `).run();
  }
}

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
