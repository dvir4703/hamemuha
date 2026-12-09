import { AnswerSelection } from './AnswerSelection';
import { LiveTextHints } from './LiveTextHints';
import { LiveQuestionHeader } from './LiveQuestionHeader';
import type { LiveQuestionTypeProps } from './types';
import {
  getInitialHintCount,
  getOrderedHints,
} from '../../../utils/liveQuestion';

export function LiveAssociationHints(props: LiveQuestionTypeProps) {
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ');
  const answerTexts = new Set(
    props.question.answers.map((answer) => normalize(answer.answer_text)),
  );
  const revealedHintAnswerTexts = new Set(
    getOrderedHints(props.question)
      .slice(0, getInitialHintCount(props.question) + props.revealedHints)
      .map((hint) => normalize(hint.hint_text ?? ''))
      .filter((text) => answerTexts.has(text)),
  );
  return (
    <section
      className="live-question live-question--association"
      aria-labelledby="live-association-heading"
    >
      <LiveQuestionHeader
        headingId="live-association-heading"
        imagePath={props.question.image_path}
        title={props.question.question_text}
      />

      <div className="live-association__answers">
        <div className="live-association__answers-label" aria-hidden="true">
          <span />
          אפשרויות תשובה
          <span />
        </div>
        <AnswerSelection
          {...props}
          compact
          revealedHintAnswerTexts={revealedHintAnswerTexts}
        />
      </div>
      <LiveTextHints
        question={props.question}
        revealedHints={props.revealedHints}
        answerTexts={answerTexts}
      />
    </section>
  );
}
