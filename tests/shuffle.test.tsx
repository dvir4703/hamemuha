// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../src/utils/liveSounds', () => ({
  playHintSound: vi.fn(),
  pauseQuestionLoopSoundForMedia: vi.fn(),
  resumeQuestionLoopSoundAfterMedia: vi.fn(),
}));

import { WrongAnswerScreen } from '../src/components/live/AnswerFeedback/WrongAnswerScreen';
import { LiveQuestionRenderer } from '../src/components/live/LiveQuestionRenderer';
import { useLiveStore } from '../src/store/liveStore';
import { question, seed } from './fixtures';

afterEach(cleanup);

it('shuffles the live answers and keeps their order on the answer screen', () => {
  const q = { ...question('multiple_choice', 1), shuffle_answers: true };
  seed([q]);
  const orders = new Set<string>();
  for (let showing = 1; showing <= 8; showing += 1) {
    useLiveStore.setState({ questionEntrySequence: showing });
    const live = render(
      <LiveQuestionRenderer
        question={q}
        revealedHints={0}
        timeoutExpired={false}
      />,
    );
    const texts = (root: HTMLElement, selector: string) =>
      [...root.querySelectorAll(selector)].map((node) => node.textContent);
    const shown = texts(live.container, '.live-answer-tile__text');
    expect(texts(live.container, '.live-answer-tile__badge')).toEqual([
      ...'אבגדהו',
    ]);
    live.unmount();
    const feedback = render(<WrongAnswerScreen question={q} />);
    expect(
      texts(
        feedback.container,
        '.live-feedback__answer-option span:first-child',
      ),
    ).toEqual(shown);
    feedback.unmount();
    orders.add(shown.join());
  }
  expect(orders.size).toBeGreaterThan(4);
});
