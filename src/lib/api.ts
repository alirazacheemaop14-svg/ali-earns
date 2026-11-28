import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import type {
  AdminOverviewPayload,
  AppNotification,
  DashboardPayload,
  DepositRequest,
  MarketplaceTask,
  MembershipPlan,
  PaymentMethodSetting,
  PlanId,
  ReferralRecord,
  TaskCategory,
  TaskSubmission,
  User,
  WalletTransaction,
  WithdrawalRequest,
} from '../types';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from './firebase';

export const BOOTSTRAP_ADMIN_EMAIL = 'alirazacheemaop14@gmail.com';
export const REFERRAL_BONUS_PKR = 200;
export const REFERRAL_STORAGE_KEY = 'ali_earns_ref';

export const DEFAULT_PLANS: MembershipPlan[] = [
  {
    id: 'starter',
    name: 'Starter Plan',
    tagline: '1 Daily Task · Rs. 50 Per Task (Rs. 50/day)',
    price_pkr: 300,
    daily_task_limit: 1,
    task_reward_pkr: 50,
    billing_cycle: 'Monthly Subscription',
    benefits: [
      'Dedicated Rs. 300 Starter Task Box unlocked daily',
      '1 simple daily task every day worth Rs. 50 PKR',
      'Instant daily reset at 12:00 AM Pakistan Time',
      'Withdraw earned PKR via EasyPaisa & JazzCash (Min Rs. 200)',
    ],
    cancellation_terms:
      'Transparent monthly service subscription—not an investment or profit scheme. Cancel anytime from your profile before the next billing cycle. Rewards credit upon verified daily task completion.',
    is_active: 1,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'silver',
    name: 'Silver Plan',
    tagline: '3 Daily Tasks · Rs. 75 Per Task (Rs. 225/day)',
    price_pkr: 700,
    daily_task_limit: 3,
    task_reward_pkr: 75,
    billing_cycle: 'Monthly Subscription',
    benefits: [
      'Dedicated Rs. 700 Silver Task Box unlocked daily',
      '3 simple daily tasks every day · Rs. 75 PKR per task',
      'Earn up to Rs. 225 PKR daily from verified tasks',
      'Fast EasyPaisa & JazzCash withdrawals + Rs. 200 referral bonus',
    ],
    cancellation_terms:
      'Transparent monthly service subscription—not an investment or profit scheme. Cancel anytime from your profile before the next billing cycle. Rewards credit upon verified daily task completion.',
    is_active: 1,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'gold',
    name: 'Gold Plan',
    tagline: '5 Daily Tasks · Rs. 100 Per Task (Rs. 500/day)',
    price_pkr: 1400,
    daily_task_limit: 5,
    task_reward_pkr: 100,
    billing_cycle: 'Monthly Subscription',
    benefits: [
      'Dedicated Rs. 1,400 Gold Task Box unlocked daily',
      '5 daily tasks every day · Rs. 100 PKR per task',
      'Earn up to Rs. 500 PKR daily from verified tasks',
      'Priority review queue + EasyPaisa & JazzCash payouts',
    ],
    cancellation_terms:
      'Transparent monthly service subscription—not an investment or profit scheme. Cancel anytime from your profile before the next billing cycle. Rewards credit upon verified daily task completion.',
    is_active: 1,
    updated_at: new Date().toISOString(),
  },
  {
    id: 'premium',
    name: 'Premium Plan',
    tagline: '7 Daily Tasks · Rs. 150 Per Task (Rs. 1,050/day)',
    price_pkr: 2200,
    daily_task_limit: 7,
    task_reward_pkr: 150,
    billing_cycle: 'Monthly Subscription',
    benefits: [
      'Dedicated Rs. 2,200 Premium Task Box unlocked daily',
      '7 high-value daily tasks every day · Rs. 150 PKR per task',
      'Earn up to Rs. 1,050 PKR daily across all categories',
      'Top-priority verification & downloadable CSV ledger reports',
    ],
    cancellation_terms:
      'Transparent monthly service subscription—not an investment or profit scheme. Cancel anytime from your profile before the next billing cycle. Rewards credit upon verified daily task completion.',
    is_active: 1,
    updated_at: new Date().toISOString(),
  },
];

export function getPlanDefaultMeta(planId: PlanId): MembershipPlan {
  return DEFAULT_PLANS.find((p) => p.id === planId) || DEFAULT_PLANS[0];
}

export function getTodayPktDateString(dateInput?: Date | string): string {
  try {
    const d = dateInput instanceof Date ? dateInput : dateInput ? new Date(dateInput) : new Date();
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const DEFAULT_PAYMENT_METHODS: PaymentMethodSetting[] = [
  {
    id: 'easypaisa',
    method_name: 'EasyPaisa',
    account_title: 'Ali Earns Official Account',
    mobile_number: '03450000000',
    deposit_enabled: 1,
    withdrawal_enabled: 1,
    instructions:
      'Send your PKR subscription deposit to this EasyPaisa wallet, then submit your Transaction ID and receipt screenshot.',
    updated_at: new Date().toISOString(),
  },
  {
    id: 'jazzcash',
    method_name: 'JazzCash',
    account_title: 'Ali Earns Official Account',
    mobile_number: '03000000000',
    deposit_enabled: 1,
    withdrawal_enabled: 1,
    instructions:
      'Send your PKR subscription deposit to this JazzCash wallet, then submit your Transaction ID and receipt screenshot.',
    updated_at: new Date().toISOString(),
  },
];

function futureDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const DEFAULT_SEED_TASKS: Array<Omit<MarketplaceTask, 'id' | 'created_at' | 'mySubmission'>> = [
  // Starter Plan (Rs. 300) — 1 Daily Task @ Rs. 50
  {
    title: 'Starter Box · Daily Quick Order Total Check',
    category: 'Data Entry',
    description:
      'Add these 3 order amounts and write the verified total in one clear line: Rs. 120 + Rs. 180 + Rs. 250.',
    instructions: [
      'Calculate the sum: 120 + 180 + 250.',
      'Write a clear answer line (minimum 15 characters) and submit.',
    ],
    reward_pkr: 50,
    required_plan: 'starter',
    deadline: futureDate(30),
    status: 'open',
  },

  // Silver Plan (Rs. 700) — 3 Daily Tasks @ Rs. 75 each
  {
    title: 'Silver Box #1 · Daily Customer Delivery Note Typing',
    category: 'Typing Jobs',
    description:
      'Type this clean Cash-on-Delivery confirmation message with your city name: "Order confirmed for Cash on Delivery within 48 hours."',
    instructions: [
      'Type the confirmation message accurately without typos.',
      'Add your city name at the end and submit.',
    ],
    reward_pkr: 75,
    required_plan: 'silver',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Silver Box #2 · Daily Product Title Capitalization',
    category: 'Document Formatting',
    description:
      'Rewrite this messy store listing title in clean Title Case: "samsung galaxy a15 128gb official pta approved box pack".',
    instructions: [
      'Capitalize the brand, model, storage, and PTA correctly.',
      'Submit the formatted title line with a brief note.',
    ],
    reward_pkr: 75,
    required_plan: 'silver',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Silver Box #3 · Daily +92 Mobile Number Formatting',
    category: 'Data Entry',
    description:
      'Convert these two Pakistani numbers into clean +92 format: "0300 1234567" and "0345-9876543".',
    instructions: [
      'Format both numbers as +923XXXXXXXXX without spaces or dashes.',
      'Paste both formatted numbers in one message and submit.',
    ],
    reward_pkr: 75,
    required_plan: 'silver',
    deadline: futureDate(30),
    status: 'open',
  },

  // Gold Plan (Rs. 1,400) — 5 Daily Tasks @ Rs. 100 each
  {
    title: 'Gold Box #1 · Daily COD Ledger Sum Verification',
    category: 'Excel Tasks',
    description:
      'Verify the daily Cash-on-Delivery total for 4 parcels: Rs. 1,250 + Rs. 850 + Rs. 2,100 + Rs. 600.',
    instructions: [
      'Calculate the combined PKR total for all 4 parcels.',
      'Write the breakdown and final total in one clear note.',
    ],
    reward_pkr: 100,
    required_plan: 'gold',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Gold Box #2 · Daily Net Profit Margin Check',
    category: 'Excel Tasks',
    description:
      'Find the net profit for 1 product: Cost = Rs. 850, Delivery = Rs. 150, Selling Price = Rs. 1,350.',
    instructions: [
      'Calculate Selling Price minus (Cost + Delivery).',
      'Submit a 1-line profit summary in PKR.',
    ],
    reward_pkr: 100,
    required_plan: 'gold',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Gold Box #3 · Daily Store Address Standardization',
    category: 'Data Entry',
    description:
      'Format this delivery address cleanly with proper commas and capitalization: "house 14 street 5 gulberg iii lahore punjab".',
    instructions: [
      'Capitalize House, Street, Gulberg III, Lahore, Punjab properly.',
      'Submit the cleaned delivery address line.',
    ],
    reward_pkr: 100,
    required_plan: 'gold',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Gold Box #4 · Daily Short Product Highlight Writing',
    category: 'Content Writing',
    description:
      'Write a clean 2-sentence highlight for wireless earbuds sold in Pakistan with Cash on Delivery.',
    instructions: [
      'Mention clear call quality, battery backup, and COD availability.',
      'Keep it crisp (2 short sentences) and submit.',
    ],
    reward_pkr: 100,
    required_plan: 'gold',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Gold Box #5 · Daily Invoice Reference Proofread',
    category: 'Document Formatting',
    description:
      'Check and rewrite this invoice memo cleanly: "inv-2045 paid via easypaisa rs 1400 verified lahore hub".',
    instructions: [
      'Format invoice ID uppercase (INV-2045) and capitalize EasyPaisa and Lahore Hub.',
      'Submit the polished invoice memo line.',
    ],
    reward_pkr: 100,
    required_plan: 'gold',
    deadline: futureDate(30),
    status: 'open',
  },

  // Premium Plan (Rs. 2,200) — 7 Daily Tasks @ Rs. 150 each
  {
    title: 'Premium Box #1 · Daily Wholesale Margin Comparison',
    category: 'Excel Tasks',
    description:
      'Compare two suppliers: Supplier A = Rs. 4,200 for 6 units; Supplier B = Rs. 4,500 for 6 units with free shipping (worth Rs. 450). Which is cheaper net?',
    instructions: [
      'Calculate net cost for Supplier A (including Rs. 450 shipping) vs Supplier B.',
      'State which supplier saves more and by how many PKR.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Premium Box #2 · Daily Courier Weight & Fee Check',
    category: 'Data Entry',
    description:
      'Calculate total shipping cost for 3 parcels at Rs. 220 base + Rs. 80 per extra kg: Parcel 1 (1kg), Parcel 2 (2kg), Parcel 3 (3kg).',
    instructions: [
      'Compute fee for each parcel separately and add the total.',
      'Write the 3 parcel charges and grand total in PKR.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Premium Box #3 · Daily City-Wise COD Directory Check',
    category: 'Research Tasks',
    description:
      'List 4 major Pakistani cities for nationwide Cash-on-Delivery coverage along with their province names.',
    instructions: [
      'Write 4 city-province pairs cleanly (e.g., Lahore - Punjab, Karachi - Sindh).',
      'Submit your formatted list.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Premium Box #4 · Daily E-Commerce Product Description',
    category: 'Content Writing',
    description:
      'Write a 2-sentence e-commerce listing description for a fast-charging 20,000mAh power bank in Pakistan.',
    instructions: [
      'Highlight fast USB-C charging, dual output, and warranty support.',
      'Submit 2 clear, persuasive sentences.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Premium Box #5 · Daily Support Confirmation Typing',
    category: 'Typing Jobs',
    description:
      'Type a polite 2-sentence customer support message confirming an EasyPaisa refund has been processed within 24 hours.',
    instructions: [
      'Keep the tone professional and reassuring.',
      'Include a placeholder Transaction Reference and submit.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Premium Box #6 · Daily Policy Summary Formatting',
    category: 'Document Formatting',
    description:
      'Summarize a 3-point Cash-on-Delivery return policy in clean numbered lines (7-day check, original packaging, receipt required).',
    instructions: [
      'Format all 3 conditions as clean numbered bullets 1, 2, 3.',
      'Submit the formatted return policy summary.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
  {
    title: 'Premium Box #7 · Daily Market Price Comparison Note',
    category: 'Research Tasks',
    description:
      'Compare a bundle offer (Price Rs. 3,300 for 3 shirts) against buying individually at Rs. 1,250 each and calculate total savings.',
    instructions: [
      'Calculate 3 × 1,250 minus 3,300.',
      'Write the bundle savings summary clearly in PKR.',
    ],
    reward_pkr: 150,
    required_plan: 'premium',
    deadline: futureDate(30),
    status: 'open',
  },
];

function toIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function toNullableIso(value: unknown): string | null {
  if (!value) return null;
  return toIso(value);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s-]/g, '').trim();
}

export function isValidPakistanPhone(phone: string): boolean {
  const clean = normalizePhone(phone);
  return /^(\+92|0)?3\d{9}$/.test(clean);
}

export function normalizeReferralCode(code?: string | null): string {
  return (code || '').trim().toUpperCase();
}

export function isValidReferralCode(code: string): boolean {
  return /^AE-[0-9]{5,8}$/.test(code);
}

export function normalizeReferralBaseUrl(raw?: string | null): string {
  return (raw || '').trim().replace(/\/+$/, '');
}

export function buildReferralLink(uniqueId: string, customBaseUrl?: string | null): string {
  const cleanCustom = normalizeReferralBaseUrl(customBaseUrl);
  const fallbackOrigin = typeof window !== 'undefined' ? window.location.origin.replace(/\/+$/, '') : '';
  const base = cleanCustom || fallbackOrigin;
  return `${base}/?ref=${uniqueId}`;
}

function parsePendingProfile(
  rawDisplayName: string | null
): { name: string; phone: string; referralCode?: string } | null {
  if (!rawDisplayName || !rawDisplayName.includes('|')) return null;
  const parts = rawDisplayName.split('|');
  const savedName = (parts[0] || '').trim();
  const savedPhone = (parts[1] || '').trim();
  const savedRef = normalizeReferralCode(parts[2]);
  if (!savedName || !savedPhone || !isValidPakistanPhone(savedPhone)) return null;
  return {
    name: savedName,
    phone: savedPhone,
    referralCode: isValidReferralCode(savedRef) ? savedRef : undefined,
  };
}

function getStoredReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = normalizeReferralCode(window.localStorage.getItem(REFERRAL_STORAGE_KEY));
    return isValidReferralCode(raw) ? raw : '';
  } catch {
    return '';
  }
}

function clearStoredReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(REFERRAL_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

function requireUid(): string {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Please sign in first.');
  }
  return current.uid;
}

async function checkIsAdmin(uid: string): Promise<boolean> {
  const currentEmail = auth.currentUser?.email?.toLowerCase();
  if (currentEmail === BOOTSTRAP_ADMIN_EMAIL && auth.currentUser?.emailVerified) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function ensureAdminDocAndCatalog(uid: string, email: string): Promise<void> {
  if (email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && auth.currentUser?.emailVerified) {
    const adminRef = doc(db, 'admins', uid);
    try {
      const snap = await getDoc(adminRef);
      if (!snap.exists()) {
        await setDoc(adminRef, {
          uid,
          email: email.toLowerCase(),
          created_at: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
    }
  }

  const isAdminUser = await checkIsAdmin(uid);
  if (!isAdminUser) return;

  try {
    const [starterSnap, silverSnap, goldSnap, premSnap] = await Promise.all([
      getDoc(doc(db, 'plans', 'starter')),
      getDoc(doc(db, 'plans', 'silver')),
      getDoc(doc(db, 'plans', 'gold')),
      getDoc(doc(db, 'plans', 'premium')),
    ]);

    const needs4PlanMigration =
      !starterSnap.exists() ||
      !silverSnap.exists() ||
      !goldSnap.exists() ||
      !premSnap.exists() ||
      !premSnap.data()?.daily_task_limit;

    if (needs4PlanMigration) {
      for (const p of DEFAULT_PLANS) {
        await setDoc(doc(db, 'plans', p.id), {
          id: p.id,
          name: p.name,
          tagline: p.tagline,
          price_pkr: p.price_pkr,
          daily_task_limit: p.daily_task_limit,
          task_reward_pkr: p.task_reward_pkr,
          billing_cycle: p.billing_cycle,
          benefits: p.benefits,
          cancellation_terms: p.cancellation_terms,
          is_active: p.is_active,
          updated_at: serverTimestamp(),
        });
      }

      // Migrate old 2-tier seed tasks to the 4-plan daily tasks (1/3/5/7)
      const existingTasks = await getDocs(collection(db, 'tasks'));
      const batch = writeBatch(db);
      existingTasks.docs.forEach((d) => batch.delete(d.ref));
      for (const t of DEFAULT_SEED_TASKS) {
        batch.set(doc(collection(db, 'tasks')), {
          ...t,
          created_at: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      const existingTasks = await getDocs(collection(db, 'tasks'));
      if (existingTasks.empty) {
        for (const t of DEFAULT_SEED_TASKS) {
          await addDoc(collection(db, 'tasks'), {
            ...t,
            created_at: serverTimestamp(),
          });
        }
      }
    }

    const easySnap = await getDoc(doc(db, 'payment_settings', 'easypaisa'));
    if (!easySnap.exists()) {
      for (const pm of DEFAULT_PAYMENT_METHODS) {
        await setDoc(doc(db, 'payment_settings', pm.id), {
          id: pm.id,
          method_name: pm.method_name,
          account_title: pm.account_title,
          mobile_number: pm.mobile_number,
          deposit_enabled: pm.deposit_enabled,
          withdrawal_enabled: pm.withdrawal_enabled,
          instructions: pm.instructions,
          updated_at: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'catalog_seed');
  }
}

async function hydrateUser(uid: string): Promise<User | null> {
  const userPath = `users/${uid}`;
  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }
  if (!profileSnap.exists()) return null;

  let email = auth.currentUser?.email || '';
  let phone = '';
  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (privSnap.exists()) {
      const pData = privSnap.data();
      email = String(pData.email || email);
      phone = String(pData.phone || '');
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${userPath}/private/info`);
  }

  const data = profileSnap.data();
  const adminFlag = await checkIsAdmin(uid);

  return {
    id: uid,
    uid,
    unique_id: String(data.unique_id),
    name: String(data.name),
    email,
    phone,
    role: adminFlag ? 'admin' : (data.role as 'member' | 'admin'),
    status: (data.status as 'active' | 'suspended') || 'active',
    plan_id: (data.plan_id as PlanId | null) || null,
    plan_status: (data.plan_status as 'none' | 'active' | 'cancelled') || 'none',
    plan_subscribed_at: toNullableIso(data.plan_subscribed_at),
    wallet_deposit_balance: Number(data.wallet_deposit_balance || 0),
    earned_approved_total: Number(data.earned_approved_total || 0),
    withdrawable_balance: Number(data.withdrawable_balance || 0),
    created_at: toIso(data.created_at),
  };
}

function generateUniqueMemberId(): string {
  const num = 10000 + Math.floor(Math.random() * 89999);
  return `AE-${num}`;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Please enable Email/Password under Authentication -> Sign-in method.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please switch to Sign In.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/weak-password':
      return 'Password is too weak. Please enter at least 8 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export const api = {
  async getPlans(): Promise<{ plans: MembershipPlan[] }> {
    try {
      const snap = await getDocs(collection(db, 'plans'));
      if (snap.empty) {
        return { plans: DEFAULT_PLANS };
      }
      const plans: MembershipPlan[] = snap.docs
        .map((d) => {
          const data = d.data();
          const planId = d.id as PlanId;
          const fallback = getPlanDefaultMeta(planId);
          return {
            id: planId,
            name: String(data.name || fallback.name),
            tagline: String(data.tagline || fallback.tagline),
            price_pkr: Number(data.price_pkr ?? fallback.price_pkr),
            daily_task_limit: Number(data.daily_task_limit ?? fallback.daily_task_limit),
            task_reward_pkr: Number(data.task_reward_pkr ?? fallback.task_reward_pkr),
            billing_cycle: String(data.billing_cycle || fallback.billing_cycle),
            benefits: Array.isArray(data.benefits) ? data.benefits.map(String) : fallback.benefits,
            cancellation_terms: String(data.cancellation_terms || fallback.cancellation_terms),
            is_active: Number(data.is_active ?? 1),
            updated_at: toIso(data.updated_at),
          };
        })
        .filter((p) => p.is_active === 1)
        .sort((a, b) => a.price_pkr - b.price_pkr);

      const hasAll4 = ['starter', 'silver', 'gold', 'premium'].every((id) =>
        plans.some((p) => p.id === id)
      );
      return { plans: hasAll4 ? plans : DEFAULT_PLANS };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'plans');
    }
  },

  async getPublicTasks(): Promise<{ tasks: MarketplaceTask[] }> {
    try {
      const q = query(collection(db, 'tasks'), where('status', '==', 'open'));
      const snap = await getDocs(q);
      if (snap.empty) {
        return {
          tasks: DEFAULT_SEED_TASKS.map((t, idx) => ({
            ...t,
            id: `preview-${idx}`,
            created_at: new Date().toISOString(),
          })),
        };
      }
      const tasks: MarketplaceTask[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title),
            category: data.category as TaskCategory,
            description: String(data.description),
            instructions: Array.isArray(data.instructions) ? data.instructions.map(String) : [],
            reward_pkr: Number(data.reward_pkr),
            required_plan: data.required_plan as PlanId,
            deadline: String(data.deadline),
            status: data.status as 'open' | 'closed',
            created_at: toIso(data.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 12);
      return { tasks };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'tasks');
    }
  },

  async getPaymentMethods(): Promise<{ paymentMethods: PaymentMethodSetting[] }> {
    try {
      const snap = await getDocs(collection(db, 'payment_settings'));
      if (snap.empty) {
        return { paymentMethods: DEFAULT_PAYMENT_METHODS };
      }
      const paymentMethods: PaymentMethodSetting[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id as 'easypaisa' | 'jazzcash',
            method_name: data.method_name as 'EasyPaisa' | 'JazzCash',
            account_title: String(data.account_title),
            mobile_number: String(data.mobile_number),
            deposit_enabled: Number(data.deposit_enabled ?? 1),
            withdrawal_enabled: Number(data.withdrawal_enabled ?? 1),
            instructions: String(data.instructions),
            updated_at: toIso(data.updated_at),
          };
        })
        .sort((a, b) => a.id.localeCompare(b.id));
      return { paymentMethods: paymentMethods.length > 0 ? paymentMethods : DEFAULT_PAYMENT_METHODS };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'payment_settings');
    }
  },

  async signInWithGoogle(requireAdminRole = false): Promise<
    | { status: 'authenticated'; user: User }
    | { status: 'needs_onboarding'; googleName: string; googleEmail: string; isAdminEmail: boolean }
  > {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const fbUser = cred.user;
    if (!fbUser.email || !fbUser.emailVerified) {
      await signOut(auth);
      throw new Error('A verified Google email address is required.');
    }

    const isAdminEmail = fbUser.email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
    if (isAdminEmail) {
      await ensureAdminDocAndCatalog(fbUser.uid, fbUser.email);
    }

    const existing = await hydrateUser(fbUser.uid);
    if (!existing) {
      if (requireAdminRole && !isAdminEmail) {
        await signOut(auth);
        throw new Error('This Google account does not have administrator privileges.');
      }
      return {
        status: 'needs_onboarding',
        googleName: fbUser.displayName || 'Ali Earns Member',
        googleEmail: fbUser.email.toLowerCase(),
        isAdminEmail,
      };
    }

    if (existing.status === 'suspended') {
      await signOut(auth);
      throw new Error('This account is currently suspended. Contact support for review.');
    }

    if (requireAdminRole && existing.role !== 'admin') {
      await signOut(auth);
      throw new Error('This Google account does not have administrator privileges.');
    }

    if (existing.role === 'admin') {
      await ensureAdminDocAndCatalog(fbUser.uid, fbUser.email);
    }

    return { status: 'authenticated', user: existing };
  },

  async signUpWithEmail(body: {
    name: string;
    email: string;
    phone: string;
    password: string;
    referralCode?: string;
  }): Promise<{ status: 'needs_verification'; email: string }> {
    const cleanName = body.name.replace(/\|/g, ' ').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      throw new Error('Full name must be between 2 and 80 characters.');
    }
    const cleanEmail = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    const cleanPhone = normalizePhone(body.phone);
    if (!isValidPakistanPhone(cleanPhone)) {
      throw new Error('Please enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).');
    }
    if (body.password.length < 8 || body.password.length > 128) {
      throw new Error('Password must be between 8 and 128 characters.');
    }
    const cleanRef = normalizeReferralCode(body.referralCode);
    if (cleanRef && !isValidReferralCode(cleanRef)) {
      throw new Error('Referral code must look like AE-12345 (or leave blank).');
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, body.password);
      const encodedProfile = cleanRef
        ? `${cleanName}|${cleanPhone}|${cleanRef}`
        : `${cleanName}|${cleanPhone}`;
      await updateProfile(cred.user, { displayName: encodedProfile });
      await sendEmailVerification(cred.user);
      return { status: 'needs_verification', email: cleanEmail };
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  },

  async signInWithEmail(body: {
    email: string;
    password: string;
    requireAdminRole?: boolean;
  }): Promise<
    | { status: 'authenticated'; user: User }
    | { status: 'needs_verification'; email: string }
    | { status: 'needs_onboarding'; googleName: string; googleEmail: string; isAdminEmail: boolean }
  > {
    const cleanEmail = body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!body.password) {
      throw new Error('Please enter your password.');
    }

    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, cleanEmail, body.password);
      await cred.user.reload();
      await cred.user.getIdToken(true);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }

    if (!cred.user.emailVerified) {
      return { status: 'needs_verification', email: cleanEmail };
    }

    const isAdminEmail = cleanEmail === BOOTSTRAP_ADMIN_EMAIL;
    if (isAdminEmail) {
      await ensureAdminDocAndCatalog(cred.user.uid, cleanEmail);
    }

    let existing = await hydrateUser(cred.user.uid);
    if (!existing) {
      const parsed = parsePendingProfile(cred.user.displayName);
      if (parsed) {
        const created = await api.completeOnboarding(parsed);
        await updateProfile(cred.user, { displayName: parsed.name }).catch(() => undefined);
        existing = created.user;
      }
    }

    if (!existing) {
      if (body.requireAdminRole && !isAdminEmail) {
        await signOut(auth);
        throw new Error('This account does not have administrator privileges.');
      }
      return {
        status: 'needs_onboarding',
        googleName: cred.user.displayName || 'Ali Earns Member',
        googleEmail: cleanEmail,
        isAdminEmail,
      };
    }

    if (existing.status === 'suspended') {
      await signOut(auth);
      throw new Error('This account is currently suspended. Contact support for review.');
    }

    if (body.requireAdminRole && existing.role !== 'admin') {
      await signOut(auth);
      throw new Error('This account does not have administrator privileges.');
    }

    if (existing.role === 'admin') {
      await ensureAdminDocAndCatalog(cred.user.uid, cleanEmail);
    }

    return { status: 'authenticated', user: existing };
  },

  async checkEmailVerificationAndComplete(): Promise<
    | { status: 'authenticated'; user: User }
    | { status: 'needs_onboarding'; googleName: string; googleEmail: string; isAdminEmail: boolean }
  > {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new Error('No active signup session found. Please sign in again.');
    }
    await fbUser.reload();
    await fbUser.getIdToken(true);

    if (!fbUser.emailVerified) {
      throw new Error('Email not verified yet. Open your email inbox (or Spam folder), tap the verification link, and try again.');
    }

    const email = fbUser.email.toLowerCase();
    const isAdminEmail = email === BOOTSTRAP_ADMIN_EMAIL;
    if (isAdminEmail) {
      await ensureAdminDocAndCatalog(fbUser.uid, email);
    }

    let existing = await hydrateUser(fbUser.uid);
    if (!existing) {
      const parsed = parsePendingProfile(fbUser.displayName);
      if (parsed) {
        const created = await api.completeOnboarding(parsed);
        await updateProfile(fbUser, { displayName: parsed.name }).catch(() => undefined);
        existing = created.user;
      }
    }

    if (!existing) {
      return {
        status: 'needs_onboarding',
        googleName: fbUser.displayName || 'Ali Earns Member',
        googleEmail: email,
        isAdminEmail,
      };
    }

    return { status: 'authenticated', user: existing };
  },

  async resendVerificationEmail(): Promise<void> {
    const fbUser = auth.currentUser;
    if (!fbUser) throw new Error('Please sign in first.');
    try {
      await sendEmailVerification(fbUser);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  },

  async sendPasswordReset(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  },

  async completeOnboarding(body: { name: string; phone: string; referralCode?: string }): Promise<{ user: User }> {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new Error('Please sign in first.');
    }
    const cleanName = body.name.replace(/\|/g, ' ').trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      throw new Error('Full name must be between 2 and 80 characters.');
    }
    const cleanPhone = normalizePhone(body.phone);
    if (!isValidPakistanPhone(cleanPhone)) {
      throw new Error('Please enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).');
    }

    const uid = fbUser.uid;
    const email = fbUser.email.toLowerCase();
    const isAdminEmail = email === BOOTSTRAP_ADMIN_EMAIL;
    if (isAdminEmail) {
      await ensureAdminDocAndCatalog(uid, email);
    }

    const existing = await hydrateUser(uid);
    if (existing) {
      return { user: existing };
    }

    let uniqueId = generateUniqueMemberId();
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const codeSnap = await getDoc(doc(db, 'referral_codes', uniqueId));
        if (!codeSnap.exists()) break;
        uniqueId = generateUniqueMemberId();
      } catch {
        break;
      }
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), {
        uid,
        unique_id: uniqueId,
        name: cleanName,
        role: 'member',
        status: 'active',
        plan_id: null,
        plan_status: 'none',
        plan_subscribed_at: null,
        wallet_deposit_balance: 0,
        earned_approved_total: 0,
        withdrawable_balance: 0,
        created_at: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'private', 'info'), {
        uid,
        email,
        phone: cleanPhone,
        updated_at: serverTimestamp(),
      });
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        user_id: uid,
        type: 'membership_update',
        title: 'Welcome to Ali Earns',
        message: `Your account (${uniqueId}) is ready. Choose a plan (Rs. 300, Rs. 700, Rs. 1,400, or Rs. 2,200) to unlock your daily tasks.`,
        is_read: 0,
        created_at: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    // Register member's own referral code directory record (users/{uid} must exist first)
    try {
      await setDoc(doc(db, 'referral_codes', uniqueId), {
        code: uniqueId,
        uid,
        owner_name: cleanName,
        created_at: serverTimestamp(),
      });
    } catch {
      // Non-fatal; ensureMyReferralCode retries on dashboard load
    }

    // Link referral record if signed up with a valid referrer code
    const candidateRef = normalizeReferralCode(body.referralCode) || getStoredReferralCode();
    if (candidateRef && isValidReferralCode(candidateRef) && candidateRef !== uniqueId) {
      try {
        const refCodeSnap = await getDoc(doc(db, 'referral_codes', candidateRef));
        if (refCodeSnap.exists()) {
          const referrerUid = String(refCodeSnap.data().uid || '');
          if (referrerUid && referrerUid !== uid) {
            await setDoc(doc(db, 'referrals', uid), {
              referred_uid: uid,
              referred_name: cleanName,
              referred_unique_id: uniqueId,
              referrer_uid: referrerUid,
              referrer_code: candidateRef,
              bonus_pkr: REFERRAL_BONUS_PKR,
              status: 'registered',
              plan_id: null,
              created_at: serverTimestamp(),
              rewarded_at: null,
            });
          }
        }
      } catch {
        // Non-fatal: do not block account onboarding if referral linking fails
      }
    }
    clearStoredReferralCode();

    const created = await hydrateUser(uid);
    if (!created) throw new Error('Failed to load created profile.');
    return { user: created };
  },

  async ensureMyReferralCode(user: User): Promise<void> {
    if (!isValidReferralCode(user.unique_id)) return;
    try {
      const codeRef = doc(db, 'referral_codes', user.unique_id);
      const snap = await getDoc(codeRef);
      if (!snap.exists()) {
        await setDoc(codeRef, {
          code: user.unique_id,
          uid: user.uid,
          owner_name: user.name,
          created_at: serverTimestamp(),
        });
      }
    } catch {
      // Ignore transient lookup/write issues
    }
  },

  async signOutSession(): Promise<void> {
    await signOut(auth);
  },

  async getCurrentUserProfile(): Promise<User | null> {
    const fbUser = auth.currentUser;
    if (!fbUser) return null;
    if (!fbUser.emailVerified) {
      await fbUser.reload().catch(() => undefined);
    }
    if (!fbUser.emailVerified) {
      return null;
    }
    await fbUser.getIdToken(true).catch(() => undefined);
    if (fbUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) {
      await ensureAdminDocAndCatalog(fbUser.uid, fbUser.email);
    }
    let existing = await hydrateUser(fbUser.uid);
    if (!existing) {
      const parsed = parsePendingProfile(fbUser.displayName);
      if (parsed) {
        const created = await api.completeOnboarding(parsed);
        await updateProfile(fbUser, { displayName: parsed.name }).catch(() => undefined);
        existing = created.user;
      }
    }
    return existing;
  },

  async updateProfile(body: { name: string; phone: string }): Promise<{ user: User }> {
    const uid = requireUid();
    const cleanName = body.name.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      throw new Error('Full name must be between 2 and 80 characters.');
    }
    const cleanPhone = normalizePhone(body.phone);
    if (!isValidPakistanPhone(cleanPhone)) {
      throw new Error('Please enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).');
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), { name: cleanName });
      batch.update(doc(db, 'users', uid, 'private', 'info'), {
        phone: cleanPhone,
        updated_at: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }

    const updated = await hydrateUser(uid);
    if (!updated) throw new Error('Profile not found.');
    return { user: updated };
  },

  async getDashboard(): Promise<DashboardPayload> {
    const uid = requireUid();
    const user = await hydrateUser(uid);
    if (!user) throw new Error('Member profile not found.');

    // Ensure existing members have a /referral_codes/{unique_id} doc so their referral link works
    void api.ensureMyReferralCode(user);

    let submissions: TaskSubmission[] = [];
    let deposits: DepositRequest[] = [];
    let withdrawals: WithdrawalRequest[] = [];
    let transactions: WalletTransaction[] = [];
    let referrals: ReferralRecord[] = [];
    let referralBaseUrl = '';

    try {
      const [subSnap, depSnap, wdrSnap, txSnap, refSnap, baseUrl] = await Promise.all([
        getDocs(query(collection(db, 'task_submissions'), where('user_id', '==', uid))),
        getDocs(query(collection(db, 'deposit_requests'), where('user_id', '==', uid))),
        getDocs(query(collection(db, 'withdrawal_requests'), where('user_id', '==', uid))),
        getDocs(query(collection(db, 'transactions'), where('user_id', '==', uid))),
        getDocs(query(collection(db, 'referrals'), where('referrer_uid', '==', uid))),
        api.getReferralBaseUrl(),
      ]);
      referralBaseUrl = baseUrl;

      submissions = subSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          task_id: String(x.task_id),
          user_id: String(x.user_id),
          proof_text: String(x.proof_text),
          proof_attachment_name: (x.proof_attachment_name as string | null) ?? null,
          proof_attachment_data: (x.proof_attachment_data as string | null) ?? null,
          status: x.status as 'pending' | 'approved' | 'rejected',
          admin_note: (x.admin_note as string | null) ?? null,
          submitted_at: toIso(x.submitted_at),
          reviewed_at: toNullableIso(x.reviewed_at),
          task_title: String(x.task_title || ''),
          task_category: String(x.task_category || ''),
          reward_pkr: Number(x.reward_pkr || 0),
        };
      });

      deposits = depSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            user_id: String(x.user_id),
            amount_pkr: Number(x.amount_pkr),
            method: x.method as 'EasyPaisa' | 'JazzCash',
            transaction_id: String(x.transaction_id),
            proof_name: (x.proof_name as string | null) ?? null,
            proof_data: (x.proof_data as string | null) ?? null,
            purpose: String(x.purpose),
            status: x.status as 'pending' | 'approved' | 'rejected',
            admin_note: (x.admin_note as string | null) ?? null,
            created_at: toIso(x.created_at),
            reviewed_at: toNullableIso(x.reviewed_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      withdrawals = wdrSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            user_id: String(x.user_id),
            amount_pkr: Number(x.amount_pkr),
            method: x.method as 'EasyPaisa' | 'JazzCash',
            account_holder_name: String(x.account_holder_name),
            wallet_number: String(x.wallet_number),
            status: x.status as 'pending' | 'approved' | 'rejected',
            admin_note: (x.admin_note as string | null) ?? null,
            created_at: toIso(x.created_at),
            reviewed_at: toNullableIso(x.reviewed_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      transactions = txSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            user_id: String(x.user_id),
            type: x.type as WalletTransaction['type'],
            amount_pkr: Number(x.amount_pkr),
            reference: String(x.reference),
            description: String(x.description),
            created_at: toIso(x.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      referrals = refSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            referred_uid: String(x.referred_uid),
            referred_name: String(x.referred_name),
            referred_unique_id: String(x.referred_unique_id),
            referrer_uid: String(x.referrer_uid),
            referrer_code: String(x.referrer_code),
            bonus_pkr: Number(x.bonus_pkr || REFERRAL_BONUS_PKR),
            status: (x.status as 'registered' | 'rewarded') || 'registered',
            plan_id: (x.plan_id as PlanId | null) || null,
            created_at: toIso(x.created_at),
            rewarded_at: toNullableIso(x.rewarded_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'dashboard');
    }

    const completedTasks = submissions.filter((s) => s.status === 'approved').length;
    const pendingTasks = submissions.filter((s) => s.status === 'pending').length;
    const rewardedReferrals = referrals.filter((r) => r.status === 'rewarded');
    const referralCount = rewardedReferrals.length;
    const totalReferralBonus = rewardedReferrals.reduce((acc, r) => acc + r.bonus_pkr, 0);

    const earningsSeries: DashboardPayload['earningsSeries'] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const dayIso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-PK', { month: 'short', day: 'numeric' });
      const earned = transactions
        .filter((t) => (t.type === 'task_reward' || t.type === 'referral_bonus') && t.created_at.slice(0, 10) === dayIso)
        .reduce((acc, t) => acc + t.amount_pkr, 0);
      const withdrawn = transactions
        .filter((t) => t.type === 'withdrawal_approved' && t.created_at.slice(0, 10) === dayIso)
        .reduce((acc, t) => acc + t.amount_pkr, 0);
      earningsSeries.push({ date: dayIso, label, earned, withdrawn });
    }

    return {
      user,
      stats: {
        totalApprovedEarnings: user.earned_approved_total,
        availableWithdrawalBalance: user.withdrawable_balance,
        walletDepositBalance: user.wallet_deposit_balance,
        completedTasks,
        pendingTasks,
        referralCount,
        totalReferralBonus,
      },
      earningsSeries,
      transactions,
      deposits,
      withdrawals,
      referrals,
      referralBaseUrl,
    };
  },

  async getReferralBaseUrl(): Promise<string> {
    try {
      const snap = await getDoc(doc(db, 'app_settings', 'public'));
      if (!snap.exists()) return '';
      return normalizeReferralBaseUrl(String(snap.data().referral_base_url || ''));
    } catch {
      return '';
    }
  },

  async getTasks(): Promise<{ tasks: MarketplaceTask[]; submissions: TaskSubmission[] }> {
    const uid = requireUid();
    try {
      const [taskSnap, subSnap] = await Promise.all([
        getDocs(collection(db, 'tasks')),
        getDocs(query(collection(db, 'task_submissions'), where('user_id', '==', uid))),
      ]);

      const todayPkt = getTodayPktDateString();

      const submissions: TaskSubmission[] = subSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            task_id: String(x.task_id),
            user_id: String(x.user_id),
            proof_text: String(x.proof_text),
            proof_attachment_name: (x.proof_attachment_name as string | null) ?? null,
            proof_attachment_data: (x.proof_attachment_data as string | null) ?? null,
            status: x.status as 'pending' | 'approved' | 'rejected',
            admin_note: (x.admin_note as string | null) ?? null,
            submitted_at: toIso(x.submitted_at),
            reviewed_at: toNullableIso(x.reviewed_at),
            task_title: String(x.task_title || ''),
            task_category: String(x.task_category || ''),
            reward_pkr: Number(x.reward_pkr || 0),
          };
        })
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));

      // Daily reset: only bind today's (PKT) submissions to the task cards so tasks reset every day
      const todaySubByTask = new Map<string, TaskSubmission>();
      for (const s of submissions) {
        if (getTodayPktDateString(s.submitted_at) === todayPkt && !todaySubByTask.has(s.task_id)) {
          todaySubByTask.set(s.task_id, s);
        }
      }

      const tasks: MarketplaceTask[] = taskSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title),
            category: data.category as TaskCategory,
            description: String(data.description),
            instructions: Array.isArray(data.instructions) ? data.instructions.map(String) : [],
            reward_pkr: Number(data.reward_pkr),
            required_plan: data.required_plan as PlanId,
            deadline: String(data.deadline),
            status: data.status as 'open' | 'closed',
            created_at: toIso(data.created_at),
            mySubmission: todaySubByTask.get(d.id) || null,
          };
        })
        .sort((a, b) => a.title.localeCompare(b.title));

      return { tasks, submissions };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'tasks');
    }
  },

  async submitTaskProof(
    taskId: string,
    body: { proofText: string; attachmentName?: string | null; attachmentData?: string | null }
  ): Promise<{ submissionId: string; message: string }> {
    const uid = requireUid();
    const user = await hydrateUser(uid);
    if (!user) throw new Error('Member profile not found.');
    if (user.status !== 'active') throw new Error('Account is suspended.');
    if (user.plan_status !== 'active' || !user.plan_id) {
      throw new Error('Activate a membership plan (Rs. 300, Rs. 700, Rs. 1,400, or Rs. 2,200) before submitting tasks.');
    }

    const proofText = body.proofText.trim();
    if (proofText.length < 15 || proofText.length > 5000) {
      throw new Error('Work summary must be between 15 and 5000 characters.');
    }

    let taskSnap;
    try {
      taskSnap = await getDoc(doc(db, 'tasks', taskId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `tasks/${taskId}`);
    }
    if (!taskSnap.exists()) throw new Error('Task not found.');
    const task = taskSnap.data();
    if (task.status !== 'open') throw new Error('This task is closed for submissions.');

    const requiredPlan = task.required_plan as PlanId;
    if (requiredPlan !== user.plan_id) {
      const reqMeta = getPlanDefaultMeta(requiredPlan);
      throw new Error(`This task belongs to the ${reqMeta.name} (Rs. ${reqMeta.price_pkr.toLocaleString('en-PK')}) box.`);
    }

    // Enforce per-day (PKT) task allowance and prevent duplicate same-day submissions
    const todayPkt = getTodayPktDateString();
    let userSubSnap;
    try {
      userSubSnap = await getDocs(query(collection(db, 'task_submissions'), where('user_id', '==', uid)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'task_submissions');
    }
    const todayActiveSubs = userSubSnap.docs.filter((d) => {
      const x = d.data();
      return getTodayPktDateString(toIso(x.submitted_at)) === todayPkt && x.status !== 'rejected';
    });

    if (todayActiveSubs.some((d) => String(d.data().task_id) === taskId)) {
      throw new Error('You have already completed this task today. Come back tomorrow!');
    }

    const planMeta = getPlanDefaultMeta(user.plan_id);
    let dailyLimit = planMeta.daily_task_limit;
    try {
      const pSnap = await getDoc(doc(db, 'plans', user.plan_id));
      if (pSnap.exists() && Number(pSnap.data().daily_task_limit) > 0) {
        dailyLimit = Number(pSnap.data().daily_task_limit);
      }
    } catch {
      // Fallback to planMeta.daily_task_limit
    }

    if (todayActiveSubs.length >= dailyLimit) {
      throw new Error(
        `Daily task limit reached (${todayActiveSubs.length}/${dailyLimit} tasks completed today for ${planMeta.name}). Come back tomorrow!`
      );
    }

    try {
      const ref = await addDoc(collection(db, 'task_submissions'), {
        task_id: taskId,
        task_title: String(task.title),
        task_category: String(task.category),
        reward_pkr: Number(task.reward_pkr),
        user_id: uid,
        user_name: user.name,
        user_unique_id: user.unique_id,
        proof_text: proofText,
        proof_attachment_name: body.attachmentName || null,
        proof_attachment_data: body.attachmentData || null,
        status: 'pending',
        admin_note: null,
        submitted_at: serverTimestamp(),
        reviewed_at: null,
      });
      return { submissionId: ref.id, message: 'Work proof submitted! Status is now Pending administrator review.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'task_submissions');
    }
  },

  async subscribePlan(planId: PlanId): Promise<{ user: User; message: string }> {
    const uid = requireUid();
    const fallbackMeta = getPlanDefaultMeta(planId);
    let planTitle = fallbackMeta.name;
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', uid);
        const planRef = doc(db, 'plans', planId);
        const refDocRef = doc(db, 'referrals', uid);
        const [uSnap, pSnap, refSnap] = await Promise.all([tx.get(userRef), tx.get(planRef), tx.get(refDocRef)]);
        if (!uSnap.exists()) throw new Error('Member profile not found.');
        if (!pSnap.exists()) throw new Error('Membership plan not initialized yet. Ask administrator to sign in.');

        const u = uSnap.data();
        const p = pSnap.data();
        planTitle = String(p.name || fallbackMeta.name);
        const price = Number(p.price_pkr);
        const currentBal = Number(u.wallet_deposit_balance || 0);
        if (currentBal < price) {
          throw new Error(
            `Insufficient approved deposit balance. Deposit at least Rs. ${price.toLocaleString('en-PK')} PKR via EasyPaisa or JazzCash first.`
          );
        }

        const shouldRewardReferrer =
          u.plan_status !== 'active' &&
          refSnap.exists() &&
          refSnap.data().status === 'registered';
        const referrerUid = shouldRewardReferrer ? String(refSnap.data().referrer_uid || '') : '';
        const referrerRef = referrerUid ? doc(db, 'users', referrerUid) : null;
        const referrerSnap = referrerRef ? await tx.get(referrerRef) : null;

        tx.update(userRef, {
          plan_id: planId,
          plan_status: 'active',
          plan_subscribed_at: serverTimestamp(),
          wallet_deposit_balance: currentBal - price,
        });

        const txRef = doc(collection(db, 'transactions'));
        tx.set(txRef, {
          user_id: uid,
          user_name: String(u.name),
          user_unique_id: String(u.unique_id),
          type: 'plan_subscription',
          amount_pkr: price,
          reference: `PLAN-${planId.toUpperCase()}`,
          description: `Activated ${planTitle} monthly service subscription`,
          created_at: serverTimestamp(),
        });

        const notifRef = doc(collection(db, 'notifications'));
        tx.set(notifRef, {
          user_id: uid,
          type: 'membership_update',
          title: `${planTitle} Activated`,
          message: `Your ${planTitle} subscription is active. Your daily task box is now unlocked.`,
          is_read: 0,
          created_at: serverTimestamp(),
        });

        if (shouldRewardReferrer && referrerRef && referrerSnap && referrerSnap.exists() && referrerSnap.data().status === 'active') {
          const rUser = referrerSnap.data();
          tx.update(refDocRef, {
            status: 'rewarded',
            plan_id: planId,
            rewarded_at: serverTimestamp(),
          });
          tx.update(referrerRef, {
            earned_approved_total: Number(rUser.earned_approved_total || 0) + REFERRAL_BONUS_PKR,
            withdrawable_balance: Number(rUser.withdrawable_balance || 0) + REFERRAL_BONUS_PKR,
          });
          tx.set(doc(collection(db, 'transactions')), {
            user_id: referrerUid,
            user_name: String(rUser.name),
            user_unique_id: String(rUser.unique_id),
            type: 'referral_bonus',
            amount_pkr: REFERRAL_BONUS_PKR,
            reference: `REF-${String(u.unique_id)}`,
            description: `Rs. ${REFERRAL_BONUS_PKR} referral bonus from ${String(u.name)} (${String(u.unique_id)}) activating ${planTitle}`,
            created_at: serverTimestamp(),
          });
          tx.set(doc(collection(db, 'notifications')), {
            user_id: referrerUid,
            type: 'referral_bonus',
            title: 'Rs. 200 Referral Bonus Credited!',
            message: `${String(u.name)} (${String(u.unique_id)}) activated ${planTitle} using your referral link. Rs. ${REFERRAL_BONUS_PKR} PKR has been added to your withdrawable balance.`,
            is_read: 0,
            created_at: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Insufficient')) throw err;
      if (err instanceof Error && err.message.startsWith('Membership plan')) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    const updated = await hydrateUser(uid);
    if (!updated) throw new Error('Member profile not found.');
    return { user: updated, message: `${planTitle} activated.` };
  },

  async cancelPlan(): Promise<{ user: User; message: string }> {
    const uid = requireUid();
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), { plan_status: 'cancelled' });
      batch.set(doc(collection(db, 'notifications')), {
        user_id: uid,
        type: 'membership_update',
        title: 'Subscription Renewal Cancelled',
        message: 'Your membership plan renewal has been cancelled. No future charges will apply.',
        is_read: 0,
        created_at: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }

    const updated = await hydrateUser(uid);
    if (!updated) throw new Error('Member profile not found.');
    return { user: updated, message: 'Membership renewal cancelled.' };
  },

  async createDeposit(body: {
    amountPkr: number;
    method: 'EasyPaisa' | 'JazzCash';
    transactionId: string;
    proofName?: string | null;
    proofData?: string | null;
    purpose?: string;
  }): Promise<{ depositId: string; message: string }> {
    const uid = requireUid();
    const user = await hydrateUser(uid);
    if (!user) throw new Error('Member profile not found.');

    const amount = Number(body.amountPkr);
    if (!Number.isFinite(amount) || amount < 100 || amount > 50000) {
      throw new Error('Deposit amount must be between Rs. 100 and Rs. 50,000 PKR.');
    }
    const txId = body.transactionId.trim();
    if (txId.length < 3 || txId.length > 64) {
      throw new Error('Please enter a valid Transaction ID (3-64 characters).');
    }

    try {
      const ref = await addDoc(collection(db, 'deposit_requests'), {
        user_id: uid,
        user_name: user.name,
        user_unique_id: user.unique_id,
        amount_pkr: Math.round(amount),
        method: body.method,
        transaction_id: txId,
        proof_name: body.proofName || null,
        proof_data: body.proofData || null,
        purpose: (body.purpose || 'wallet_topup').slice(0, 64),
        status: 'pending',
        admin_note: null,
        created_at: serverTimestamp(),
        reviewed_at: null,
      });
      return {
        depositId: ref.id,
        message: 'Deposit request submitted with Pending status. It will credit once verified by an administrator.',
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'deposit_requests');
    }
  },

  async createWithdrawal(body: {
    amountPkr: number;
    method: 'EasyPaisa' | 'JazzCash';
    accountHolderName: string;
    walletNumber: string;
  }): Promise<{ user: User; message: string }> {
    const uid = requireUid();
    const amount = Math.round(Number(body.amountPkr));
    if (!Number.isFinite(amount) || amount < 200 || amount > 100000) {
      throw new Error('Minimum withdrawal is Rs. 200 PKR.');
    }
    const holder = body.accountHolderName.trim();
    if (holder.length < 2 || holder.length > 80) {
      throw new Error('Account holder name must be between 2 and 80 characters.');
    }
    const cleanWallet = normalizePhone(body.walletNumber);
    if (!isValidPakistanPhone(cleanWallet)) {
      throw new Error('Please enter a valid Pakistani mobile wallet number (e.g. 03001234567).');
    }

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', uid);
        const uSnap = await tx.get(userRef);
        if (!uSnap.exists()) throw new Error('Member profile not found.');
        const u = uSnap.data();
        const available = Number(u.withdrawable_balance || 0);
        if (available < amount) {
          throw new Error(
            `Insufficient verified earned balance. Available: Rs. ${available.toLocaleString('en-PK')} PKR.`
          );
        }

        tx.update(userRef, {
          withdrawable_balance: available - amount,
        });

        const wdrRef = doc(collection(db, 'withdrawal_requests'));
        tx.set(wdrRef, {
          user_id: uid,
          user_name: String(u.name),
          user_unique_id: String(u.unique_id),
          amount_pkr: amount,
          method: body.method,
          account_holder_name: holder,
          wallet_number: cleanWallet,
          status: 'pending',
          admin_note: null,
          created_at: serverTimestamp(),
          reviewed_at: null,
        });

        const txRef = doc(collection(db, 'transactions'));
        tx.set(txRef, {
          user_id: uid,
          user_name: String(u.name),
          user_unique_id: String(u.unique_id),
          type: 'withdrawal_request',
          amount_pkr: amount,
          reference: `WDR-${wdrRef.id.slice(0, 8).toUpperCase()}`,
          description: `Requested ${body.method} payout to ${cleanWallet}`,
          created_at: serverTimestamp(),
        });
      });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Insufficient')) throw err;
      handleFirestoreError(err, OperationType.WRITE, 'withdrawal_requests');
    }

    const updated = await hydrateUser(uid);
    if (!updated) throw new Error('Member profile not found.');
    return {
      user: updated,
      message: 'Withdrawal request submitted! Status is Pending administrator disbursement review.',
    };
  },

  async getNotifications(): Promise<{ notifications: AppNotification[] }> {
    const uid = requireUid();
    try {
      const [personalSnap, globalSnap] = await Promise.all([
        getDocs(query(collection(db, 'notifications'), where('user_id', '==', uid))),
        getDocs(query(collection(db, 'notifications'), where('user_id', '==', 'all'))),
      ]);

      const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): AppNotification => {
        const x = d.data();
        return {
          id: d.id,
          user_id: String(x.user_id),
          type: x.type as AppNotification['type'],
          title: String(x.title),
          message: String(x.message),
          is_read: Number(x.is_read ?? 0),
          created_at: toIso(x.created_at),
        };
      };

      const notifications = [...personalSnap.docs.map(mapDoc), ...globalSnap.docs.map(mapDoc)].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      );
      return { notifications };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
    }
  },

  async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    const uid = requireUid();
    try {
      const snap = await getDocs(
        query(collection(db, 'notifications'), where('user_id', '==', uid), where('is_read', '==', 0))
      );
      if (snap.empty) return { ok: true };
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.update(d.ref, { is_read: 1 }));
      await batch.commit();
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  },

  // ---------- Administrator Operations ----------

  async getAdminOverview(): Promise<AdminOverviewPayload> {
    const uid = requireUid();
    const adminEmail = auth.currentUser?.email || '';
    await ensureAdminDocAndCatalog(uid, adminEmail);
    try {
      const [usersSnap, tasksSnap, subSnap, depSnap, wdrSnap, txSnap, refSnap, plansRes, pmRes, referralBaseUrl] =
        await Promise.all([
          getDocs(collection(db, 'users')),
          getDocs(collection(db, 'tasks')),
          getDocs(collection(db, 'task_submissions')),
          getDocs(collection(db, 'deposit_requests')),
          getDocs(collection(db, 'withdrawal_requests')),
          getDocs(collection(db, 'transactions')),
          getDocs(collection(db, 'referrals')),
          api.getPlans(),
          api.getPaymentMethods(),
          api.getReferralBaseUrl(),
        ]);

      const privateMap = new Map<string, { email: string; phone: string }>();
      await Promise.all(
        usersSnap.docs.map(async (uDoc) => {
          try {
            const priv = await getDoc(doc(db, 'users', uDoc.id, 'private', 'info'));
            if (priv.exists()) {
              const pd = priv.data();
              privateMap.set(uDoc.id, { email: String(pd.email || ''), phone: String(pd.phone || '') });
            }
          } catch {
            // Ignore missing private subdoc
          }
        })
      );

      const adminIdsSnap = await getDocs(collection(db, 'admins'));
      const adminSet = new Set(adminIdsSnap.docs.map((d) => d.id));

      const users: User[] = usersSnap.docs
        .map((d) => {
          const x = d.data();
          const priv = privateMap.get(d.id);
          const email = priv?.email || '';
          const isAdm = adminSet.has(d.id) || email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
          return {
            id: d.id,
            uid: d.id,
            unique_id: String(x.unique_id),
            name: String(x.name),
            email,
            phone: priv?.phone || '',
            role: isAdm ? ('admin' as const) : ('member' as const),
            status: (x.status as 'active' | 'suspended') || 'active',
            plan_id: (x.plan_id as PlanId | null) || null,
            plan_status: (x.plan_status as 'none' | 'active' | 'cancelled') || 'none',
            plan_subscribed_at: toNullableIso(x.plan_subscribed_at),
            wallet_deposit_balance: Number(x.wallet_deposit_balance || 0),
            earned_approved_total: Number(x.earned_approved_total || 0),
            withdrawable_balance: Number(x.withdrawable_balance || 0),
            created_at: toIso(x.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const userById = new Map(users.map((u) => [u.uid, u]));

      const tasks: MarketplaceTask[] = tasksSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            title: String(x.title),
            category: x.category as TaskCategory,
            description: String(x.description),
            instructions: Array.isArray(x.instructions) ? x.instructions.map(String) : [],
            reward_pkr: Number(x.reward_pkr),
            required_plan: x.required_plan as PlanId,
            deadline: String(x.deadline),
            status: x.status as 'open' | 'closed',
            created_at: toIso(x.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const submissions: TaskSubmission[] = subSnap.docs
        .map((d) => {
          const x = d.data();
          const owner = userById.get(String(x.user_id));
          return {
            id: d.id,
            task_id: String(x.task_id),
            user_id: String(x.user_id),
            proof_text: String(x.proof_text),
            proof_attachment_name: (x.proof_attachment_name as string | null) ?? null,
            proof_attachment_data: (x.proof_attachment_data as string | null) ?? null,
            status: x.status as 'pending' | 'approved' | 'rejected',
            admin_note: (x.admin_note as string | null) ?? null,
            submitted_at: toIso(x.submitted_at),
            reviewed_at: toNullableIso(x.reviewed_at),
            task_title: String(x.task_title || ''),
            task_category: String(x.task_category || ''),
            reward_pkr: Number(x.reward_pkr || 0),
            user_name: String(x.user_name || owner?.name || ''),
            user_unique_id: String(x.user_unique_id || owner?.unique_id || ''),
            user_email: owner?.email || '',
          };
        })
        .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));

      const deposits: DepositRequest[] = depSnap.docs
        .map((d) => {
          const x = d.data();
          const owner = userById.get(String(x.user_id));
          return {
            id: d.id,
            user_id: String(x.user_id),
            amount_pkr: Number(x.amount_pkr),
            method: x.method as 'EasyPaisa' | 'JazzCash',
            transaction_id: String(x.transaction_id),
            proof_name: (x.proof_name as string | null) ?? null,
            proof_data: (x.proof_data as string | null) ?? null,
            purpose: String(x.purpose),
            status: x.status as 'pending' | 'approved' | 'rejected',
            admin_note: (x.admin_note as string | null) ?? null,
            created_at: toIso(x.created_at),
            reviewed_at: toNullableIso(x.reviewed_at),
            user_name: String(x.user_name || owner?.name || ''),
            user_unique_id: String(x.user_unique_id || owner?.unique_id || ''),
            user_email: owner?.email || '',
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const withdrawals: WithdrawalRequest[] = wdrSnap.docs
        .map((d) => {
          const x = d.data();
          const owner = userById.get(String(x.user_id));
          return {
            id: d.id,
            user_id: String(x.user_id),
            amount_pkr: Number(x.amount_pkr),
            method: x.method as 'EasyPaisa' | 'JazzCash',
            account_holder_name: String(x.account_holder_name),
            wallet_number: String(x.wallet_number),
            status: x.status as 'pending' | 'approved' | 'rejected',
            admin_note: (x.admin_note as string | null) ?? null,
            created_at: toIso(x.created_at),
            reviewed_at: toNullableIso(x.reviewed_at),
            user_name: String(x.user_name || owner?.name || ''),
            user_unique_id: String(x.user_unique_id || owner?.unique_id || ''),
            user_email: owner?.email || '',
            earned_approved_total: owner?.earned_approved_total || 0,
            withdrawable_balance: owner?.withdrawable_balance || 0,
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const transactions: WalletTransaction[] = txSnap.docs
        .map((d) => {
          const x = d.data();
          const owner = userById.get(String(x.user_id));
          return {
            id: d.id,
            user_id: String(x.user_id),
            type: x.type as WalletTransaction['type'],
            amount_pkr: Number(x.amount_pkr),
            reference: String(x.reference),
            description: String(x.description),
            created_at: toIso(x.created_at),
            user_name: String(x.user_name || owner?.name || ''),
            user_unique_id: String(x.user_unique_id || owner?.unique_id || ''),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const currentAdminUser = userById.get(uid);
      if (currentAdminUser) {
        void api.ensureMyReferralCode(currentAdminUser);
      }

      const referrals: ReferralRecord[] = refSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            referred_uid: String(x.referred_uid),
            referred_name: String(x.referred_name),
            referred_unique_id: String(x.referred_unique_id),
            referrer_uid: String(x.referrer_uid),
            referrer_code: String(x.referrer_code),
            bonus_pkr: Number(x.bonus_pkr || REFERRAL_BONUS_PKR),
            status: (x.status as 'registered' | 'rewarded') || 'registered',
            plan_id: (x.plan_id as PlanId | null) || null,
            created_at: toIso(x.created_at),
            rewarded_at: toNullableIso(x.rewarded_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const membersOnly = users.filter((u) => u.role !== 'admin');

      return {
        stats: {
          membersCount: membersOnly.length,
          activeSubsCount: membersOnly.filter((u) => u.plan_status === 'active').length,
          openTasksCount: tasks.filter((t) => t.status === 'open').length,
          pendingWorkCount: submissions.filter((s) => s.status === 'pending').length,
          pendingDepositsCount: deposits.filter((d) => d.status === 'pending').length,
          pendingWithdrawalsCount: withdrawals.filter((w) => w.status === 'pending').length,
          totalRewardsPaid: submissions
            .filter((s) => s.status === 'approved')
            .reduce((acc, s) => acc + Number(s.reward_pkr || 0), 0),
          totalApprovedDeposits: deposits
            .filter((d) => d.status === 'approved')
            .reduce((acc, d) => acc + Number(d.amount_pkr || 0), 0),
        },
        users,
        tasks,
        submissions,
        deposits,
        withdrawals,
        transactions,
        plans: plansRes.plans,
        paymentMethods: pmRes.paymentMethods,
        referrals,
        referralBaseUrl,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_overview');
    }
  },

  async setUserStatus(userId: string, status: 'active' | 'suspended'): Promise<{ ok: boolean; status: string }> {
    try {
      await updateDoc(doc(db, 'users', userId), { status });
      return { ok: true, status };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  },

  async createTask(body: {
    title: string;
    category: TaskCategory;
    description: string;
    instructions: string[];
    rewardPkr: number;
    requiredPlan: PlanId;
    deadline: string;
  }): Promise<{ taskId: string; message: string }> {
    const title = body.title.trim();
    const description = body.description.trim();
    const reward = Math.round(Number(body.rewardPkr));
    const instructions = body.instructions.map((s) => s.trim()).filter(Boolean).slice(0, 15);
    if (title.length < 5 || title.length > 160) throw new Error('Task title must be 5-160 characters.');
    if (description.length < 10 || description.length > 2000) throw new Error('Task description must be 10-2000 characters.');
    if (instructions.length === 0) throw new Error('Add at least one step-by-step instruction.');
    if (!Number.isFinite(reward) || reward < 20 || reward > 50000) throw new Error('Reward must be Rs. 20 – Rs. 50,000 PKR.');

    try {
      const taskRef = doc(collection(db, 'tasks'));
      const batch = writeBatch(db);
      batch.set(taskRef, {
        title,
        category: body.category,
        description,
        instructions,
        reward_pkr: reward,
        required_plan: body.requiredPlan,
        deadline: body.deadline,
        status: 'open',
        created_at: serverTimestamp(),
      });
      const planMeta = getPlanDefaultMeta(body.requiredPlan);
      batch.set(doc(collection(db, 'notifications')), {
        user_id: 'all',
        type: 'task_new',
        title: `New ${body.category} Task`,
        message: `${title} (${planMeta.name} · Rs. ${reward.toLocaleString('en-PK')} PKR) is now open.`,
        is_read: 0,
        created_at: serverTimestamp(),
      });
      await batch.commit();
      return { taskId: taskRef.id, message: 'Task published.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tasks');
    }
  },

  async updateTask(
    taskId: string,
    body: {
      title: string;
      category: TaskCategory;
      description: string;
      instructions: string[];
      rewardPkr: number;
      requiredPlan: PlanId;
      deadline: string;
      status: 'open' | 'closed';
    }
  ): Promise<{ ok: boolean }> {
    const instructions = body.instructions.map((s) => s.trim()).filter(Boolean).slice(0, 15);
    try {
      await updateDoc(doc(db, 'tasks', taskId), {
        title: body.title.trim(),
        category: body.category,
        description: body.description.trim(),
        instructions,
        reward_pkr: Math.round(Number(body.rewardPkr)),
        required_plan: body.requiredPlan,
        deadline: body.deadline,
        status: body.status,
      });
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
    }
  },

  async deleteTask(taskId: string): Promise<{ ok: boolean }> {
    try {
      await deleteDoc(doc(db, 'tasks', taskId));
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
    }
  },

  async replaceWithSimpleDailyTasks(): Promise<{ ok: boolean; count: number }> {
    try {
      for (const p of DEFAULT_PLANS) {
        await setDoc(doc(db, 'plans', p.id), {
          id: p.id,
          name: p.name,
          tagline: p.tagline,
          price_pkr: p.price_pkr,
          daily_task_limit: p.daily_task_limit,
          task_reward_pkr: p.task_reward_pkr,
          billing_cycle: p.billing_cycle,
          benefits: p.benefits,
          cancellation_terms: p.cancellation_terms,
          is_active: p.is_active,
          updated_at: serverTimestamp(),
        });
      }

      const existingSnap = await getDocs(collection(db, 'tasks'));
      const batch = writeBatch(db);
      existingSnap.docs.forEach((d) => batch.delete(d.ref));
      for (const t of DEFAULT_SEED_TASKS) {
        const ref = doc(collection(db, 'tasks'));
        batch.set(ref, {
          ...t,
          deadline: futureDate(30),
          created_at: serverTimestamp(),
        });
      }
      batch.set(doc(collection(db, 'notifications')), {
        user_id: 'all',
        type: 'task_new',
        title: '4-Plan Daily Task Boxes Updated',
        message: 'Daily tasks updated: Starter (1×Rs.50), Silver (3×Rs.75), Gold (5×Rs.100), and Premium (7×Rs.150).',
        is_read: 0,
        created_at: serverTimestamp(),
      });
      await batch.commit();
      return { ok: true, count: DEFAULT_SEED_TASKS.length };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'tasks');
    }
  },

  async reviewSubmission(id: string, decision: 'approved' | 'rejected', adminNote: string): Promise<{ ok: boolean }> {
    try {
      await runTransaction(db, async (tx) => {
        const subRef = doc(db, 'task_submissions', id);
        const subSnap = await tx.get(subRef);
        if (!subSnap.exists()) throw new Error('Submission not found.');
        const sub = subSnap.data();
        if (sub.status !== 'pending') throw new Error('Submission has already been reviewed.');

        const userRef = doc(db, 'users', String(sub.user_id));
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Member not found.');
        const u = userSnap.data();

        const reward = Number(sub.reward_pkr || 0);
        tx.update(subRef, {
          status: decision,
          admin_note: adminNote.trim() || null,
          reviewed_at: serverTimestamp(),
        });

        if (decision === 'approved') {
          tx.update(userRef, {
            earned_approved_total: Number(u.earned_approved_total || 0) + reward,
            withdrawable_balance: Number(u.withdrawable_balance || 0) + reward,
          });
          tx.set(doc(collection(db, 'transactions')), {
            user_id: String(sub.user_id),
            user_name: String(u.name),
            user_unique_id: String(u.unique_id),
            type: 'task_reward',
            amount_pkr: reward,
            reference: `TASK-${id.slice(0, 8).toUpperCase()}`,
            description: `Approved reward for "${String(sub.task_title)}"`,
            created_at: serverTimestamp(),
          });
          tx.set(doc(collection(db, 'notifications')), {
            user_id: String(sub.user_id),
            type: 'task_approved',
            title: 'Task Approved & Reward Credited',
            message: `Your work for "${String(sub.task_title)}" was approved. Rs. ${reward.toLocaleString('en-PK')} PKR added to your withdrawable balance.`,
            is_read: 0,
            created_at: serverTimestamp(),
          });
        } else {
          tx.set(doc(collection(db, 'notifications')), {
            user_id: String(sub.user_id),
            type: 'task_rejected',
            title: 'Task Submission Rejected',
            message: `Your submission for "${String(sub.task_title)}" was rejected.${adminNote.trim() ? ` Note: ${adminNote.trim()}` : ''}`,
            is_read: 0,
            created_at: serverTimestamp(),
          });
        }
      });
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `task_submissions/${id}`);
    }
  },

  async reviewDeposit(id: string, decision: 'approved' | 'rejected', adminNote: string): Promise<{ ok: boolean; autoActivatedPlan?: PlanId | null }> {
    let autoActivatedPlan: PlanId | null = null;
    try {
      await runTransaction(db, async (tx) => {
        const depRef = doc(db, 'deposit_requests', id);
        const depSnap = await tx.get(depRef);
        if (!depSnap.exists()) throw new Error('Deposit request not found.');
        const dep = depSnap.data();
        if (dep.status !== 'pending') throw new Error('Deposit has already been reviewed.');

        const targetUid = String(dep.user_id);
        const userRef = doc(db, 'users', targetUid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Member not found.');
        const u = userSnap.data();

        const purpose = String(dep.purpose || '');
        const intendedPlanId: PlanId | null =
          purpose === 'plan_starter'
            ? 'starter'
            : purpose === 'plan_silver'
              ? 'silver'
              : purpose === 'plan_gold'
                ? 'gold'
                : purpose === 'plan_premium'
                  ? 'premium'
                  : null;
        const planSnap = intendedPlanId ? await tx.get(doc(db, 'plans', intendedPlanId)) : null;

        const amount = Number(dep.amount_pkr || 0);
        const newDepositBalance = Number(u.wallet_deposit_balance || 0) + amount;

        const fallbackPlan = intendedPlanId ? getPlanDefaultMeta(intendedPlanId) : null;
        const planPrice =
          planSnap && planSnap.exists()
            ? Number(planSnap.data().price_pkr)
            : fallbackPlan?.price_pkr ?? 300;
        const planName =
          planSnap && planSnap.exists()
            ? String(planSnap.data().name)
            : fallbackPlan?.name ?? 'Starter Plan';

        const shouldAutoActivate = Boolean(decision === 'approved' && intendedPlanId && newDepositBalance >= planPrice);

        const refDocRef = doc(db, 'referrals', targetUid);
        const refSnap = shouldAutoActivate && u.plan_status !== 'active' ? await tx.get(refDocRef) : null;
        const refData = refSnap && refSnap.exists() ? refSnap.data() : null;
        const shouldRewardReferrer = Boolean(refData && refData.status === 'registered');
        const referrerUid = shouldRewardReferrer && refData ? String(refData.referrer_uid || '') : '';
        const referrerRef = referrerUid ? doc(db, 'users', referrerUid) : null;
        const referrerSnap = referrerRef ? await tx.get(referrerRef) : null;

        tx.update(depRef, {
          status: decision,
          admin_note: adminNote.trim() || null,
          reviewed_at: serverTimestamp(),
        });

        if (decision === 'approved') {
          if (shouldAutoActivate && intendedPlanId) {
            autoActivatedPlan = intendedPlanId;
            tx.update(userRef, {
              wallet_deposit_balance: newDepositBalance - planPrice,
              plan_id: intendedPlanId,
              plan_status: 'active',
              plan_subscribed_at: serverTimestamp(),
            });
          } else {
            tx.update(userRef, {
              wallet_deposit_balance: newDepositBalance,
            });
          }

          tx.set(doc(collection(db, 'transactions')), {
            user_id: targetUid,
            user_name: String(u.name),
            user_unique_id: String(u.unique_id),
            type: 'deposit_approved',
            amount_pkr: amount,
            reference: String(dep.transaction_id),
            description: `Approved ${String(dep.method)} subscription deposit`,
            created_at: serverTimestamp(),
          });

          if (shouldAutoActivate && intendedPlanId) {
            tx.set(doc(collection(db, 'transactions')), {
              user_id: targetUid,
              user_name: String(u.name),
              user_unique_id: String(u.unique_id),
              type: 'plan_subscription',
              amount_pkr: planPrice,
              reference: `PLAN-${intendedPlanId.toUpperCase()}`,
              description: `Activated ${planName} monthly service subscription`,
              created_at: serverTimestamp(),
            });

            if (shouldRewardReferrer && referrerRef && referrerSnap && referrerSnap.exists() && referrerSnap.data().status === 'active') {
              const rUser = referrerSnap.data();
              tx.update(refDocRef, {
                status: 'rewarded',
                plan_id: intendedPlanId,
                rewarded_at: serverTimestamp(),
              });
              tx.update(referrerRef, {
                earned_approved_total: Number(rUser.earned_approved_total || 0) + REFERRAL_BONUS_PKR,
                withdrawable_balance: Number(rUser.withdrawable_balance || 0) + REFERRAL_BONUS_PKR,
              });
              tx.set(doc(collection(db, 'transactions')), {
                user_id: referrerUid,
                user_name: String(rUser.name),
                user_unique_id: String(rUser.unique_id),
                type: 'referral_bonus',
                amount_pkr: REFERRAL_BONUS_PKR,
                reference: `REF-${String(u.unique_id)}`,
                description: `Rs. ${REFERRAL_BONUS_PKR} referral bonus from ${String(u.name)} (${String(u.unique_id)}) activating ${planName}`,
                created_at: serverTimestamp(),
              });
              tx.set(doc(collection(db, 'notifications')), {
                user_id: referrerUid,
                type: 'referral_bonus',
                title: 'Rs. 200 Referral Bonus Credited!',
                message: `${String(u.name)} (${String(u.unique_id)}) activated ${planName} using your referral link. Rs. ${REFERRAL_BONUS_PKR} PKR has been added to your withdrawable balance.`,
                is_read: 0,
                created_at: serverTimestamp(),
              });
            }
          }

          tx.set(doc(collection(db, 'notifications')), {
            user_id: targetUid,
            type: shouldAutoActivate ? 'membership_update' : 'deposit_status',
            title: shouldAutoActivate ? `Deposit Approved & ${planName} Activated` : 'Deposit Approved',
            message: shouldAutoActivate
              ? `Your ${String(dep.method)} deposit of Rs. ${amount.toLocaleString('en-PK')} PKR (${String(dep.transaction_id)}) was approved and your ${planName} is now active!`
              : `Your ${String(dep.method)} deposit of Rs. ${amount.toLocaleString('en-PK')} PKR (${String(dep.transaction_id)}) has been approved.`,
            is_read: 0,
            created_at: serverTimestamp(),
          });
        } else {
          tx.set(doc(collection(db, 'notifications')), {
            user_id: targetUid,
            type: 'deposit_status',
            title: 'Deposit Rejected',
            message: `Your ${String(dep.method)} deposit of Rs. ${amount.toLocaleString('en-PK')} PKR was rejected.${adminNote.trim() ? ` Note: ${adminNote.trim()}` : ''}`,
            is_read: 0,
            created_at: serverTimestamp(),
          });
        }
      });
      return { ok: true, autoActivatedPlan };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `deposit_requests/${id}`);
    }
  },

  async adminActivateMemberPlan(userId: string, planId: PlanId): Promise<{ ok: boolean; message: string }> {
    try {
      const fallbackPlan = getPlanDefaultMeta(planId);
      let activatedName = fallbackPlan.name;
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', userId);
        const planRef = doc(db, 'plans', planId);
        const refDocRef = doc(db, 'referrals', userId);
        const [uSnap, pSnap, refSnap] = await Promise.all([tx.get(userRef), tx.get(planRef), tx.get(refDocRef)]);
        if (!uSnap.exists()) throw new Error('Member not found.');
        const u = uSnap.data();

        if (u.plan_status === 'active' && u.plan_id === planId) {
          throw new Error('This plan is already active for this member.');
        }

        const planPrice = pSnap.exists() ? Number(pSnap.data().price_pkr) : fallbackPlan.price_pkr;
        activatedName = pSnap.exists() ? String(pSnap.data().name) : activatedName;
        const currentBal = Number(u.wallet_deposit_balance || 0);

        if (currentBal < planPrice) {
          throw new Error(
            `Member needs at least Rs. ${planPrice.toLocaleString('en-PK')} PKR approved deposit balance (current: Rs. ${currentBal.toLocaleString('en-PK')}).`
          );
        }

        const shouldRewardReferrer =
          u.plan_status !== 'active' &&
          refSnap.exists() &&
          refSnap.data().status === 'registered';
        const referrerUid = shouldRewardReferrer ? String(refSnap.data().referrer_uid || '') : '';
        const referrerRef = referrerUid ? doc(db, 'users', referrerUid) : null;
        const referrerSnap = referrerRef ? await tx.get(referrerRef) : null;

        tx.update(userRef, {
          plan_id: planId,
          plan_status: 'active',
          plan_subscribed_at: serverTimestamp(),
          wallet_deposit_balance: currentBal - planPrice,
        });

        tx.set(doc(collection(db, 'transactions')), {
          user_id: userId,
          user_name: String(u.name),
          user_unique_id: String(u.unique_id),
          type: 'plan_subscription',
          amount_pkr: planPrice,
          reference: `PLAN-${planId.toUpperCase()}`,
          description: `Activated ${activatedName} by administrator`,
          created_at: serverTimestamp(),
        });

        tx.set(doc(collection(db, 'notifications')), {
          user_id: userId,
          type: 'membership_update',
          title: `${activatedName} Activated`,
          message: `Your ${activatedName} is now active. Eligible task submissions are unlocked.`,
          is_read: 0,
          created_at: serverTimestamp(),
        });

        if (shouldRewardReferrer && referrerRef && referrerSnap && referrerSnap.exists() && referrerSnap.data().status === 'active') {
          const rUser = referrerSnap.data();
          tx.update(refDocRef, {
            status: 'rewarded',
            plan_id: planId,
            rewarded_at: serverTimestamp(),
          });
          tx.update(referrerRef, {
            earned_approved_total: Number(rUser.earned_approved_total || 0) + REFERRAL_BONUS_PKR,
            withdrawable_balance: Number(rUser.withdrawable_balance || 0) + REFERRAL_BONUS_PKR,
          });
          tx.set(doc(collection(db, 'transactions')), {
            user_id: referrerUid,
            user_name: String(rUser.name),
            user_unique_id: String(rUser.unique_id),
            type: 'referral_bonus',
            amount_pkr: REFERRAL_BONUS_PKR,
            reference: `REF-${String(u.unique_id)}`,
            description: `Rs. ${REFERRAL_BONUS_PKR} referral bonus from ${String(u.name)} (${String(u.unique_id)}) activating ${activatedName}`,
            created_at: serverTimestamp(),
          });
          tx.set(doc(collection(db, 'notifications')), {
            user_id: referrerUid,
            type: 'referral_bonus',
            title: 'Rs. 200 Referral Bonus Credited!',
            message: `${String(u.name)} (${String(u.unique_id)}) activated ${activatedName} using your referral link. Rs. ${REFERRAL_BONUS_PKR} PKR has been added to your withdrawable balance.`,
            is_read: 0,
            created_at: serverTimestamp(),
          });
        }
      });
      return { ok: true, message: `${activatedName} activated for member.` };
    } catch (err) {
      if (err instanceof Error && (err.message.startsWith('Member ') || err.message.startsWith('This plan'))) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `users/${userId}`);
    }
  },

  async reviewWithdrawal(id: string, decision: 'approved' | 'rejected', adminNote: string): Promise<{ ok: boolean }> {
    try {
      await runTransaction(db, async (tx) => {
        const wdrRef = doc(db, 'withdrawal_requests', id);
        const wdrSnap = await tx.get(wdrRef);
        if (!wdrSnap.exists()) throw new Error('Withdrawal request not found.');
        const wdr = wdrSnap.data();
        if (wdr.status !== 'pending') throw new Error('Withdrawal has already been reviewed.');

        const userRef = doc(db, 'users', String(wdr.user_id));
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Member not found.');
        const u = userSnap.data();

        const amount = Number(wdr.amount_pkr || 0);
        tx.update(wdrRef, {
          status: decision,
          admin_note: adminNote.trim() || null,
          reviewed_at: serverTimestamp(),
        });

        if (decision === 'approved') {
          tx.set(doc(collection(db, 'transactions')), {
            user_id: String(wdr.user_id),
            user_name: String(u.name),
            user_unique_id: String(u.unique_id),
            type: 'withdrawal_approved',
            amount_pkr: amount,
            reference: `PAY-${id.slice(0, 8).toUpperCase()}`,
            description: `Approved ${String(wdr.method)} payout to ${String(wdr.wallet_number)}`,
            created_at: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            withdrawable_balance: Number(u.withdrawable_balance || 0) + amount,
          });
          tx.set(doc(collection(db, 'transactions')), {
            user_id: String(wdr.user_id),
            user_name: String(u.name),
            user_unique_id: String(u.unique_id),
            type: 'withdrawal_refund',
            amount_pkr: amount,
            reference: `REF-${id.slice(0, 8).toUpperCase()}`,
            description: `Refunded rejected ${String(wdr.method)} withdrawal request`,
            created_at: serverTimestamp(),
          });
        }

        tx.set(doc(collection(db, 'notifications')), {
          user_id: String(wdr.user_id),
          type: 'withdrawal_status',
          title: `Withdrawal ${decision === 'approved' ? 'Approved' : 'Rejected & Refunded'}`,
          message:
            decision === 'approved'
              ? `Your ${String(wdr.method)} withdrawal of Rs. ${amount.toLocaleString('en-PK')} PKR to ${String(wdr.wallet_number)} has been approved.`
              : `Your withdrawal of Rs. ${amount.toLocaleString('en-PK')} PKR was rejected and returned to your earned balance.${adminNote.trim() ? ` Note: ${adminNote.trim()}` : ''}`,
          is_read: 0,
          created_at: serverTimestamp(),
        });
      });
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `withdrawal_requests/${id}`);
    }
  },

  async updatePlan(
    planId: PlanId,
    body: {
      name: string;
      tagline: string;
      pricePkr: number;
      dailyTaskLimit: number;
      taskRewardPkr: number;
      benefits: string[];
      cancellationTerms: string;
    }
  ): Promise<{ ok: boolean }> {
    const benefits = body.benefits.map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const dailyLimit = Math.max(1, Math.min(50, Math.round(Number(body.dailyTaskLimit))));
    const rewardPkr = Math.max(20, Math.min(50000, Math.round(Number(body.taskRewardPkr))));
    try {
      await setDoc(doc(db, 'plans', planId), {
        id: planId,
        name: body.name.trim(),
        tagline: body.tagline.trim(),
        price_pkr: Math.round(Number(body.pricePkr)),
        daily_task_limit: dailyLimit,
        task_reward_pkr: rewardPkr,
        billing_cycle: 'Monthly Subscription',
        benefits,
        cancellation_terms: body.cancellationTerms.trim(),
        is_active: 1,
        updated_at: serverTimestamp(),
      });
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `plans/${planId}`);
    }
  },

  async updatePaymentMethod(
    id: 'easypaisa' | 'jazzcash',
    body: {
      accountTitle: string;
      mobileNumber: string;
      depositEnabled: boolean;
      withdrawalEnabled: boolean;
      instructions: string;
    }
  ): Promise<{ ok: boolean }> {
    const cleanPhone = normalizePhone(body.mobileNumber);
    if (!isValidPakistanPhone(cleanPhone)) {
      throw new Error('Enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).');
    }
    try {
      await setDoc(doc(db, 'payment_settings', id), {
        id,
        method_name: id === 'easypaisa' ? 'EasyPaisa' : 'JazzCash',
        account_title: body.accountTitle.trim(),
        mobile_number: cleanPhone,
        deposit_enabled: body.depositEnabled ? 1 : 0,
        withdrawal_enabled: body.withdrawalEnabled ? 1 : 0,
        instructions: body.instructions.trim(),
        updated_at: serverTimestamp(),
      });
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payment_settings/${id}`);
    }
  },

  async updateWithdrawalDetails(
    id: string,
    body: { method: 'EasyPaisa' | 'JazzCash'; accountHolderName: string; walletNumber: string }
  ): Promise<{ ok: boolean }> {
    const cleanWallet = normalizePhone(body.walletNumber);
    if (!isValidPakistanPhone(cleanWallet)) {
      throw new Error('Enter a valid Pakistani mobile wallet number (e.g. 03001234567).');
    }
    try {
      await updateDoc(doc(db, 'withdrawal_requests', id), {
        method: body.method,
        account_holder_name: body.accountHolderName.trim(),
        wallet_number: cleanWallet,
      });
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawal_requests/${id}`);
    }
  },

  async updateReferralBaseUrl(rawUrl: string): Promise<{ ok: boolean; referralBaseUrl: string }> {
    const clean = normalizeReferralBaseUrl(rawUrl);
    if (clean && (!/^https?:\/\/[a-zA-Z0-9._:/-]+$/.test(clean) || clean.length > 200)) {
      throw new Error('Enter a valid website link starting with https:// or http:// (or leave blank for automatic domain).');
    }
    try {
      await setDoc(doc(db, 'app_settings', 'public'), {
        id: 'public',
        referral_base_url: clean,
        updated_at: serverTimestamp(),
      });
      return { ok: true, referralBaseUrl: clean };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'app_settings/public');
    }
  },
};
