import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Send, Loader2, Check, CheckCheck, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { DirectMessage, Profile } from '@/lib/types';
import { avatarColor, clockTime, initials } from '@/lib/format';
import { useAuth } from '@/lib/auth';


interface Props {
  partner: Profile | null;
  onBack: () => void;
  onConversationsChanged: () => void;
}

export default function ChatView({ partner, onBack, onConversationsChanged }: Props) {
  const { session } = useAuth();
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const userId = session?.user.id;
  const partnerId = partner?.id ?? null;

  const markRead = useCallback(async () => {
    if (!userId || !partnerId) return;
    await supabase
      .from('direct_messages')
      .update({ is_read: true })
      .eq('recipient_id', userId)
      .eq('sender_id', partnerId)
      .eq('is_read', false);
    onConversationsChanged();
  }, [userId, partnerId, onConversationsChanged]);

  useEffect(() => {
    if (!userId || !partnerId) return;
    setLoading(true);
    setError(null);

    async function load() {
      const { data, error: fetchError } = await supabase
        .from('direct_messages')
        .select('*')
        .or(`and(sender_id.eq.${userId},recipient_id.eq.${partnerId}),and(sender_id.eq.${partnerId},recipient_id.eq.${userId})`)
        .order('created_at', { ascending: true })
        .limit(300);
      if (fetchError) {
        setError('Could not load this conversation.');
        setMessages([]);
      } else {
        setMessages(data ?? []);
        markRead();
      }
      setLoading(false);
    }
    load();

    const filter = `or(and(sender_id.eq.${userId},recipient_id.eq.${partnerId}),and(sender_id.eq.${partnerId},recipient_id.eq.${userId}))`;
    const sub = supabase
      .channel(`dm-${userId}-${partnerId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const newRow = (payload.new ?? null) as DirectMessage | null;
          const oldRow = (payload.old ?? null) as DirectMessage | null;
          const inThread = (m: DirectMessage) =>
            (m.sender_id === userId && m.recipient_id === partnerId) ||
            (m.sender_id === partnerId && m.recipient_id === userId);
          if (payload.eventType === 'INSERT' && newRow && inThread(newRow)) {
            setMessages((prev) => (prev.some((m) => m.id === newRow.id) ? prev : [...prev, newRow]));
            if (newRow.recipient_id === userId) markRead();
            onConversationsChanged();
          } else if (payload.eventType === 'UPDATE' && newRow && inThread(newRow)) {
            setMessages((prev) => prev.map((m) => (m.id === newRow.id ? newRow : m)));
          } else if (payload.eventType === 'DELETE' && oldRow) {
            setMessages((prev) => prev.filter((m) => m.id !== oldRow.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [userId, partnerId, markRead, onConversationsChanged]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !partnerId) return;
    setSending(true);
    setError(null);
    const { error: insertError } = await supabase.from('direct_messages').insert({
      recipient_id: partnerId,
      content,
    });
    if (insertError) setError('Message failed to send. Try again.');
    else {
      setDraft('');
      onConversationsChanged();
    }
    setSending(false);
  }

  const lastMine = useMemo(() => {
    const mineMsgs = messages.filter((m) => m.sender_id === userId);
    return mineMsgs.length > 0 ? mineMsgs[mineMsgs.length - 1].id : null;
  }, [messages, userId]);

  if (!partner) return null;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 border-b border-neutral-800 px-3 py-2.5">
        <button
          onClick={onBack}
          className="p-2 -ml-1 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900 transition-colors"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold ${avatarColor(partner.id)}`}>
          {initials(partner.full_name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-neutral-100 truncate">{partner.full_name}</div>
          <div className="text-xs text-neutral-500 truncate">
            {partner.role === 'student' ? 'Student' : partner.role === 'lecturer' ? 'Lecturer' : 'Administration'}
            {partner.department ? ` · ${partner.department}` : ''}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
        {loading && (
          <div className="flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-neutral-600" />
          </div>
        )}
        {!loading && messages.length === 0 && (
          <p className="text-center text-sm text-neutral-600 py-10">
            Say hello to {partner.full_name.split(' ')[0]}.
          </p>
        )}
        {messages.map((msg) => {
          const mine = msg.sender_id === userId;
          return (
            <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${
                  mine
                    ? 'bg-emerald-500/90 text-neutral-950 rounded-br-md'
                    : 'bg-neutral-800 text-neutral-200 rounded-bl-md'
                }`}
              >
                <p className="text-sm break-words leading-relaxed">{msg.content}</p>
                <div className={`flex items-center gap-1 justify-end text-[10px] mt-0.5 ${mine ? 'text-neutral-800/70' : 'text-neutral-500'}`}>
                  {clockTime(msg.created_at)}
                  {mine && msg.id === lastMine && (
                    msg.is_read ? <CheckCheck className="w-3 h-3" /> : <Check className="w-3 h-3" />
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={send} className="border-t border-neutral-800 p-3 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message ${partner.full_name.split(' ')[0]}…`}
          className="flex-1 bg-neutral-900 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-neutral-950 rounded-xl px-4 flex items-center justify-center transition-colors"
          aria-label="Send message"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>

      {error && <p className="text-xs text-rose-400 px-4 pb-2">{error}</p>}
    </div>
  );
}