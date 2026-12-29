import type {
  Answer,
  Hint,
  QuestionType,
  QuestionWithRelations,
} from '../types';

/**
 * Answers in the order the audience sees them. With "ערבוב אקראי" the order
 * depends on the seed, so one showing keeps the same order on the question and
 * answer screens and the next showing gets a new one.
 */
export function getShownAnswers(
  question: QuestionWithRelations,
  showingSeed: number,
): Answer[] {
  const answers = [...question.answers].sort(
    (a, b) => a.display_order - b.display_order || a.id - b.id,
  );
  if (!question.shuffle_answers || question.question_type !== 'multiple_choice')
    return answers;

  let state = (Math.imul(question.id, 0x9e3779b1) ^ showingSeed) >>> 0;
  const random = () => {
    // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  for (let index = answers.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [answers[index], answers[target]] = [answers[target], answers[index]];
  }
  return answers;
}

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
