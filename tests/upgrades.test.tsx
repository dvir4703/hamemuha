import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LiveGame from '../src/pages/LiveGame/LiveGame';
import {
  playQuestionLoopSound,
  stopQuestionLoopSound,
} from '../src/utils/liveSounds';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { seed, question } from './fixtures';
import { selectCurrentQuestion, useLiveStore } from '../src/store/liveStore';
import { useKeyboard } from '../src/hooks/useKeyboard';
import { useContestantTimer } from '../src/hooks/useContestantTimer';
import { InterludeMediaScreen } from '../src/pages/LiveGame/InterludeMediaScreen';
import { ClosingScreen } from '../src/pages/LiveGame/ClosingScreen';
import { WrongAnswerScreen } from '../src/components/live/AnswerFeedback/WrongAnswerScreen';
import { CorrectAnswerScreen } from '../src/components/live/AnswerFeedback/CorrectAnswerScreen';
import { QuestionInterludesFields } from '../src/components/quiz/QuestionInterludesFields';
const state = () => useLiveStore.getState();
function start(withMedia = true) {
  const q = question('open_answer');
  if (withMedia) {
    q.before_media_path = 'media/before.png';
    q.after_media_path = 'media/after.mp4';
  }
  seed([q, question('open_answer', 2)]);
  useLiveStore.setState({
    quiz: {
      id: 1,
      name: 'חידון',
      timing_mode: 'per_contestant',
      logo_path: null,
      created_at: '',
      updated_at: '',
    },
    gamePhase: 'intro_video',
    remainingTimeMsByContestant: new Map([
      [1, 30000],
      [2, 60000],
    ]),
  });
  state().startGame();
  return q;
}
afterEach(() => {
  cleanup();
  state().resetGame();
  vi.restoreAllMocks();
});
it('keeps time, score and question stable through welcome, before/after media, and independent contestant welcomes', () => {
  vi.useFakeTimers();
  start();
  renderHook(() => useContestantTimer(false));
  const advance = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
      state().tickContestantTimer();
    });
  expect(state().gamePhase).toBe('contestant_intro');
  advance(5000);
  act(() => state().continuePresentation());
  expect(state().gamePhase).toBe('before_media');
  advance(5000);
  expect(state().remainingTimeMsByContestant.get(1)).toBe(30000);
  act(() => state().continuePresentation());
  advance(2100);
  act(() => {
    state().submitAnswer(true, 10);
    state().nextQuestion();
  });
  expect(state().gamePhase).toBe('after_media');
  advance(15000);
  expect(state().scoresByContestant.get(1)).toBe(10);
  expect(state().remainingTimeMsByContestant.get(1)).toBe(27900);
  expect(selectCurrentQuestion(state())?.id).toBe(1);
  act(() => state().continuePresentation());
  expect(selectCurrentQuestion(state())?.id).toBe(2);
  act(() => state().jumpToContestant(2));
  expect(state().gamePhase).toBe('contestant_intro');
  advance(5000);
  expect(state().remainingTimeMsByContestant.get(2)).toBe(60000);
  act(() => {
    state().continuePresentation();
    state().jumpToContestant(1);
  });
  expect(state().gamePhase).toBe('playing');
});
it('only Enter advances presentation, once per keypress, including a held Enter', () => {
  start();
  renderHook(() => useKeyboard({ enabled: true, onExitRequest: vi.fn() }));
  for (const key of ['F3', 'F1', 'ArrowRight', ' '])
    fireEvent.keyDown(window, { key, code: key });
  expect(state().gamePhase).toBe('contestant_intro');
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(state().gamePhase).toBe('before_media');
  fireEvent.keyDown(window, { key: 'Enter', repeat: true });
  expect(state().gamePhase).toBe('before_media');
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(state().gamePhase).toBe('playing');
});
it('skipping does not show after-media, return visits do not replay before-media, and reanswers do not replay after-media', () => {
  start();
  state().continuePresentation();
  state().continuePresentation();
  state().nextQuestion();
  expect(selectCurrentQuestion(state())?.id).toBe(2);
  state().submitAnswer(false, 0);
  state().nextQuestion();
  expect(selectCurrentQuestion(state())?.id).toBe(1);
  expect(state().gamePhase).toBe('playing');
  state().submitAnswer(true, 10);
  state().nextQuestion();
  expect(state().gamePhase).toBe('after_media');
  state().continuePresentation();
  state().previousQuestion();
  state().submitAnswer(true, 10);
  state().nextQuestion();
  expect(state().gamePhase).toBe('playing');
  expect(state().scoresByContestant.get(1)).toBe(10);
});
it('does not let back navigation bypass after-answer media', () => {
  const q = start();
  const second = state().questionsByContestant.get(1)![1];
  second.after_media_path = 'media/second.mp4';
  state().continuePresentation();
  state().continuePresentation();
  state().submitAnswer(true, 10);
  state().nextQuestion();
  expect(state().gamePhase).toBe('after_media');
  state().continuePresentation();
  expect(selectCurrentQuestion(state())?.id).toBe(second.id);
  state().submitAnswer(true, 10);
  state().previousQuestion();
  expect(selectCurrentQuestion(state())?.id).toBe(second.id);
  state().nextQuestion();
  expect(state().gamePhase).toBe('after_media');
  state().continuePresentation();
  expect(state().shownAfterMedia.has(q.id)).toBe(true);
  expect(state().shownAfterMedia.has(second.id)).toBe(true);
});
it('number keys move between contestants from the intro, media, question and answer screens', () => {
  start();
  renderHook(() => useKeyboard({ enabled: true, onExitRequest: vi.fn() }));
  const press = (key: string, code = `Digit${key}`) =>
    fireEvent.keyDown(window, { key, code });
  const at = () => [state().currentContestantId, state().gamePhase];

  // Contestant intro; the intro that was left is still shown on return.
  press('2');
  expect(at()).toEqual([2, 'contestant_intro']);
  press('1');
  expect(at()).toEqual([1, 'contestant_intro']);
  press('1');
  expect(at()).toEqual([1, 'contestant_intro']);
  // Media before the question.
  press('Enter', 'Enter');
  expect(at()).toEqual([1, 'before_media']);
  press('2');
  expect(at()).toEqual([2, 'contestant_intro']);
  press('Enter', 'Enter');
  // Shift, or a numpad without Num Lock, still selects a contestant.
  press('!', 'Digit1');
  expect(at()).toEqual([1, 'before_media']);
  press('Enter', 'Enter');
  expect(at()).toEqual([1, 'playing']);
  press('ArrowDown', 'Numpad2');
  expect(at()).toEqual([2, 'playing']);
  press('1');
  // The answer screen, with media still waiting after it.
  act(() => state().submitAnswer(true, 10));
  press('2');
  expect(at()).toEqual([2, 'playing']);
  press('1');
  // The answered question is not asked again.
  expect(at()).toEqual([1, 'playing']);
  expect(selectCurrentQuestion(state())?.id).toBe(2);
  expect(state().scoresByContestant.get(1)).toBe(10);
  press('9');
  expect(state().currentContestantId).toBe(1);
});
it('shows the last after-media before saving and closing the game, including on timeout', async () => {
  const save = vi.fn().mockResolvedValue({ id: 1 });
  Object.assign(window, { api: { result: { saveGameResult: save } } });
  const q = start();
  useLiveStore.setState({
    contestants: state().contestants.slice(0, 1),
    questionsByContestant: new Map([[1, [q]]]),
  });
  state().continuePresentation();
  state().continuePresentation();
  state().submitAnswer(false, 0, true);
  state().nextQuestion();
  expect(state().gamePhase).toBe('after_media');
  expect(save).not.toHaveBeenCalled();
  state().continuePresentation();
  expect(state().gamePhase).toBe('finished');
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
});
it('video completion and media errors wait for Enter; dialogs pause video', async () => {
  Object.assign(window, {
    api: { file: { getMediaUrl: vi.fn().mockResolvedValue('test.mp4') } },
  });
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, 'pause')
    .mockImplementation(() => {});
  start();
  state().continuePresentation();
  const view = render(<InterludeMediaScreen path="media/before.mp4" enabled />);
  const video = await screen.findByLabelText('סרטון בין שאלות');
  await waitFor(() => expect(play).toHaveBeenCalled());
  fireEvent.ended(video);
  expect(state().gamePhase).toBe('before_media');
  view.rerender(
    <InterludeMediaScreen path="media/before.mp4" enabled={false} />,
  );
  expect(pause).toHaveBeenCalled();
  const playCount = play.mock.calls.length;
  view.rerender(<InterludeMediaScreen path="media/before.mp4" enabled />);
  await waitFor(() => expect(play).toHaveBeenCalledTimes(playCount + 1));
  fireEvent.error(video);
  expect(screen.getByRole('alert').textContent).toBe('לא ניתן להציג את המדיה.');
  expect(state().gamePhase).toBe('before_media');
});
it('offers a manual play control if the browser blocks automatic video playback', async () => {
  Object.assign(window, {
    api: { file: { getMediaUrl: vi.fn().mockResolvedValue('test.mp4') } },
  });
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockRejectedValueOnce(new Error('Autoplay blocked'))
    .mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  render(<InterludeMediaScreen path="media/before.mp4" enabled />);
  const button = await screen.findByRole('button', { name: 'הפעלת הסרטון' });
  fireEvent.click(button);
  await waitFor(() => expect(play).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'הפעלת הסרטון' })).toBeNull(),
  );
});
it('uses neutral copy for wrong answers and timeouts, and only the brand and thanks at the end', () => {
  const q = question('open_answer');
  const view = render(<WrongAnswerScreen question={q} />);
  expect(screen.getByRole('heading', { name: 'התשובה היא' })).toBeTruthy();
  view.rerender(<WrongAnswerScreen question={q} wasTimeout />);
  expect(screen.getByRole('heading', { name: 'התשובה היא' })).toBeTruthy();
  view.rerender(
    <ClosingScreen isSavingResults={false} enabled onReturnHome={vi.fn()} />,
  );
  expect(screen.getByAltText('המומחה')).toBeTruthy();
  expect(screen.getByText('תודה על ההשתתפות!')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(view.container.textContent).not.toMatch(/נקודות|מנצח|דירוג/);
});
it('association always shows only the correct answers: all wrong, partial and all correct', () => {
  const q = question('association_hints');
  q.answers = [
    {
      id: 1,
      question_id: q.id,
      answer_text: 'אחת',
      is_correct: true,
      display_order: 1,
      image_path: null,
    },
    {
      id: 2,
      question_id: q.id,
      answer_text: 'שתיים',
      is_correct: true,
      display_order: 2,
      image_path: null,
    },
    {
      id: 3,
      question_id: q.id,
      answer_text: 'לא נכון',
      is_correct: false,
      display_order: 3,
      image_path: null,
    },
  ];
  const expectOnlyCorrectAnswers = () => {
    expect(
      [
        ...document.querySelectorAll(
          '.live-feedback__answer-reveal .live-feedback__answer-option',
        ),
      ].map((element) => element.textContent),
    ).toEqual(['אחת', 'שתיים']);
    expect(screen.queryByText('לא נכון')).toBeNull();
  };
  const view = render(<WrongAnswerScreen question={q} />);
  expectOnlyCorrectAnswers();
  view.unmount();
  const partial = render(
    <CorrectAnswerScreen question={q} pointsAwarded={6} isPartial />,
  );
  expect(screen.getByRole('heading', { name: 'התשובה היא' })).toBeTruthy();
  expect(screen.getByLabelText('קיבלתם 6 נקודות')).toBeTruthy();
  expectOnlyCorrectAnswers();
  partial.unmount();
  render(<CorrectAnswerScreen question={q} pointsAwarded={12} />);
  expect(screen.getByRole('heading', { name: 'תשובה נכונה!' })).toBeTruthy();
  expectOnlyCorrectAnswers();
});
it('a partially correct multiple-choice answer still lists only the correct answers', () => {
  const q = question('multiple_choice');
  q.answers.forEach((answer, index) => {
    answer.is_correct = index < 2;
  });
  render(<CorrectAnswerScreen question={q} pointsAwarded={5} isPartial />);
  expect(screen.getByLabelText('התשובה המלאה').children).toHaveLength(2);
});
it('returns home with Enter on the closing screen only after results are saved', () => {
  const onReturnHome = vi.fn();
  const view = render(
    <ClosingScreen isSavingResults enabled onReturnHome={onReturnHome} />,
  );
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(onReturnHome).not.toHaveBeenCalled();
  view.rerender(
    <ClosingScreen
      isSavingResults={false}
      enabled={false}
      onReturnHome={onReturnHome}
    />,
  );
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(onReturnHome).not.toHaveBeenCalled();
  view.rerender(
    <ClosingScreen
      isSavingResults={false}
      enabled
      onReturnHome={onReturnHome}
    />,
  );
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(onReturnHome).toHaveBeenCalledOnce();
});
it('type 6 never charges for hints stored by older versions and keeps partial credit', () => {
  const q = question('association_hints');
  q.points = 100;
  q.initial_hint_count = 1;
  q.hints = [99, 17, 200].map((points_penalty, index) => ({
    id: index + 1,
    question_id: q.id,
    hint_type: 'text',
    hint_text: `רמז ${index}`,
    hint_order: index + 1,
    points_penalty,
  }));
  seed([q]);
  expect(state().revealNextHint()).toBe(100);
  state().toggleSelectedAnswer(q.answers[0].id);
  state().submitSelectedAnswer();
  expect(state().lastAnswerResult).toMatchObject({
    pointsAwarded: 50,
    isPartial: true,
  });
});
it('F3 after going back inside the return round does not queue a duplicate visit', () => {
  start(false);
  state().continuePresentation();
  state().nextQuestion(); // skip 1 -> 2
  state().nextQuestion(); // skip 2 -> return visit of 1
  state().nextQuestion(); // skip 1 again -> return visit of 2
  expect(state().returnQueueByContestant.get(1)).toEqual([1, 2, 1]);
  state().previousQuestion(); // back to the earlier return visit of 1
  expect(selectCurrentQuestion(state())?.id).toBe(1);
  state().nextQuestion(); // 1 is already pending ahead; do not add it again
  expect(state().returnQueueByContestant.get(1)).toEqual([1, 2, 1]);
  expect(selectCurrentQuestion(state())?.id).toBe(2);
  state().submitAnswer(true, 10);
  state().nextQuestion();
  expect(selectCurrentQuestion(state())?.id).toBe(1);
  state().submitAnswer(true, 10);
  state().nextQuestion();
  expect(selectCurrentQuestion(state())).toBeNull();
  expect(state().scoresByContestant.get(1)).toBe(20);
});
it('offers independent visual-only uploads for before and after, and removal', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const pick = vi.fn().mockResolvedValue('media/interlude.mp4');
  const before = vi.fn();
  const after = vi.fn();
  Object.assign(window, {
    api: {
      file: {
        selectAndSaveMedia: pick,
        getMediaUrl: vi.fn().mockResolvedValue('test.mp4'),
      },
    },
  });
  const view = render(
    <QuestionInterludesFields
      before={null}
      after={null}
      onBeforeChange={before}
      onAfterChange={after}
      onError={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText(/מדיה לפני ואחרי השאלה/));
  fireEvent.click(
    screen.getAllByRole('button', { name: 'בחירת מדיה מהמחשב' })[0],
  );
  await waitFor(() =>
    expect(before).toHaveBeenCalledWith('media/interlude.mp4'),
  );
  expect(pick).toHaveBeenCalledWith('question-interludes', true);
  expect(after).not.toHaveBeenCalled();
  view.rerender(
    <QuestionInterludesFields
      before="media/interlude.mp4"
      after={null}
      onBeforeChange={before}
      onAfterChange={after}
      onError={vi.fn()}
    />,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'הסרת מדיה' }));
  expect(before).toHaveBeenLastCalledWith(null);
});
it.each(['per_question', 'per_contestant'] as const)(
  'plays the complete upgraded %s sequence through the real live screen',
  async (timingMode) => {
    vi.useFakeTimers();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const save = vi.fn().mockResolvedValue({ id: 1 });
    const q = {
      ...question('open_answer'),
      time_limit: timingMode === 'per_question' ? 10 : null,
      before_media_path: 'media/before.png',
      after_media_path: 'media/after.mp4',
    };
    const q2 = { ...question('open_answer', 2), contestant_id: 2 };
    Object.assign(window, {
      api: {
        quiz: {
          getById: vi.fn().mockResolvedValue({
            id: 1,
            name: 'חידון',
            timing_mode: timingMode,
          }),
        },
        contestant: {
          getByQuizId: vi.fn().mockResolvedValue(
            [1, 2].map((id) => ({
              id,
              quiz_id: 1,
              name: `מתמודד ${id}`,
              display_order: id,
              total_time_limit: timingMode === 'per_contestant' ? 30 : null,
            })),
          ),
        },
        question: { getByQuizId: vi.fn().mockResolvedValue([q, q2]) },
        file: { getMediaUrl: vi.fn().mockImplementation(async (p) => p) },
        result: { saveGameResult: save },
      },
    });
    render(
      <MemoryRouter
        initialEntries={['/quiz/1/live']}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/quiz/:id/live" element={<LiveGame />} />
        </Routes>
      </MemoryRouter>,
    );
    await act(async () => {
      vi.advanceTimersByTime(0);
    });
    const press = (key: string) =>
      fireEvent.keyDown(window, { key, code: key });
    press('Enter');
    press('Enter');
    expect(screen.getByText('מתמודד מספר 1')).toBeTruthy();
    await act(async () => {
      vi.advanceTimersByTime(12000);
    });
    press('Enter');
    await act(async () => {
      vi.advanceTimersByTime(12000);
    });
    expect(screen.getByLabelText('מדיה בין שאלות')).toBeTruthy();
    expect(playQuestionLoopSound).not.toHaveBeenCalled();
    press('Enter');
    expect(playQuestionLoopSound).toHaveBeenLastCalledWith('countdown');
    expect(screen.getByRole('timer').getAttribute('aria-label')).toContain(
      timingMode === 'per_question' ? '10' : '30',
    );
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    press('F2');
    expect(screen.getByRole('heading', { name: 'התשובה היא' })).toBeTruthy();
    expect(stopQuestionLoopSound).toHaveBeenCalled();
    press('Enter');
    await act(async () => {});
    const media = screen.getByLabelText('סרטון בין שאלות');
    fireEvent.ended(media);
    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(state().gamePhase).toBe('after_media');
    press('Enter'); // contestant 1 completion
    press('Enter'); // contestant 2 welcome
    expect(screen.getByText('מתמודד מספר 2')).toBeTruthy();
    press('Enter');
    press('F1');
    press('Enter');
    await act(async () => {});
    expect(screen.getByText('תודה על ההשתתפות!')).toBeTruthy();
    expect(save).toHaveBeenCalledOnce();
    expect(
      save.mock.calls[0][0].contestantResults.map(
        (r: { totalScore: number }) => r.totalScore,
      ),
    ).toEqual([0, 10]);
  },
);
