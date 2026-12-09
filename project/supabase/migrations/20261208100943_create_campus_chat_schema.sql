/*
# Campus Chat schema

1. New Tables
- `profiles`: one row per signed-up user. `id` matches the auth user id.
  Stores `full_name`, `role` (student | lecturer | admin), and `department`.
- `channels`: public campus forum rooms (General, Academics, Events, Marketplace, Announcements). Seeded.
- `channel_messages`: posts in a public channel. Owner column `user_id` defaults to the authenticated user and references `profiles`.
- `direct_messages`: private consultation chat between two users. `sender_id` defaults to the authenticated user; `recipient_id` is the other party; `is_read` lets the recipient mark a thread as read.

2. Security
- RLS enabled on all four tables.
- The app requires sign-in, so policies target `authenticated` only.
- Anyone signed in can read profiles (needed for the staff directory) but only update their own.
- Anyone signed in can read all channels and channel messages (campus-wide forum), but only insert/delete their own messages.
- Direct messages are readable only by the two participants; only the sender can insert, only the recipient can mark read, only the sender can delete.
- Grants: full CRUD for `authenticated` on all tables; `service_role` included for administration.

3. Realtime
- `channel_messages` and `direct_messages` added to the `supabase_realtime` publication so the app can stream new messages.

4. Notes
- No destructive operations; safe to re-run.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'lecturer', 'admin')),
  department text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channel_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channel_messages_channel ON channel_messages (channel_id, created_at);
CREATE INDEX IF NOT EXISTS idx_direct_messages_pair ON direct_messages (sender_id, recipient_id, created_at);
CREATE INDEX IF NOT EXISTS idx_direct_messages_recipient ON direct_messages (recipient_id, is_read);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE channel_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON channels TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON channel_messages TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON direct_messages TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in users can read profiles" ON profiles;
CREATE POLICY "Signed-in users can read profiles"
ON profiles FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Users can create own profile" ON profiles;
CREATE POLICY "Users can create own profile"
ON profiles FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile"
ON profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can delete own profile" ON profiles;
CREATE POLICY "Users can delete own profile"
ON profiles FOR DELETE
TO authenticated
USING (auth.uid() = id);

DROP POLICY IF EXISTS "Signed-in users can read channels" ON channels;
CREATE POLICY "Signed-in users can read channels"
ON channels FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Signed-in users can read channel messages" ON channel_messages;
CREATE POLICY "Signed-in users can read channel messages"
ON channel_messages FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Users can post own channel messages" ON channel_messages;
CREATE POLICY "Users can post own channel messages"
ON channel_messages FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own channel messages" ON channel_messages;
CREATE POLICY "Users can delete own channel messages"
ON channel_messages FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Participants can read direct messages" ON direct_messages;
CREATE POLICY "Participants can read direct messages"
ON direct_messages FOR SELECT
TO authenticated
USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Users can send direct messages" ON direct_messages;
CREATE POLICY "Users can send direct messages"
ON direct_messages FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "Recipients can mark messages read" ON direct_messages;
CREATE POLICY "Recipients can mark messages read"
ON direct_messages FOR UPDATE
TO authenticated
USING (auth.uid() = recipient_id)
WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "Senders can delete direct messages" ON direct_messages;
CREATE POLICY "Senders can delete direct messages"
ON direct_messages FOR DELETE
TO authenticated
USING (auth.uid() = sender_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'channel_messages') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE channel_messages;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'direct_messages') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE direct_messages;
    END IF;
  END IF;
END $$;

INSERT INTO channels (slug, name, description) VALUES
  ('general', 'General', 'Open floor for everything campus life'),
  ('academics', 'Academics', 'Courses, assignments and study groups'),
  ('events', 'Events', 'What''s happening on campus'),
  ('marketplace', 'Marketplace', 'Buy, sell and swap with classmates'),
  ('announcements', 'Announcements', 'Notices from student leadership')
ON CONFLICT (slug) DO NOTHING;
