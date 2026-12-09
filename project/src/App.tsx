import { useState } from 'react';
import { AuthProvider, useAuth } from '@/lib/auth';
import AuthScreen from '@/components/AuthScreen';
import AppShell from '@/components/AppShell';
import SplashScreen from '@/components/SplashScreen';

function Gate() {
  const { session, loading } = useAuth();
  const [splashDone, setSplashDone] = useState(false);
  if (loading || !splashDone) return <SplashScreen onDone={() => setSplashDone(true)} />;
  return session ? <AppShell /> : <AuthScreen />;
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
