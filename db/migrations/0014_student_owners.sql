-- Existing rows go to the nil uuid, which no real user has.
ALTER TABLE conversation
    ADD COLUMN user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
ALTER TABLE conversation ALTER COLUMN user_id DROP DEFAULT;
CREATE INDEX conversation_user_idx ON conversation (user_id);

ALTER TABLE exercise_session
    ADD COLUMN user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
ALTER TABLE exercise_session ALTER COLUMN user_id DROP DEFAULT;
CREATE INDEX exercise_session_user_idx ON exercise_session (user_id);

ALTER TABLE flight_test_checklist
    ADD COLUMN user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
ALTER TABLE flight_test_checklist ALTER COLUMN user_id DROP DEFAULT;
ALTER TABLE flight_test_checklist DROP CONSTRAINT flight_test_checklist_pkey;
ALTER TABLE flight_test_checklist ADD PRIMARY KEY (user_id, objective_id);

ALTER TABLE objective_mastery
    ADD COLUMN user_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000';
ALTER TABLE objective_mastery ALTER COLUMN user_id DROP DEFAULT;
ALTER TABLE objective_mastery DROP CONSTRAINT objective_mastery_pkey;
ALTER TABLE objective_mastery ADD PRIMARY KEY (user_id, objective_id);
