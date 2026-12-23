import { useEffect } from 'react';
import { LogoRevealOverlay } from './components/ui/LogoRevealOverlay';
import { ToastStack } from './components/ui/ToastStack';
import { AdminDashboard } from './features/admin/AdminDashboard';
import { LoginPage } from './features/auth/LoginPage';
import { HandlerDashboard } from './features/handler/HandlerDashboard';
import { TeamDashboard } from './features/team/TeamDashboard';
import { useAuthStore } from './stores/authStore';

export function App() {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
  const justLoggedIn = useAuthStore((s) => s.justLoggedIn);
  const clearLoginReveal = useAuthStore((s) => s.clearLoginReveal);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  if (loading) {
    return (
      <div className="min-h-screen arena-grid-bg flex items-center justify-center text-sm text-arena-muted">
        Initializing IQ Arena...
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <LoginPage />
      ) : user.role === 'ADMIN' ? (
        <AdminDashboard />
      ) : user.role === 'HANDLER' ? (
        <HandlerDashboard />
      ) : (
        <TeamDashboard />
      )}
      <LogoRevealOverlay
        visible={Boolean(user && justLoggedIn)}
        onComplete={clearLoginReveal}
      />
      <ToastStack />
    </>
  );
}
