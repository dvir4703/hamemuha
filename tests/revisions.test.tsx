import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { question, seed } from './fixtures';
import { selectCurrentQuestion, useLiveStore } from '../src/store/liveStore';
import { useKeyboard } from '../src/hooks/useKeyboard';
import { LiveTextHints } from '../src/components/live/QuestionTypes/LiveTextHints';
import { AnswerFeedbackScreen } from '../src/components/live/AnswerFeedback/AnswerFeedbackScreen';
import { LetterAnswerBoard } from '../src/components/live/QuestionTypes/LetterAnswerBoard';
import { OpeningScreen } from '../src/pages/LiveGame/OpeningScreen';
import { LiveQuestionRenderer } from '../src/components/live/LiveQuestionRenderer';
import { calculatePotentialPoints } from '../src/utils/liveQuestion';

it('groups whole words while preserving hint indexes across spaces, line breaks and Unicode', () => {
  const view = render(
    <LetterAnswerBoard
      answer={'  אב  גד\nה😀  '}
      revealedPositions={new Set([1, 4, 8])}
    />,
  );
  const words = view.container.querySelectorAll('.live-letter-board__word');
  expect(words).toHaveLength(3);
  expect(
    Array.from(words, (word) =>
      Array.from(word.children, (tile) =>
        Number(tile.getAttribute('data-answer-position')),
      ),
    ),
  ).toEqual([
    [0, 1],
    [4, 5],
    [7, 8],
  ]);
  expect(screen.getByLabelText('אות 2: ב')).toBeTruthy();
  expect(screen.getByLabelText('אות 5: ג')).toBeTruthy();
  expect(screen.getByLabelText('אות 9: 😀')).toBeTruthy();
  expect(screen.getByLabelText('אות 1: ריקה')).toBeTruthy();
  view.rerender(<LetterAnswerBoard answer={'  אב  גד\nה😀  '} revealAll />);
  expect(
    Array.from(
      view.container.querySelectorAll('.live-letter-board__word'),
      (word) => word.textContent,
    ),
  ).toEqual(['אב', 'גד', 'ה😀']);
});

it('opening start respects disabled state for both click and Enter', () => {
  const start = vi.fn();
  const view = render(
    <OpeningScreen canStart enabled={false} onBeginIntro={start} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'התחל!' }));
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(start).not.toHaveBeenCalled();
  view.rerender(<OpeningScreen canStart enabled onBeginIntro={start} />);
  fireEvent.click(screen.getByRole('button', { name: 'התחל!' }));
  expect(start).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(start).toHaveBeenCalledTimes(2);
});

it.each(['multiple_choice', 'association_hints'] as const)(
  '%s grants proportional credit even with wrong selections and never stacks points on reentry',
  (type) => {
    const q = question(type);
    q.answers.forEach((answer, index) => {
      answer.is_correct = index < 4;
    });
    q.points = 100;
    seed([q]);
    for (const index of [0, 1, 5])
      useLiveStore.getState().toggleSelectedAnswer(q.answers[index].id);
    useLiveStore.getState().submitSelectedAnswer();
    expect(useLiveStore.getState().lastAnswerResult).toMatchObject({
      pointsAwarded: 50,
      isPartial: true,
    });
    expect(useLiveStore.getState().scoresByContestant.get(1)).toBe(50);
    useLiveStore.getState().jumpToContestant(1);
    for (const answer of q.answers)
      useLiveStore.getState().toggleSelectedAnswer(answer.id);
    useLiveStore.getState().submitSelectedAnswer();
    expect(useLiveStore.getState().scoresByContestant.get(1)).toBe(100);
  },
);

it.each(['multiple_options'] as const)(
  '%s starts with configured free hints, charges only new hints, and hides empty audience messages',
  (type) => {
    const q = question(type);
    q.hints = question('multiple_options').hints;
    q.initial_hint_count = 2;
    seed([q]);
    const view = render(<LiveTextHints question={q} revealedHints={0} />);
    expect(screen.getByText('רמז ראשון')).toBeTruthy();
    expect(screen.getByText('רמז שני')).toBeTruthy();
    expect(screen.queryByText('רמז שלישי')).toBeNull();
    act(() => {
      useLiveStore.getState().revealNextHint();
    });
    expect(useLiveStore.getState().potentialPointsForCurrentQuestion).toBe(7);
    expect(useLiveStore.getState().statsByContestant.get(1)?.hintsUsed).toBe(1);
    view.rerender(<LiveTextHints question={q} revealedHints={1} />);
    expect(screen.getByText('רמז שלישי')).toBeTruthy();
    view.rerender(
      <LiveTextHints question={{ ...q, hints: [] }} revealedHints={0} />,
    );
    expect(view.container.textContent).toBe('');
    view.rerender(
      <LiveTextHints
        question={{ ...q, initial_hint_count: 0 }}
        revealedHints={0}
      />,
    );
    expect(view.container.textContent).toBe('');
  },
);

it.each(['multiple_options'] as const)(
  '%s uses each configured deduction as the total at that hint stage',
  (type) => {
    const q = question(type);
    q.points = 12;
    q.initial_hint_count = 2;
    q.hints = [0, 0, 3, 6, 9].map((points_penalty, index) => ({
      id: index + 1,
      question_id: q.id,
      hint_type: 'text' as const,
      hint_text: `רמז ${index + 1}`,
      hint_order: index + 1,
      points_penalty,
    }));
    expect(
      [0, 1, 2, 3].map((count) => calculatePotentialPoints(q, count)),
    ).toEqual([12, 9, 6, 3]);
    seed([q]);
    for (const score of [9, 6, 3]) {
      act(() => useLiveStore.getState().revealNextHint());
      expect(useLiveStore.getState().potentialPointsForCurrentQuestion).toBe(
        score,
      );
    }
  },
);

it('association shows every option from the start, ignores stored hints and caps selection', () => {
  const q = question('association_hints');
  q.points = 12;
  q.answers.forEach((answer, index) => {
    answer.is_correct = index < 3;
  });
  // A question saved by an older version may still carry hints.
  q.initial_hint_count = 1;
  q.hints = [0, 1].map((index) => ({
    id: index + 1,
    question_id: q.id,
    hint_type: 'text' as const,
    hint_text: `רמז ישן ${index}`,
    hint_order: index + 1,
    points_penalty: 5,
  }));
  seed([q]);
  render(
    <LiveQuestionRenderer
      question={q}
      revealedHints={0}
      timeoutExpired={false}
    />,
  );
  expect(screen.getAllByRole('button')).toHaveLength(q.answers.length);
  expect(screen.queryByText(/רמז/)).toBeNull();
  act(() => useLiveStore.getState().revealNextHint());
  expect(useLiveStore.getState().potentialPointsForCurrentQuestion).toBe(12);
  expect(useLiveStore.getState().revealedHintsForCurrentQuestion).toBe(0);
  for (const index of [0, 1, 4])
    act(() =>
      useLiveStore.getState().toggleSelectedAnswer(q.answers[index].id),
    );
  expect(
    screen.getByRole('button', { name: /אפשרות 3/ }).hasAttribute('disabled'),
  ).toBe(true);
  act(() => useLiveStore.getState().toggleSelectedAnswer(q.answers[2].id));
  expect(useLiveStore.getState().selectedAnswerIds).toHaveLength(3);
  act(() => useLiveStore.getState().submitSelectedAnswer());
  expect(useLiveStore.getState().lastAnswerResult).toMatchObject({
    pointsAwarded: 8,
    isPartial: true,
  });
});

it('one correct and two wrong association picks reveal all three correct answers, including the picked one', () => {
  const q = question('association_hints');
  q.points = 12;
  q.answers.forEach((answer, index) => {
    answer.is_correct = index < 3;
  });
  seed([q]);
  for (const index of [0, 3, 4])
    act(() =>
      useLiveStore.getState().toggleSelectedAnswer(q.answers[index].id),
    );
  act(() => useLiveStore.getState().submitSelectedAnswer());
  const result = useLiveStore.getState().lastAnswerResult!;
  expect(result).toMatchObject({ pointsAwarded: 4, isPartial: true });
  render(<AnswerFeedbackScreen question={q} result={result} />);
  expect(
    [...document.querySelectorAll('.live-feedback__answer-option')].map(
      (element) => element.textContent,
    ),
  ).toEqual(q.answers.slice(0, 3).map((answer) => answer.answer_text));
});

it('a single-correct association question still lets the player change their choice', () => {
  const q = question('association_hints');
  q.answers.forEach((answer, index) => {
    answer.is_correct = index === 0;
  });
  seed([q]);
  render(
    <LiveQuestionRenderer
      question={q}
      revealedHints={0}
      timeoutExpired={false}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /אפשרות 2/ }));
  fireEvent.click(screen.getByRole('button', { name: /אפשרות 1/ }));
  expect(useLiveStore.getState().selectedAnswerIds).toEqual([q.answers[0].id]);
});

it('F3 skips within a contestant and Enter advances after the last answered question', () => {
  seed([question('open_answer'), question('open_answer', 2)]);
  renderHook(() =>
    useKeyboard({ enabled: true, onExitRequest: () => undefined }),
  );
  fireEvent.keyDown(window, { key: 'F3', code: 'F3' });
  expect(selectCurrentQuestion(useLiveStore.getState())?.id).toBe(2);
  expect(useLiveStore.getState().returnQueueByContestant.get(1)).toEqual([1]);
  fireEvent.keyDown(window, { key: 'F1' });
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(selectCurrentQuestion(useLiveStore.getState())?.id).toBe(1);
  fireEvent.keyDown(window, { key: 'F1' });
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(selectCurrentQuestion(useLiveStore.getState())).toBeNull();
  fireEvent.keyDown(window, { key: 'F3', code: 'F3' });
  expect(useLiveStore.getState().currentContestantId).toBe(1);
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(useLiveStore.getState().currentContestantId).toBe(2);
  expect(selectCurrentQuestion(useLiveStore.getState())?.id).toBe(100);
});

it('correct feedback does not repeat the answer, while keeping the explanation', () => {
  render(
    <AnswerFeedbackScreen
      question={question('open_answer')}
      result={{
        submissionId: 98765,
        questionId: 1,
        isCorrect: true,
        pointsAwarded: 10,
        wasTimeout: false,
      }}
    />,
  );
  expect(screen.getByText('תשובה נכונה!')).toBeTruthy();
  expect(screen.getByText('הסבר')).toBeTruthy();
  expect(screen.queryByText('אב גד')).toBeNull();
});
