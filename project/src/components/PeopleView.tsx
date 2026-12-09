import { useEffect, useMemo, useState } from 'react';
import { Search, Loader2, MessageCircle, GraduationCap, MessagesSquare, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Profile, Role } from '@/lib/types';
import { avatarColor, initials } from '@/lib/format';
import { useAuth } from '@/lib/auth';

const ROLE_META: Record<Role, { label: string; icon: typeof GraduationCap; className: string }> = {
  student: { label: 'Student', icon: GraduationCap, className: 'text-neutral-400' },
  lecturer: { label: 'Lecturer', icon: MessagesSquare, className: 'text-emerald-400' },
  admin: { label: 'Administration', icon: ShieldCheck, className: 'text-sky-400' },
};

interface Props {
  onOpenChat: (profile: Profile) => void;
}

export default function PeopleView({ onOpenChat }: Props) {
  const { session } = useAuth();
  const [people, setPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<Role | 'all'>('all');

  useEffect(() => {
    supabase
      .from('profiles')
      .select('*')
      .order('full_name')
      .then(({ data }) => {
        setPeople(data ?? []);
        setLoading(false);
      });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter((p) => {
      if (p.id === session?.user.id) return false;
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (q && !p.full_name.toLowerCase().includes(q) && !(p.department ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [people, query, roleFilter, session]);

  const grouped = useMemo(() => {
    const order: Role[] = ['lecturer', 'admin', 'student'];
    return order
      .map((role) => ({ role, items: filtered.filter((p) => p.role === role) }))
      .filter((g) => g.items.length > 0);
  }, [filtered]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 pt-4 pb-3 border-b border-neutral-800">
        <h2 className="font-semibold text-neutral-100 mb-3">People</h2>
        <div className="relative mb-3">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or department…"
            className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'lecturer', 'admin', 'student'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                roleFilter === r
                  ? 'bg-emerald-500 text-neutral-950'
                  : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200 border border-neutral-800'
              }`}
            >
              {r === 'all' ? 'Everyone' : ROLE_META[r].label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-neutral-600" />
          </div>
        )}
        {!loading && grouped.length === 0 && (
          <p className="text-center text-sm text-neutral-600 py-10">No people found.</p>
        )}
        {grouped.map((group) => {
          const meta = ROLE_META[group.role];
          return (
            <div key={group.role}>
              <div className="sticky top-0 bg-neutral-950/90 backdrop-blur px-4 py-2 text-[11px] uppercase tracking-wider text-neutral-500 border-b border-neutral-900 flex items-center gap-1.5">
                <meta.icon className={`w-3.5 h-3.5 ${meta.className}`} />
                {meta.label}s
              </div>
              {group.items.map((p) => (
                <button
                  key={p.id}
                  onClick={() => onOpenChat(p)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-neutral-900/60 transition-colors text-left"
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${avatarColor(p.id)}`}>
                    {initials(p.full_name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-neutral-200 truncate">{p.full_name}</div>
                    <div className="text-xs text-neutral-500 truncate">
                      {p.department ?? meta.label}
                    </div>
                  </div>
                  <MessageCircle className="w-4 h-4 text-neutral-600" />
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
