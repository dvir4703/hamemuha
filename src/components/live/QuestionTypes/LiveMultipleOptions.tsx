import { useEffect, useRef } from 'react';

import { LiveTextHints } from './LiveTextHints';
import { LiveQuestionHeader } from './LiveQuestionHeader';
import type { LiveQuestionTypeProps } from './types';

export function LiveMultipleOptions({
  question,
  revealedHints,
  timeoutExpired,
  onSubmit,
  disabled = false,
}: LiveQuestionTypeProps) {
  const timeoutHandledRef = useRef(false);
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
        mediaPaused={disabled}
      />

      <LiveTextHints question={question} revealedHints={revealedHints} />
    </section>
  );
}
