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

it.each(['multiple_options', 'association_hints'] as const)(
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

it('open answers display their answer on successful feedback', () => {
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
  expect(screen.getByText('אב גד')).toBeTruthy();
});
