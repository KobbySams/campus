import { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';

export default function SplashScreen({ onDone }: { onDone: () => void }) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const exitTimer = setTimeout(() => setExiting(true), 2000);
    const doneTimer = setTimeout(onDone, 2450);
    return () => {
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div
      className={`min-h-screen bg-neutral-950 flex flex-col items-center justify-center gap-5 ${
        exiting ? 'splash-exit' : ''
      }`}
    >
      <div className="splash-logo w-20 h-20 rounded-3xl bg-emerald-500 flex items-center justify-center shadow-[0_0_60px_rgba(34,197,94,0.35)]">
        <GraduationCap className="w-11 h-11 text-neutral-950" strokeWidth={2.2} />
      </div>
      <div className="text-center">
        <h1 className="splash-title text-3xl font-semibold tracking-tight text-neutral-100">
          CampusChat
        </h1>
        <p className="splash-sub text-sm text-neutral-500 mt-1">Your campus, in conversation</p>
      </div>
      <div className="splash-sub mt-4 w-40 h-1 rounded-full bg-neutral-900 overflow-hidden">
        <div className="splash-bar w-10 h-full rounded-full bg-emerald-500" />
      </div>
    </div>
  );
}
