import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

import { LiveQuestionHeader } from '../src/components/live/QuestionTypes/LiveQuestionHeader';
import { TimeLimitStepper } from '../src/components/quiz/TimeLimitStepper';
import QuestionForm from '../src/pages/QuizEditor/QuestionForm';
import QuizEditor from '../src/pages/QuizEditor/QuizEditor';
import type { Contestant, Quiz, QuestionSummary } from '../src/types';
import {
  pauseQuestionLoopSoundForMedia,
  resumeQuestionLoopSoundAfterMedia,
} from '../src/utils/liveSounds';
import { hasHebrewMarks } from '../src/utils/hebrewText';
import { isValidTimeLimit } from '../src/utils/timeLimit';
import { question } from './fixtures';

afterEach(() => vi.unstubAllGlobals());

it('returns to the contestant whose question was saved', async () => {
  const quiz: Quiz = {
    id: 1,
    name: 'חידון',
    timing_mode: 'per_question',
    logo_path: null,
    created_at: '',
    updated_at: '',
  };
  const contestants: Contestant[] = [
    {
      id: 1,
      quiz_id: 1,
      name: 'ראשון',
      display_order: 1,
      total_time_limit: null,
    },
    {
      id: 2,
      quiz_id: 1,
      name: 'שני',
      display_order: 2,
      total_time_limit: null,
    },
  ];
  const savedQuestion = {
    ...question('open_answer', 5),
    contestant_id: 2,
    time_limit: 25,
  };
  const update = vi.fn().mockResolvedValue(savedQuestion);
  vi.stubGlobal('api', {
    quiz: { getById: vi.fn().mockResolvedValue(quiz) },
    contestant: { getByQuizId: vi.fn().mockResolvedValue(contestants) },
    question: {
      getById: vi.fn().mockResolvedValue(savedQuestion),
      getByQuizId: vi.fn().mockResolvedValue([
        {
          ...savedQuestion,
          contestant_name: 'שני',
          answerCount: 0,
          hintCount: 0,
        },
      ] satisfies QuestionSummary[]),
      update,
    },
  });

  render(
    <MemoryRouter initialEntries={['/quizzes/1/questions/5/edit']}>
      <Routes>
        <Route
          path="/quizzes/:quizId/questions/:questionId/edit"
          element={<QuestionForm />}
        />
        <Route path="/quizzes/:quizId/edit" element={<QuizEditor />} />
      </Routes>
    </MemoryRouter>,
  );

  await screen.findByRole('button', { name: 'שמירת שאלה' });
  expect(screen.getByRole('status').textContent).toContain('25');
  fireEvent.click(screen.getByRole('button', { name: 'שמירת שאלה' }));
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        contestantId: 2,
        timeLimit: 25,
      }),
    ),
  );
  expect(await screen.findByText('השאלות של שני')).toBeTruthy();
});

it.each([
  ['video', 'clip.mp4'],
  ['audio', 'clip.mp3'],
] as const)(
  'pauses and resumes question sound with %s playback',
  async (tag, path) => {
    vi.stubGlobal('api', {
      file: { getMediaUrl: vi.fn().mockResolvedValue('file:///clip') },
    });
    const view = render(
      <LiveQuestionHeader headingId="heading" imagePath={path} title="שאלה" />,
    );
    await waitFor(() => expect(view.container.querySelector(tag)).toBeTruthy());
    const media = view.container.querySelector(tag)!;
    expect((media as HTMLMediaElement).autoplay).toBe(true);
    fireEvent.play(media);
    expect(pauseQuestionLoopSoundForMedia).toHaveBeenCalledTimes(1);
    fireEvent.pause(media);
    expect(resumeQuestionLoopSoundAfterMedia).toHaveBeenCalledTimes(1);
    fireEvent.play(media);
    fireEvent.ended(media);
    expect(resumeQuestionLoopSoundAfterMedia).toHaveBeenCalledTimes(2);
  },
);

it('marks only Hebrew text with niqqud for readable typography', () => {
  const view = render(
    <LiveQuestionHeader
      headingId="heading"
      imagePath={null}
      title="בְּרֵאשִׁית"
    />,
  );
  expect(screen.getByRole('heading').getAttribute('data-niqqud')).toBe('true');
  view.rerender(
    <LiveQuestionHeader headingId="heading" imagePath={null} title="בראשית" />,
  );
  expect(screen.getByRole('heading').getAttribute('data-niqqud')).toBe('false');
  expect(hasHebrewMarks('שָׁלוֹם')).toBe(true);
  expect(hasHebrewMarks('שלום')).toBe(false);
});

it('allows a per-question time below thirty seconds', () => {
  const onChange = vi.fn();
  render(<TimeLimitStepper value={30} onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'הפחתת 5 שניות' }));
  expect(onChange).toHaveBeenCalledWith(25);
  expect(isValidTimeLimit(25)).toBe(true);
  expect(isValidTimeLimit(5)).toBe(true);
});
