import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { api, isValidReferralCode, normalizeReferralCode, REFERRAL_STORAGE_KEY } from './lib/api';
import { auth } from './lib/firebase';
import type { MarketplaceTask, MembershipPlan, PaymentMethodSetting, User } from './types';
import { AdminPortal } from './components/AdminPortal';
import { AuthView } from './components/AuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { MemberPortal, type MemberTab } from './components/MemberPortal';

type Screen =
  | { view: 'landing' }
  | { view: 'auth'; tab: 'login' | 'signup' | 'reset' | 'admin'; nextMemberTab?: MemberTab }
  | { view: 'portal'; initialMemberTab?: MemberTab; portalMode?: 'admin' | 'member' };

function readInitialReferralFromUrl(): { code: string; fromQuery: boolean } {
  if (typeof window === 'undefined') return { code: '', fromQuery: false };
  const params = new URLSearchParams(window.location.search);
  const rawQuery = normalizeReferralCode(params.get('ref'));
  if (isValidReferralCode(rawQuery)) {
    try {
      window.localStorage.setItem(REFERRAL_STORAGE_KEY, rawQuery);
    } catch {
      // Ignore storage error
    }
    return { code: rawQuery, fromQuery: true };
  }
  try {
    const saved = normalizeReferralCode(window.localStorage.getItem(REFERRAL_STORAGE_KEY));
    return { code: isValidReferralCode(saved) ? saved : '', fromQuery: false };
  } catch {
    return { code: '', fromQuery: false };
  }
}

function AppContent() {
  const [{ code: initialRefCode, fromQuery }] = useState(readInitialReferralFromUrl);
  const [screen, setScreen] = useState<Screen>(() =>
    fromQuery ? { view: 'auth', tab: 'signup' } : { view: 'landing' }
  );
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [publicTasks, setPublicTasks] = useState<MarketplaceTask[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodSetting[]>([]);

  const loadPublicData = useCallback(() => {
    Promise.all([api.getPlans(), api.getPublicTasks(), api.getPaymentMethods()])
      .then(([pRes, tRes, pmRes]) => {
        setPlans(pRes.plans);
        setPublicTasks(tRes.tasks);
        setPaymentMethods(pmRes.paymentMethods);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await api.getCurrentUserProfile();
        if (profile && profile.status === 'active') {
          setUser(profile);
          setScreen((prev) =>
            prev.view === 'portal'
              ? prev
              : { view: 'portal', portalMode: profile.role === 'admin' ? 'admin' : 'member' }
          );
          loadPublicData();
        }
      } catch {
        // Leave on auth/landing if profile lookup fails
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [loadPublicData]);

  function handleAuthenticated(authedUser: User, preferredPortal?: 'admin' | 'member') {
    setUser(authedUser);
    loadPublicData();
    const nextTab = screen.view === 'auth' ? screen.nextMemberTab : undefined;
    const mode = preferredPortal || (authedUser.role === 'admin' ? 'admin' : 'member');
    setScreen({ view: 'portal', initialMemberTab: nextTab, portalMode: mode });
  }

  async function handleLogout() {
    await api.signOutSession().catch(() => undefined);
    setUser(null);
    loadPublicData();
    setScreen({ view: 'landing' });
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0B1F3A] border-t-transparent" />
      </div>
    );
  }

  if (screen.view === 'portal' && user) {
    const showAdmin = user.role === 'admin' && screen.portalMode !== 'member';
    if (showAdmin) {
      return (
        <AdminPortal
          user={user}
          onSwitchToMember={() => setScreen({ view: 'portal', portalMode: 'member' })}
          onLogout={handleLogout}
        />
      );
    }
    return (
      <MemberPortal
        user={user}
        initialTab={screen.initialMemberTab}
        onUserUpdated={setUser}
        onSwitchToAdmin={user.role === 'admin' ? () => setScreen({ view: 'portal', portalMode: 'admin' }) : undefined}
        onLogout={handleLogout}
      />
    );
  }

  if (screen.view === 'auth') {
    return (
      <AuthView
        initialTab={screen.tab}
        initialReferralCode={initialRefCode}
        onBack={() => setScreen({ view: 'landing' })}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <LandingPage
      plans={plans}
      publicTasks={publicTasks}
      paymentMethods={paymentMethods}
      onNavigateAuth={(tab, nextMemberTab) => setScreen({ view: 'auth', tab, nextMemberTab })}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
