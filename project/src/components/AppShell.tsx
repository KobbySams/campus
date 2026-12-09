import { useCallback, useEffect, useMemo, useState } from 'react';
import { Hash, LogOut, Loader2, MessagesSquare, Search, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Channel, DirectMessage, Profile, Tab } from '@/lib/types';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import ChannelsView from '@/components/ChannelsView';
import PeopleView from '@/components/PeopleView';
import ChatView from '@/components/ChatView';

interface ConversationSummary {
  partner: Profile;
  lastMessage: DirectMessage;
  unreadCount: number;
}

export default function AppShell() {
  const { session, profile, loading } = useAuth();
  const [tab, setTab] = useState<Tab>('channels');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [people, setPeople] = useState<Profile[]>([]);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState('');

  const loadPeople = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('*').order('full_name');
    if (data) setPeople(data);
  }, []);

  const loadDmMessages = useCallback(async () => {
    if (!session) return;
    const { data } = await supabase
      .from('direct_messages')
      .select('*')
      .or(`sender_id.eq.${session.user.id},recipient_id.eq.${session.user.id}`)
      .order('created_at', { ascending: true })
      .limit(500);
    if (data) setDmMessages(data);
  }, [session]);

  const refreshConversations = useCallback(() => {
    loadDmMessages();
    loadPeople();
  }, [loadDmMessages, loadPeople]);

  useEffect(() => {
    if (!session) return;
    supabase
      .from('channels')
      .select('*')
      .order('created_at')
      .then(({ data }) => {
        if (data && data.length > 0) {
          setChannels(data);
          setActiveChannel((prev) => prev ?? data[0]);
        }
      });
    loadPeople();
    loadDmMessages();

    const sub = supabase
      .channel('dm-inbox')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'direct_messages' },
        () => refreshConversations()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [session, loadPeople, loadDmMessages, refreshConversations]);

  const conversations = useMemo<ConversationSummary[]>(() => {
    if (!session) return [];
    const byPartner = new Map<string, { last: DirectMessage; unread: number }>();
    for (const msg of dmMessages) {
      const partnerId = msg.sender_id === session.user.id ? msg.recipient_id : msg.sender_id;
      const entry = byPartner.get(partnerId) ?? { last: msg, unread: 0 };
      if (new Date(msg.created_at) >= new Date(entry.last.created_at)) entry.last = msg;
      if (msg.recipient_id === session.user.id && !msg.is_read) entry.unread += 1;
      byPartner.set(partnerId, entry);
    }
    return Array.from(byPartner.entries())
      .map(([partnerId, { last, unread }]) => {
        const p = people.find((x) => x.id === partnerId);
        return p ? { partner: p, lastMessage: last, unreadCount: unread } : null;
      })
      .filter((c): c is ConversationSummary => c !== null)
      .sort((a, b) => new Date(b.lastMessage.created_at).getTime() - new Date(a.lastMessage.created_at).getTime());
  }, [dmMessages, people, session]);

  const filteredConversations = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.partner.full_name.toLowerCase().includes(q));
  }, [conversations, chatSearch]);

  async function signOut() {
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  const unreadTotal = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex justify-center">
      <div className="w-full max-w-2xl flex flex-col h-screen">
        <header className="flex items-center gap-3 px-4 py-3 border-b border-neutral-800 bg-neutral-950/90 backdrop-blur">
          <div className="w-9 h-9 rounded-xl bg-emerald-500 flex items-center justify-center shrink-0">
            <span className="text-neutral-950 font-bold text-sm">CC</span>
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-semibold leading-tight">CampusChat</h1>
            {profile && (
              <p className="text-xs text-neutral-500 truncate">
                {profile.full_name} · {profile.role === 'student' ? 'Student' : profile.role === 'lecturer' ? 'Lecturer' : 'Administration'}
              </p>
            )}
          </div>
          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-transform ${avatarColor(profile?.id ?? 'x')} hover:scale-105`}
              aria-label="Account menu"
            >
              {profile ? initials(profile.full_name) : '?'}
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 mt-2 w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl z-20 overflow-hidden">
                  <div className="px-3.5 py-3 border-b border-neutral-800">
                    <p className="text-sm font-medium">{profile?.full_name}</p>
                    <p className="text-xs text-neutral-500">{profile?.department ?? profile?.role}</p>
                  </div>
                  <button
                    onClick={signOut}
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 text-sm text-rose-400 hover:bg-neutral-800 transition-colors"
                  >
                    <LogOut className="w-4 h-4" /> Sign out
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-hidden">
          {tab === 'channels' && channels.length > 0 && activeChannel && (
            <ChannelsView
              channels={channels}
              activeChannel={activeChannel}
              onSelectChannel={setActiveChannel}
            />
          )}

          {tab === 'people' && (
            <PeopleView
              onOpenChat={(p) => {
                setPartner(p);
                setTab('chats');
              }}
            />
          )}

          {tab === 'chats' && (
            <div className="flex flex-col h-full">
              {partner ? (
                <ChatView
                  partner={partner}
                  onBack={() => setPartner(null)}
                  onConversationsChanged={refreshConversations}
                />
              ) : (
                <>
                  <div className="px-4 pt-4 pb-3 border-b border-neutral-800">
                    <h2 className="font-semibold text-neutral-100 mb-3">Chats</h2>
                    <div className="relative">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600" />
                      <input
                        type="text"
                        value={chatSearch}
                        onChange={(e) => setChatSearch(e.target.value)}
                        placeholder="Search conversations…"
                        className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-9 pr-3 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto">
                    {filteredConversations.length === 0 && (
                      <div className="flex flex-col items-center gap-2 pt-16 px-8 text-center">
                        <MessagesSquare className="w-8 h-8 text-neutral-700" />
                        <p className="text-sm text-neutral-600">
                          No conversations yet. Open the People tab to message a lecturer, administrator, or classmate.
                        </p>
                      </div>
                    )}
                    {filteredConversations.map(({ partner: p, lastMessage, unreadCount }) => {
                      const mine = lastMessage.sender_id === session?.user.id;
                      return (
                        <button
                          key={p.id}
                          onClick={() => setPartner(p)}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-neutral-900/60 transition-colors text-left"
                        >
                          <div className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${avatarColor(p.id)}`}>
                            {initials(p.full_name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-neutral-200 truncate">{p.full_name}</span>
                              <span className="text-[10px] text-neutral-600 shrink-0">
                                {timeAgo(lastMessage.created_at)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs text-neutral-500 truncate">
                                {mine ? 'You: ' : ''}
                                {lastMessage.content}
                              </span>
                              {unreadCount > 0 && (
                                <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-neutral-950 text-[10px] font-semibold flex items-center justify-center">
                                  {unreadCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </main>

        <nav className="border-t border-neutral-800 bg-neutral-950 flex">
          {([
            { id: 'channels', label: 'Channels', icon: Hash },
            { id: 'people', label: 'People', icon: Users },
            { id: 'chats', label: 'Chats', icon: MessagesSquare },
          ] as { id: Tab; label: string; icon: typeof Hash }[]).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors relative ${
                tab === id ? 'text-emerald-400' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              <Icon className="w-5 h-5" />
              {label}
              {id === 'chats' && unreadTotal > 0 && (
                <span className="absolute top-1.5 right-1/2 translate-x-4 min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-neutral-950 text-[9px] font-semibold flex items-center justify-center">
                  {unreadTotal}
                </span>
              )}
              {tab === id && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-emerald-400 rounded-full" />
              )}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
