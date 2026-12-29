import { motion, useReducedMotion } from 'framer-motion';

import type { QuestionWithRelations } from '../../../types';
import { selectShowingSeed, useLiveStore } from '../../../store/liveStore';
import { hasHebrewMarks } from '../../../utils/hebrewText';
import { getShownAnswers } from '../../../utils/liveQuestion';

/** Longer answers read better one below the other than in narrow columns. */
const LONG_ANSWER_LENGTH = 32;

/**
 * The revealed answers. An association task lists only its correct answers;
 * other option questions list every option with the correct one marked.
 */
export function AnswerOptionsReveal({
  question,
}: {
  question: QuestionWithRelations;
}) {
  const shouldReduceMotion = useReducedMotion();
  const correctOnly = question.question_type === 'association_hints';
  const showingSeed = useLiveStore(selectShowingSeed);
  const shownAnswers = getShownAnswers(question, showingSeed).filter(
    (answer) => !correctOnly || answer.is_correct,
  );

  return (
    <div
      className="live-feedback__answer-options"
      data-correct-only={correctOnly}
      data-count={shownAnswers.length}
      data-long={shownAnswers.some(
        (answer) => answer.answer_text.length > LONG_ANSWER_LENGTH,
      )}
    >
      {shownAnswers.map((answer, index) => (
        <motion.div
          key={answer.id}
          initial={
            shouldReduceMotion
              ? false
              : { opacity: 0, x: index % 2 === 0 ? 24 : -24 }
          }
          animate={{ opacity: 1, x: 0 }}
          transition={{
            delay: shouldReduceMotion ? 0 : 0.34 + index * 0.07,
            duration: 0.34,
          }}
          className="live-feedback__answer-option"
          data-correct={answer.is_correct}
        >
          <span data-niqqud={hasHebrewMarks(answer.answer_text)}>
            {answer.answer_text}
          </span>
          {answer.is_correct && !correctOnly ? <strong>נכון</strong> : null}
        </motion.div>
      ))}
    </div>
  );
}
