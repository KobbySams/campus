import { useEffect, useRef, useState } from 'react';
import { Send, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Channel, ChannelMessage, Profile } from '@/lib/types';
import { avatarColor, clockTime, initials, roleLabel } from '@/lib/format';
import { useAuth } from '@/lib/auth';

interface Props {
  channels: Channel[];
  activeChannel: Channel;
  onSelectChannel: (channel: Channel) => void;
}

export default function ChannelsView({ channels, activeChannel, onSelectChannel }: Props) {
  const { session } = useAuth();
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Record<string, { full_name: string; role: Profile['role'] }>>({});
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);

    async function load() {
      const { data, error: fetchError } = await supabase
        .from('channel_messages')
        .select('*, profiles:profiles!channel_messages_user_id_fkey(full_name, role)')
        .eq('channel_id', activeChannel.id)
        .order('created_at', { ascending: true })
        .limit(200);
      if (fetchError) {
        setError('Could not load messages.');
        setMessages([]);
      } else {
        const loaded = data ?? [];
        setMessages(loaded);
        const map: Record<string, { full_name: string; role: Profile['role'] }> = {};
        for (const m of loaded) {
          if (m.profiles) map[m.user_id] = m.profiles;
        }
        setProfiles(map);
      }
      setLoading(false);
    }
    load();

    const sub = supabase
      .channel(`channel-${activeChannel.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'channel_messages',
          filter: `channel_id=eq.${activeChannel.id}`,
        },
        (payload) => {
          const msg = payload.new as ChannelMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
          );
          setProfiles((prev) =>
            prev[msg.user_id] ? prev : { ...prev, [msg.user_id]: { full_name: '…', role: 'student' as const } }
          );
          supabase
            .from('profiles')
            .select('full_name, role')
            .eq('id', msg.user_id)
            .maybeSingle()
            .then(({ data: p }) => {
              if (p) setProfiles((prev) => ({ ...prev, [msg.user_id]: p }));
            });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [activeChannel.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !session) return;
    setSending(true);
    setError(null);
    const { error: insertError } = await supabase.from('channel_messages').insert({
      channel_id: activeChannel.id,
      content,
    });
    if (insertError) setError('Message failed to send. Try again.');
    else setDraft('');
    setSending(false);
  }

  async function remove(id: string) {
    setMessages((prev) => prev.filter((m) => m.id !== id));
    await supabase.from('channel_messages').delete().eq('id', id);
  }

  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-neutral-800 px-4 py-3">
        <h2 className="font-semibold text-neutral-100">{activeChannel.name}</h2>
        <p className="text-xs text-neutral-500">{activeChannel.description}</p>
      </div>

      <div className="flex gap-2 overflow-x-auto px-4 py-2.5 border-b border-neutral-800 bg-neutral-950/50">
        {channels.map((c) => (
          <button
            key={c.id}
            onClick={() => onSelectChannel(c)}
            className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
              c.id === activeChannel.id
                ? 'bg-emerald-500 text-neutral-950'
                : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200 border border-neutral-800'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
        {loading && (
          <div className="flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-neutral-600" />
          </div>
        )}
        {!loading && messages.length === 0 && (
          <p className="text-center text-sm text-neutral-600 py-10">
            No messages yet — start the conversation.
          </p>
        )}
        {messages.map((msg, i) => {
          const prev = messages[i - 1];
          const grouped = prev && prev.user_id === msg.user_id &&
            new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60 * 1000;
          const mine = msg.user_id === session?.user.id;
          const author = profiles[msg.user_id] ?? msg.profiles ?? null;
          const authorName = author?.full_name ?? 'Unknown';
          const showAvatar = !grouped;
          return (
            <div key={msg.id} className={`flex gap-3 ${grouped ? 'mt-0.5' : 'mt-4'}`}>
              <div className="w-8 shrink-0">
                {showAvatar && (
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-semibold ${avatarColor(msg.user_id)}`}>
                    {initials(authorName)}
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0 group">
                {showAvatar && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-neutral-200">{authorName}</span>
                    <span className="text-[10px] uppercase tracking-wide text-emerald-400/80">
                      {roleLabel(author?.role ?? 'student')}
                    </span>
                    <span className="text-[10px] text-neutral-600">{clockTime(msg.created_at)}</span>
                    {mine && (
                      <button
                        onClick={() => remove(msg.id)}
                        className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity text-neutral-600 hover:text-rose-400"
                        aria-label="Delete message"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
                <p className="text-sm text-neutral-300 break-words leading-relaxed">{msg.content}</p>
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
          placeholder={`Message ${activeChannel.name}…`}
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

      {error && (
        <p className="text-xs text-rose-400 px-4 pb-2">{error}</p>
      )}
    </div>
  );
}
