import { Eye, Lightbulb, Plus, Trash2 } from 'lucide-react';
import { createHintDraft, type HintDraft, type FieldErrors } from './types';
export interface TextHintsFieldsProps {
  hints: HintDraft[];
  errors: FieldErrors;
  questionPoints: number;
  initialHintCount: number;
  onHintsChange: (hints: HintDraft[]) => void;
  onInitialHintCountChange: (count: number) => void;
}
export function TextHintsFields({
  hints,
  errors,
  questionPoints,
  initialHintCount,
  onHintsChange,
  onInitialHintCountChange,
}: TextHintsFieldsProps) {
  const remainingPoints = (penalty: number) =>
    Math.max(0, questionPoints - penalty);
  const finalPenalty =
    hints.length > initialHintCount ? hints[hints.length - 1].pointsPenalty : 0;
  const updateHint = (key: string, changes: Partial<HintDraft>) => {
    onHintsChange(
      hints.map((hint) =>
        hint.key === key ? { ...hint, ...changes, hintType: 'text' } : hint,
      ),
    );
  };
  return (
    <section className="rounded-[22px] border border-amber/30 bg-amber/[0.07] p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white text-amber-dark shadow-sm">
            <Lightbulb size={21} />
          </span>
          <div>
            <h3 className="font-display font-black">רמזים מדורגים</h3>
            <p className="text-xs text-ink/45">
              הרמזים ההתחלתיים מוצגים ללא הפחתת נקודות; השאר נחשפים באמצעות F4.
              בכל רמז מציינים את סך הנקודות שיופחתו עד אליו.
            </p>
          </div>
        </div>
        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-bold text-amber-dark shadow-sm">
          {hints.length} רמזים
        </span>
      </div>

      <label className="mb-4 block text-sm font-bold text-ink/65">
        מספר רמזים בתחילת השאלה
        <select
          aria-label="מספר רמזים בתחילת השאלה"
          value={Math.min(initialHintCount, hints.length)}
          onChange={(event) =>
            onInitialHintCountChange(Number(event.target.value))
          }
          className="mt-2 block w-full rounded-xl border border-ink/10 bg-white px-3 py-2.5"
        >
          {Array.from({ length: hints.length + 1 }, (_, count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </select>
      </label>
      <p className="mb-4 rounded-xl bg-white px-4 py-3 text-sm font-bold text-ink/70">
        ניקוד השאלה: {questionPoints} נקודות. לאחר כל הרמזים נשארות{' '}
        {remainingPoints(finalPenalty)} נקודות.
        <span className="mt-1 block font-normal">
          בכל רמז נוסף מוצג הניקוד שיישאר לאחר חשיפתו.
        </span>
      </p>
      <div className="space-y-3">
        {hints.map((hint, index) => (
          <div
            key={hint.key}
            className="grid gap-2 rounded-2xl border border-amber/25 bg-white p-3 md:grid-cols-[auto_minmax(0,1fr)_8rem_auto] md:items-end"
          >
            <span className="mb-2 grid h-9 w-9 place-items-center rounded-xl bg-amber/15 font-display text-sm font-black text-amber-dark md:mb-0">
              {index + 1}
            </span>
            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink/50">
                טקסט הרמז{' '}
                {index < initialHintCount ? (
                  <span className="inline-flex items-center gap-1 text-teal">
                    <Eye size={13} /> גלוי בהתחלה
                  </span>
                ) : null}
              </span>
              <input
                value={hint.hintText}
                aria-label={`טקסט רמז ${index + 1}`}
                onChange={(event) =>
                  updateHint(hint.key, { hintText: event.target.value })
                }
                aria-invalid={Boolean(errors.hints)}
                className="w-full rounded-xl border border-ink/10 px-3 py-2.5 outline-none focus:border-amber"
                placeholder="רמז קצר"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-ink/50">
                סך הפחתת נקודות
              </span>
              <input
                type="number"
                min="0"
                max={questionPoints}
                disabled={index < initialHintCount}
                step="1"
                value={hint.pointsPenalty}
                aria-label={`הפחתת נקודות לרמז ${index + 1}`}
                onChange={(event) =>
                  updateHint(hint.key, {
                    pointsPenalty: Number(event.target.value),
                  })
                }
                className="w-full rounded-xl border border-ink/10 px-3 py-2.5 outline-none focus:border-amber"
              />
              {index < initialHintCount ? (
                <span className="mt-1 block text-xs font-semibold text-teal">
                  נשארות {questionPoints} נקודות · רמז התחלתי חינם
                </span>
              ) : (
                <span className="mt-1 block text-xs font-semibold text-amber-dark">
                  נשארות {remainingPoints(hint.pointsPenalty)} מתוך{' '}
                  {questionPoints} נקודות
                </span>
              )}
            </label>
            <button
              type="button"
              onClick={() =>
                onHintsChange(hints.filter((item) => item.key !== hint.key))
              }
              className="mb-0.5 rounded-xl p-2 text-ink/30 hover:bg-coral/10 hover:text-coral disabled:opacity-20"
              aria-label={`הסרת רמז ${index + 1}`}
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}
      </div>
      {errors.hints ? (
        <p className="mt-2 text-sm font-bold text-red-700">{errors.hints}</p>
      ) : null}
      <button
        type="button"
        onClick={() => onHintsChange([...hints, createHintDraft('text')])}
        className="mt-3 inline-flex items-center gap-2 rounded-xl border border-dashed border-amber/50 px-4 py-2.5 text-sm font-bold text-amber-dark hover:bg-amber/10"
      >
        <Plus size={17} /> הוספת רמז
      </button>
    </section>
  );
}
