import { Lightbulb } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { QuestionWithRelations } from '../../../types';
import { hasHebrewMarks } from '../../../utils/hebrewText';
import {
  getOrderedHints,
  getInitialHintCount,
} from '../../../utils/liveQuestion';
export function LiveTextHints({
  question,
  revealedHints,
  answerTexts,
}: {
  question: QuestionWithRelations;
  revealedHints: number;
  answerTexts?: Set<string>;
}) {
  const shouldReduceMotion = useReducedMotion();
  const hints = getOrderedHints(question);
  const visibleHints = hints.slice(
    0,
    getInitialHintCount(question) + revealedHints,
  );
  const distinctHints = visibleHints.filter(
    (hint) =>
      !answerTexts?.has((hint.hint_text ?? '').trim().replace(/\s+/g, ' ')),
  );
  if (distinctHints.length === 0) return null;
  return (
    <div className="live-hints-stage">
      <div className="live-hints-stage__header">
        <span className="live-hints-stage__title">
          <Lightbulb size={18} aria-hidden="true" />
          רמזים שנחשפו · {visibleHints.length} מתוך {hints.length}
        </span>
      </div>

      <AnimatePresence initial={false}>
        <motion.ol layout className="live-hints-grid" aria-live="polite">
          {distinctHints.map((hint, visibleIndex) => {
            const index = hints.indexOf(hint);
            return (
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
                data-current={visibleIndex === distinctHints.length - 1}
              >
                <div className="live-hint-item__copy">
                  <span className="live-hint-item__label">
                    {index === 0 ? 'הרמז הראשון' : `רמז ${index + 1}`}
                  </span>
                  <p data-niqqud={hasHebrewMarks(hint.hint_text)}>
                    {hint.hint_text || 'רמז ללא טקסט'}
                  </p>
                </div>
              </motion.li>
            );
          })}
        </motion.ol>
      </AnimatePresence>
    </div>
  );
}
