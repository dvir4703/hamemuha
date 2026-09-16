import { useEffect, useRef } from 'react';
import { Lightbulb } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import { getOrderedHints } from '../../../utils/liveQuestion';
import { LiveQuestionHeader } from './LiveQuestionHeader';
import type { LiveQuestionTypeProps } from './types';

export function LiveMultipleOptions({
  question,
  revealedHints,
  timeoutExpired,
  onSubmit,
  disabled = false,
}: LiveQuestionTypeProps) {
  const shouldReduceMotion = useReducedMotion();
  const timeoutHandledRef = useRef(false);
  const hints = getOrderedHints(question);
  const visibleHints = hints.slice(
    0,
    Math.min(hints.length, revealedHints + 1),
  );

  useEffect(() => {
    if (disabled || !timeoutExpired || timeoutHandledRef.current) return;
    timeoutHandledRef.current = true;
    onSubmit(false, 0, true);
  }, [disabled, onSubmit, timeoutExpired]);

  return (
    <section
      className="live-question live-question--multiple-options"
      aria-labelledby="live-multiple-options-heading"
    >
      <LiveQuestionHeader
        headingId="live-multiple-options-heading"
        imagePath={question.image_path}
        title={question.question_text}
      />

      <div className="live-hints-stage">
        <div className="live-hints-stage__header">
          <span className="live-hints-stage__title">
            <Lightbulb size={18} aria-hidden="true" />
            רמזים שנחשפו · {visibleHints.length} מתוך {hints.length}
          </span>
        </div>

        <AnimatePresence initial={false}>
          <motion.ol layout className="live-hints-grid" aria-live="polite">
            {visibleHints.map((hint, index) => (
              <motion.li
                layout
                key={hint.id}
                initial={
                  index === 0 || shouldReduceMotion
                    ? false
                    : {
                        opacity: 0,
                        x: index % 2 === 0 ? 52 : -52,
                        y: -16,
                        scale: 1.16,
                        rotate: index % 2 === 0 ? -9 : 9,
                      }
                }
                animate={{ opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, y: -12, scale: 0.98 }}
                transition={{
                  type: 'spring',
                  stiffness: 190,
                  damping: 12,
                  mass: 0.86,
                }}
                className="live-hint-item"
                data-current={index === visibleHints.length - 1}
              >
                <div className="live-hint-item__copy">
                  <span className="live-hint-item__label">
                    {index === 0 ? 'הרמז הראשון' : `רמז ${index + 1}`}
                  </span>
                  <p>{hint.hint_text || 'רמז ללא טקסט'}</p>
                </div>
              </motion.li>
            ))}
          </motion.ol>
        </AnimatePresence>

        {hints.length === 0 ? (
          <p className="live-question__empty-message">
            לא הוגדרו רמזים לשאלה הזו.
          </p>
        ) : null}
      </div>
    </section>
  );
}
