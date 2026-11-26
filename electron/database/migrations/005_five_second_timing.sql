-- Run with foreign_keys disabled outside the transaction: preserve child rows.
CREATE TABLE contestants_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    display_order INTEGER NOT NULL,
    total_time_limit INTEGER CHECK (total_time_limit IS NULL OR (
      typeof(total_time_limit) = 'integer' AND total_time_limit BETWEEN 5 AND 1200
      AND total_time_limit % 5 = 0
    )),
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
);
INSERT INTO contestants_new SELECT id, quiz_id, name, display_order, total_time_limit FROM contestants;
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'contestants'), 0)) WHERE name = 'contestants_new';
DROP TABLE contestants;
ALTER TABLE contestants_new RENAME TO contestants;
CREATE TRIGGER contestant_timing_insert BEFORE INSERT ON contestants
WHEN ((SELECT timing_mode FROM quizzes WHERE id = NEW.quiz_id) = 'per_contestant') != (NEW.total_time_limit IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'Contestant time budget must match quiz timing mode'); END;
CREATE TRIGGER contestant_timing_update BEFORE UPDATE OF total_time_limit, quiz_id ON contestants
WHEN ((SELECT timing_mode FROM quizzes WHERE id = NEW.quiz_id) = 'per_contestant') != (NEW.total_time_limit IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'Contestant time budget must match quiz timing mode'); END;
PRAGMA user_version = 5;
