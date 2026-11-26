import { motion, useReducedMotion } from 'framer-motion';
import type { CSSProperties } from 'react';

// Preserve code-point indexes: stored prereveals and hints include spaces.
function answerWords(answer: string) {
  const words: Array<Array<{ character: string; position: number }>> = [];
  let current: Array<{ character: string; position: number }> = [];
  Array.from(answer.trim()).forEach((character, position) => {
    if (/\s/u.test(character)) {
      if (current.length) words.push(current);
      current = [];
    } else current.push({ character, position });
  });
  if (current.length) words.push(current);
  return words;
}

interface LetterAnswerBoardProps {
  answer: string;
  revealedPositions?: ReadonlySet<number>;
  revealAll?: boolean;
}

export function LetterAnswerBoard({
  answer,
  revealedPositions,
  revealAll = false,
}: LetterAnswerBoardProps) {
  const reduceMotion = useReducedMotion();
  return (
    <div
      className="live-letter-board"
      dir="rtl"
      role="group"
      aria-label={
        revealAll ? `התשובה הנכונה: ${answer}` : 'תיבות התשובה — מענה בעל פה'
      }
    >
      {answerWords(answer).map((word) => (
        <span
          key={word[0].position}
          className="live-letter-board__word"
          style={
            {
              '--word-units': word.length * 4.15 + (word.length - 1) * 0.55,
            } as CSSProperties
          }
        >
          {word.map(({ character, position }) => {
            const revealed =
              revealAll || Boolean(revealedPositions?.has(position));
            return (
              <motion.span
                key={`${position}-${revealed}`}
                data-answer-position={position}
                data-filled={revealed}
                data-revealed={revealed}
                aria-label={`אות ${position + 1}: ${revealed ? character : 'ריקה'}`}
                initial={
                  reduceMotion || !revealed ? false : { scale: 1.3, y: -12 }
                }
                animate={{ scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 410, damping: 18 }}
                className="live-letter-board__tile"
              >
                <span>{revealed ? character : '\u00a0'}</span>
              </motion.span>
            );
          })}
        </span>
      ))}
    </div>
  );
}
