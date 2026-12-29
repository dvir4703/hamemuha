import { useState } from 'react';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import { getErrorMessage } from '../../utils/errors';
import { getQuestionMediaType } from '../../utils/media';
import { QuestionMediaPicker } from './QuestionMediaPicker';

function MediaSlot({
  label,
  path,
  onChange,
  onError,
}: {
  label: string;
  path: string | null;
  onChange: (path: string | null) => void;
  onError: (message: string) => void;
}) {
  const url = useMediaUrl(path);
  const [selecting, setSelecting] = useState(false);
  const select = async () => {
    setSelecting(true);
    try {
      const selected = await window.api.file.selectAndSaveMedia(
        'question-interludes',
        true,
      );
      if (selected) {
        if (
          !['image', 'video'].includes(getQuestionMediaType(selected) ?? '')
        ) {
          throw new Error('יש לבחור תמונה או סרטון בלבד.');
        }
        onChange(selected);
      }
    } catch (error) {
      onError(getErrorMessage(error, 'בחירת המדיה נכשלה.'));
    } finally {
      setSelecting(false);
    }
  };
  return (
    <div
      role="group"
      aria-label={label}
      className="min-w-0 rounded-2xl border border-ink/10 bg-canvas/50 p-4"
    >
      <QuestionMediaPicker
        label={label}
        mediaPath={path}
        mediaUrl={url}
        isSelecting={selecting}
        onSelect={() => void select()}
        onRemove={() => onChange(null)}
        visualOnly
      />
    </div>
  );
}

export function QuestionInterludesFields({
  before,
  after,
  onBeforeChange,
  onAfterChange,
  onError,
}: {
  before: string | null;
  after: string | null;
  onBeforeChange: (path: string | null) => void;
  onAfterChange: (path: string | null) => void;
  onError: (message: string) => void;
}) {
  return (
    <details
      className="rounded-[26px] border border-ink/[0.06] bg-white p-5 shadow-card sm:p-6"
      open={before || after ? true : undefined}
    >
      <summary className="cursor-pointer font-display text-lg font-black">
        מדיה לפני ואחרי השאלה{' '}
        <span className="text-sm font-normal text-ink/50">(אופציונלי)</span>
      </summary>
      <p className="mt-2 text-sm leading-6 text-ink/55">
        התמונה או הסרטון יוצגו בין שלבי המשחק, והזמן של המתמודד נשמר.
      </p>
      <div className="mt-5 grid gap-6 xl:grid-cols-2">
        <MediaSlot
          label="לפני השאלה"
          path={before}
          onChange={onBeforeChange}
          onError={onError}
        />
        <MediaSlot
          label="אחרי התשובה"
          path={after}
          onChange={onAfterChange}
          onError={onError}
        />
      </div>
    </details>
  );
}
