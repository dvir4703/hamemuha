import { Coins } from 'lucide-react';

import { pointsForCorrectAnswers } from '../../../utils/liveQuestion';

/** Editor-only explanation of how the question's points split between answers. */
export function AnswerPointsSummary({
  points,
  correctCount = 1,
}: {
  points: number;
  correctCount?: number;
}) {
  const dividesEvenly = correctCount > 0 && points % correctCount === 0;
  return (
    <div
      className="flex items-start gap-3 rounded-2xl border border-amber/40 bg-amber/10 px-4 py-3.5 text-ink"
      role="note"
      aria-label="חלוקת הניקוד"
    >
      <Coins className="mt-0.5 shrink-0 text-amber-dark" size={24} />
      <div className="text-lg leading-7">
        {correctCount === 0 ? (
          <strong>
            סמנו תשובה נכונה כדי לראות כמה נקודות היא שווה (ניקוד השאלה:{' '}
            {points})
          </strong>
        ) : correctCount === 1 ? (
          <strong>התשובה הנכונה שווה {points} נקודות</strong>
        ) : dividesEvenly ? (
          <>
            <strong className="block">
              כל תשובה נכונה שווה {points / correctCount} נקודות
            </strong>
            <span className="text-ink/65">
              {points} נקודות לשאלה ÷ {correctCount} תשובות נכונות
            </span>
          </>
        ) : (
          <>
            <strong className="block">
              {points} נקודות לא מתחלקות שווה בשווה בין {correctCount} תשובות
              נכונות
            </strong>
            <span className="text-ink/65">
              {Array.from({ length: correctCount }, (_, index) => {
                const count = index + 1;
                return `${count === 1 ? 'תשובה אחת' : `${count} תשובות`} = ${pointsForCorrectAnswers(points, count, correctCount)}`;
              }).join(' · ')}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
