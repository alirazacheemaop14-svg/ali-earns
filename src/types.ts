export type UserRole = 'member' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type PlanId = 'starter' | 'silver' | 'gold' | 'premium';
export type PlanStatus = 'none' | 'active' | 'cancelled';

export interface User {
  id: string;
  uid: string;
  unique_id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  plan_id: PlanId | null;
  plan_status: PlanStatus;
  plan_subscribed_at: string | null;
  wallet_deposit_balance: number;
  earned_approved_total: number;
  withdrawable_balance: number;
  created_at: string;
}

export interface MembershipPlan {
  id: PlanId;
  name: string;
  tagline: string;
  price_pkr: number;
  daily_task_limit: number;
  task_reward_pkr: number;
  billing_cycle: string;
  benefits: string[];
  cancellation_terms: string;
  is_active: number;
  updated_at: string;
}

export type TaskCategory =
  | 'Data Entry'
  | 'Typing Jobs'
  | 'Excel Tasks'
  | 'Research Tasks'
  | 'Content Writing'
  | 'Document Formatting';

export interface TaskSubmission {
  id: string;
  task_id: string;
  user_id?: string;
  proof_text: string;
  proof_attachment_name: string | null;
  proof_attachment_data?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  task_title?: string;
  task_category?: string;
  reward_pkr?: number;
  user_name?: string;
  user_unique_id?: string;
  user_email?: string;
}

export interface MarketplaceTask {
  id: string;
  title: string;
  category: TaskCategory;
  description: string;
  instructions: string[];
  reward_pkr: number;
  required_plan: PlanId;
  deadline: string;
  status: 'open' | 'closed';
  created_at: string;
  mySubmission?: TaskSubmission | null;
}

export interface DepositRequest {
  id: string;
  user_id?: string;
  amount_pkr: number;
  method: 'EasyPaisa' | 'JazzCash';
  transaction_id: string;
  proof_name: string | null;
  proof_data?: string | null;
  purpose: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  user_name?: string;
  user_unique_id?: string;
  user_email?: string;
}

export interface WithdrawalRequest {
  id: string;
  user_id?: string;
  amount_pkr: number;
  method: 'EasyPaisa' | 'JazzCash';
  account_holder_name: string;
  wallet_number: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  user_name?: string;
  user_unique_id?: string;
  user_email?: string;
  earned_approved_total?: number;
  withdrawable_balance?: number;
}

export interface WalletTransaction {
  id: string;
  user_id?: string;
  type:
    | 'deposit_approved'
    | 'plan_subscription'
    | 'task_reward'
    | 'referral_bonus'
    | 'withdrawal_request'
    | 'withdrawal_approved'
    | 'withdrawal_refund';
  amount_pkr: number;
  reference: string;
  description: string;
  created_at: string;
  user_name?: string;
  user_unique_id?: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type:
    | 'task_new'
    | 'task_approved'
    | 'task_rejected'
    | 'deposit_status'
    | 'withdrawal_status'
    | 'membership_update'
    | 'referral_bonus';
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface ReferralRecord {
  id: string;
  referred_uid: string;
  referred_name: string;
  referred_unique_id: string;
  referrer_uid: string;
  referrer_code: string;
  bonus_pkr: number;
  status: 'registered' | 'rewarded';
  plan_id: PlanId | null;
  created_at: string;
  rewarded_at: string | null;
}

export interface DashboardPayload {
  user: User;
  stats: {
    totalApprovedEarnings: number;
    availableWithdrawalBalance: number;
    walletDepositBalance: number;
    completedTasks: number;
    pendingTasks: number;
    referralCount: number;
    totalReferralBonus: number;
  };
  earningsSeries: Array<{
    date: string;
    label: string;
    earned: number;
    withdrawn: number;
  }>;
  transactions: WalletTransaction[];
  deposits: DepositRequest[];
  withdrawals: WithdrawalRequest[];
  referrals: ReferralRecord[];
  referralBaseUrl: string;
}

export interface PaymentMethodSetting {
  id: 'easypaisa' | 'jazzcash';
  method_name: 'EasyPaisa' | 'JazzCash';
  account_title: string;
  mobile_number: string;
  deposit_enabled: number;
  withdrawal_enabled: number;
  instructions: string;
  updated_at: string;
}

export interface AdminOverviewPayload {
  stats: {
    membersCount: number;
    activeSubsCount: number;
    openTasksCount: number;
    pendingWorkCount: number;
    pendingDepositsCount: number;
    pendingWithdrawalsCount: number;
    totalRewardsPaid: number;
    totalApprovedDeposits: number;
  };
  users: User[];
  tasks: MarketplaceTask[];
  submissions: TaskSubmission[];
  deposits: DepositRequest[];
  withdrawals: WithdrawalRequest[];
  transactions: WalletTransaction[];
  plans: MembershipPlan[];
  paymentMethods: PaymentMethodSetting[];
  referrals: ReferralRecord[];
  referralBaseUrl: string;
}
