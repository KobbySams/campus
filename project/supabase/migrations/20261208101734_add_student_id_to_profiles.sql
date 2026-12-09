/*
# Add student ID to profiles

1. Modified Tables
- `profiles`: new nullable `student_id` text column. Filled when a student scans their
  physical student ID card and confirms the parsed details. Optional — lecturers and
  administrators have no student ID.

2. Security
- No policy changes: the existing owner-scoped UPDATE policy on `profiles` already
  governs who can set this column. Grants already cover `authenticated`.

3. Notes
- Additive only; no data is dropped or changed. Safe to re-run.
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS student_id text;
