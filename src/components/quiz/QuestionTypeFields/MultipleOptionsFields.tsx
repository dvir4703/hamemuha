import { Eye, Focus } from 'lucide-react';

import { QuestionMediaPicker } from '../QuestionMediaPicker';
import { AnswerPointsSummary } from './AnswerPointsSummary';
import type { FieldErrors, HintDraft } from './types';
import { TextHintsFields } from './TextHintsFields';

interface MultipleOptionsFieldsProps {
  questionText: string;
  mediaPath: string | null;
  mediaUrl: string | null;
  isSelectingMedia: boolean;
  correctAnswerText: string;
  hints: HintDraft[];
  questionPoints: number;
  initialHintCount: number;
  onInitialHintCountChange: (count: number) => void;
  errors: FieldErrors;
  onQuestionTextChange: (value: string) => void;
  onSelectMedia: () => void;
  onRemoveMedia: () => void;
  onCorrectAnswerChange: (value: string) => void;
  onHintsChange: (hints: HintDraft[]) => void;
}

export function MultipleOptionsFields({
  questionText,
  mediaPath,
  mediaUrl,
  isSelectingMedia,
  correctAnswerText,
  hints,
  questionPoints,
  initialHintCount,
  onInitialHintCountChange,
  errors,
  onQuestionTextChange,
  onSelectMedia,
  onRemoveMedia,
  onCorrectAnswerChange,
  onHintsChange,
}: MultipleOptionsFieldsProps) {
  return (
    <div className="space-y-7">
      <section className="rounded-[22px] border border-coral/15 bg-coral/[0.035] p-5">
        <div className="mb-4 flex items-center gap-3 text-coral">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white shadow-sm">
            <Focus size={20} />
          </span>
          <div>
            <h3 className="font-display font-black">השאלה</h3>
            <p className="text-xs text-ink/45">
              השאלה שמוצגת למתמודד לפני הרמזים המדורגים
            </p>
          </div>
        </div>
        <label
          htmlFor="multiple-options-question"
          className="mb-2 block text-sm font-bold text-ink/65"
        >
          טקסט השאלה
        </label>
        <textarea
          id="multiple-options-question"
          value={questionText}
          onChange={(event) => onQuestionTextChange(event.target.value)}
          rows={3}
          aria-invalid={Boolean(errors.questionText)}
          className={`w-full resize-y rounded-2xl border bg-white px-4 py-3.5 font-semibold outline-none focus:ring-4 ${errors.questionText ? 'border-coral focus:ring-coral/10' : 'border-ink/10 focus:border-coral focus:ring-coral/10'}`}
          placeholder="למשל: מי הדמות המסתתרת?"
        />
        {errors.questionText ? (
          <p className="mt-2 text-sm font-bold text-red-700">
            {errors.questionText}
          </p>
        ) : null}
        <div className="mt-5">
          <QuestionMediaPicker
            mediaPath={mediaPath}
            mediaUrl={mediaUrl}
            isSelecting={isSelectingMedia}
            onSelect={onSelectMedia}
            onRemove={onRemoveMedia}
            label="מדיה לשאלה (אופציונלי)"
          />
        </div>
      </section>

      <section className="rounded-[22px] border border-sky-200 bg-sky-50/60 p-5">
        <label
          htmlFor="multiple-options-correct-answer"
          className="mb-2 block text-sm font-bold text-ink/65"
        >
          התשובה הנכונה
        </label>
        <input
          id="multiple-options-correct-answer"
          value={correctAnswerText}
          onChange={(event) => onCorrectAnswerChange(event.target.value)}
          aria-invalid={Boolean(errors.correctAnswerText)}
          className={`w-full rounded-2xl border bg-white px-4 py-3.5 font-semibold outline-none focus:ring-4 ${errors.correctAnswerText ? 'border-coral focus:ring-coral/10' : 'border-ink/10 focus:border-sky-600 focus:ring-sky-600/10'}`}
          placeholder="התשובה שתוצג לקונטרולר ובמסך התשובה"
        />
        {errors.correctAnswerText ? (
          <p className="mt-2 text-sm font-bold text-red-700">
            {errors.correctAnswerText}
          </p>
        ) : null}
        <div className="mt-4">
          <AnswerPointsSummary points={questionPoints} />
        </div>
        <p className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 text-sm text-sky-900">
          <Eye size={17} /> התשובה אינה מוצגת למתמודד; המנחה שופט אותה בעל־פה
          באמצעות F1/F2.
        </p>
      </section>

      <TextHintsFields
        hints={hints}
        questionPoints={questionPoints}
        errors={errors}
        initialHintCount={initialHintCount}
        onHintsChange={onHintsChange}
        onInitialHintCountChange={onInitialHintCountChange}
      />
    </div>
  );
}
