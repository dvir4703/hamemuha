import { AnswerOptionsEditor } from './AnswerOptionsEditor';
import type { AnswerDraft, FieldErrors } from './types';

interface AssociationHintsFieldsProps {
  answers: AnswerDraft[];
  questionPoints: number;
  errors: FieldErrors;
  onAnswersChange: (answers: AnswerDraft[]) => void;
}

/** Association task: a question whose options are all visible, without hints. */
export function AssociationHintsFields({
  answers,
  questionPoints,
  errors,
  onAnswersChange,
}: AssociationHintsFieldsProps) {
  return (
    <AnswerOptionsEditor
      answers={answers}
      questionPoints={questionPoints}
      onChange={onAnswersChange}
      error={errors.answers}
      title="אפשרויות התשובה"
      addLabel="הוספת אפשרות"
      accent="amber"
    />
  );
}
