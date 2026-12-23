import type { Hint, QuestionType, QuestionWithRelations } from '../types';

export function getOrderedHints(question: QuestionWithRelations): Hint[] {
  return [...question.hints].sort(
    (a, b) => a.hint_order - b.hint_order || a.id - b.id,
  );
}

export function getRevealableHints(question: QuestionWithRelations): Hint[] {
  const hints = getOrderedHints(question);
  if (question.question_type === 'complete_sentence') return hints;
  // Association tasks show every option from the start and never use hints;
  // hints stored by older versions are ignored.
  if (question.question_type === 'multiple_options')
    return hints.slice(getInitialHintCount(question));
  return [];
}

export function getInitialHintCount(question: QuestionWithRelations): number {
  return Math.min(
    question.hints.length,
    Math.max(0, question.initial_hint_count ?? 1),
  );
}

export function isSelectionQuestion(type: QuestionType): boolean {
  return ['multiple_choice', 'true_false', 'association_hints'].includes(type);
}

/** Points for selecting some of the correct answers of a multi-answer question. */
export function pointsForCorrectAnswers(
  points: number,
  selectedCorrect: number,
  correctCount: number,
): number {
  if (correctCount <= 0) return 0;
  return Math.floor((points * selectedCorrect) / correctCount);
}

/** Per-answer value shown beside a correct answer; "כ־" marks a rounded one. */
export function pointsPerAnswerLabel(
  points: number,
  correctCount: number,
): string {
  if (correctCount <= 0) return '';
  const value = points / correctCount;
  return Number.isInteger(value)
    ? `${value} נק׳`
    : `כ־${Math.round(value * 10) / 10} נק׳`;
}

export function chooseFiftyFiftyHiddenIds(
  question: QuestionWithRelations,
): number[] {
  const correctCount = question.answers.filter(
    (answer) => answer.is_correct,
  ).length;
  const wrongIds = question.answers
    .filter((answer) => !answer.is_correct)
    .map((answer) => answer.id);
  const hiddenCount = wrongIds.length - correctCount;
  if (hiddenCount <= 0) return [];

  for (let index = wrongIds.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [wrongIds[index], wrongIds[target]] = [wrongIds[target], wrongIds[index]];
  }
  return wrongIds.slice(0, hiddenCount);
}

export function calculatePotentialPoints(
  question: QuestionWithRelations,
  revealedHints: number,
  fiftyFiftyUsed = false,
): number {
  if (question.question_type === 'multiple_choice' && fiftyFiftyUsed) {
    return Math.floor(question.points / 2);
  }

  const revealed = getRevealableHints(question).slice(
    0,
    Math.max(0, revealedHints),
  );
  // In staged text-hint questions the editor stores the total deduction at
  // each stage (3, 6, 9), not three independent deductions to add together.
  const penalty =
    question.question_type === 'multiple_options'
      ? (revealed.at(-1)?.points_penalty ?? 0)
      : revealed.reduce((total, hint) => total + hint.points_penalty, 0);

  return Math.max(0, question.points - penalty);
}
