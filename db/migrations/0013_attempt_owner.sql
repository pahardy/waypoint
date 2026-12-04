-- Existing attempts go to the nil uuid, which no real user has.
ALTER TABLE attempt
    ADD COLUMN user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
ALTER TABLE attempt ALTER COLUMN user_id DROP DEFAULT;
CREATE INDEX attempt_user_idx ON attempt (user_id);
