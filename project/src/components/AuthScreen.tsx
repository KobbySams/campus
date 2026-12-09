import { useState } from 'react';
import { GraduationCap, MessagesSquare, ShieldCheck, Loader2, ScanLine } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import IdScanner, { type ScannedId } from '@/components/IdScanner';

type Mode = 'signin' | 'signup';

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'student' | 'lecturer' | 'admin'>('student');
  const [department, setDepartment] = useState('');
  const [studentId, setStudentId] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [scanningConfirm, setScanningConfirm] = useState<ScannedId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        const userId = data.user?.id;
        if (userId) {
          const { error: profileError } = await supabase.from('profiles').insert({
            id: userId,
            full_name: fullName.trim(),
            role,
            department: department.trim() || null,
            student_id: role === 'student' && studentId.trim() ? studentId.trim() : null,
          });
          if (profileError) throw profileError;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const roleCards: { role: 'student' | 'lecturer' | 'admin'; icon: typeof GraduationCap; label: string; hint: string }[] = [
    { role: 'student', icon: GraduationCap, label: 'Student', hint: 'Chat and consult staff' },
    { role: 'lecturer', icon: MessagesSquare, label: 'Lecturer', hint: 'Answer student questions' },
    { role: 'admin', icon: ShieldCheck, label: 'Admin', hint: 'Campus administration' },
  ];

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500 flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-neutral-950" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">CampusChat</h1>
            <p className="text-sm text-neutral-400">Your campus, in conversation</p>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
          <div className="grid grid-cols-2 gap-1 bg-neutral-950 rounded-xl p-1 mb-6">
            {(['signin', 'signup'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={`py-2 rounded-lg text-sm font-medium transition-colors ${
                  mode === m ? 'bg-emerald-500 text-neutral-950' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {m === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label htmlFor="fullName" className="block text-sm text-neutral-300 mb-1.5">Full name</label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ada Obi"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <span className="block text-sm text-neutral-300 mb-1.5">I am a</span>
                  <div className="grid grid-cols-3 gap-2">
                    {roleCards.map(({ role: r, icon: Icon, label, hint }) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`rounded-xl border p-2.5 text-left transition-colors ${
                          role === r
                            ? 'border-emerald-500 bg-emerald-500/10'
                            : 'border-neutral-800 hover:border-neutral-700'
                        }`}
                      >
                        <Icon className={`w-4 h-4 mb-1.5 ${role === r ? 'text-emerald-400' : 'text-neutral-500'}`} />
                        <div className="text-xs font-medium">{label}</div>
                        <div className="text-[10px] text-neutral-500 leading-tight">{hint}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="department" className="block text-sm text-neutral-300 mb-1.5">
                    Department <span className="text-neutral-600">(optional)</span>
                  </label>
                  <input
                    id="department"
                    type="text"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="Computer Science"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                {role === 'student' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="studentId" className="block text-sm text-neutral-300">
                        Student ID <span className="text-neutral-600">(optional)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowScanner(true)}
                        className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 transition-colors"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        Scan ID card
                      </button>
                    </div>
                    <input
                      id="studentId"
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="e.g. SCI/2024/0132"
                      className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}
              </>
            )}

            <div>
              <label htmlFor="email" className="block text-sm text-neutral-300 mb-1.5">Email</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@campus.edu"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm text-neutral-300 mb-1.5">Password</label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
              />
            </div>

            {error && (
              <p className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-neutral-950 font-semibold rounded-xl py-2.5 text-sm flex items-center justify-center gap-2 transition-colors"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-neutral-600 mt-6">
          Chat freely with classmates and consult lecturers and campus administrators.
        </p>
      </div>

      {showScanner && (
        <IdScanner
          onCancel={() => setShowScanner(false)}
          onScanComplete={(result: ScannedId) => {
            setShowScanner(false);
            setScanningConfirm(result);
          }}
        />
      )}

      {scanningConfirm && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-1">
              <ScanLine className="w-5 h-5 text-emerald-400" />
              <h3 className="text-base font-semibold text-neutral-100">Confirm your details</h3>
            </div>
            <p className="text-xs text-neutral-500 mb-5">
              These were read from your student ID. Please check they are correct before submitting.
            </p>
            <dl className="space-y-3 mb-6 bg-neutral-950 rounded-xl p-4 border border-neutral-800">
              {[
                ['Full name', scanningConfirm.fullName],
                ['Student ID', scanningConfirm.studentId],
                ['Department', scanningConfirm.department ?? 'Not specified'],
              ].map(([label, val]) => (
                <div key={label}>
                  <dt className="text-[11px] uppercase tracking-wide text-neutral-600">{label}</dt>
                  <dd className="text-sm text-neutral-100">{val}</dd>
                </div>
              ))}
            </dl>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setScanningConfirm(null)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 rounded-xl py-2.5 text-sm font-medium transition-colors"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setFullName(scanningConfirm.fullName);
                  setStudentId(scanningConfirm.studentId);
                  if (scanningConfirm.department) setDepartment(scanningConfirm.department);
                  setScanningConfirm(null);
                }}
                className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 rounded-xl py-2.5 text-sm font-semibold transition-colors"
              >
                Looks right
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
