export type Role = 'student' | 'lecturer' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  role: Role;
  department: string | null;
  created_at: string;
}

export interface Channel {
  id: string;
  slug: string;
  name: string;
  description: string;
  created_at: string;
}

export interface ChannelMessage {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles?: {
    full_name: string;
    role: Role;
  } | null;
}

export interface DirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  is_read: string;
  created_at: string;
}

export type Tab = 'channels' | 'people' | 'chats';

export interface NewMessageDraft {
  channel_id: string;
  content: string;
}
