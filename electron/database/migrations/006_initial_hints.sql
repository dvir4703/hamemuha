ALTER TABLE questions ADD COLUMN initial_hint_count INTEGER NOT NULL DEFAULT 1
  CHECK (typeof(initial_hint_count) = 'integer' AND initial_hint_count >= 0);
