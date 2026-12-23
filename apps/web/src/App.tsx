import { useEffect } from 'react';
import { ToastStack } from './components/ui/ToastStack';
import { AdminDashboard } from './features/admin/AdminDashboard';
import { LoginPage } from './features/auth/LoginPage';
import { HandlerDashboard } from './features/handler/HandlerDashboard';
import { TeamDashboard } from './features/team/TeamDashboard';
import { useAuthStore } from './stores/authStore';

export function App() {
  const user = useAuthStore((s) => s.user);
  const loading = useAuthStore((s) => s.loading);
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
      <ToastStack />
    </>
  );
}
