-- Preserve the first marked correct option as the controller-facing answer
-- before removing the retired answer-option model from type 5.
UPDATE questions
SET correct_answer_text = (
    SELECT answers.answer_text
    FROM answers
    WHERE answers.question_id = questions.id
      AND answers.is_correct = 1
    ORDER BY answers.display_order ASC, answers.id ASC
    LIMIT 1
)
WHERE question_type = 'multiple_options'
  AND (correct_answer_text IS NULL OR TRIM(correct_answer_text) = '')
  AND EXISTS (
    SELECT 1
    FROM answers
    WHERE answers.question_id = questions.id
      AND answers.is_correct = 1
  );

DELETE FROM answers
WHERE question_id IN (
    SELECT id
    FROM questions
    WHERE question_type = 'multiple_options'
);

-- Type 5 supports graded text hints only. Keep valid historical text hints.
DELETE FROM hints
WHERE hint_type <> 'text'
  AND question_id IN (
    SELECT id
    FROM questions
    WHERE question_type = 'multiple_options'
  );

UPDATE questions
SET shuffle_answers = 0
WHERE question_type = 'multiple_options'
  AND shuffle_answers <> 0;
