import { expect, it, vi } from 'vitest';

const howlInstances = vi.hoisted(
  () =>
    [] as Array<{
      play: (spriteOrId: string | number) => number;
      pause: (id?: number) => void;
    }>,
);

vi.mock('howler', () => ({
  Howler: { autoSuspend: true },
  Howl: class {
    play = vi.fn((spriteOrId: string | number) =>
      typeof spriteOrId === 'number' ? spriteOrId : 7,
    );
    pause = vi.fn((_id?: number) => undefined);
    stop = vi.fn();
    constructor() {
      howlInstances.push(this);
    }
  },
}));

it('keeps the question loop paused if it restarts during media playback', async () => {
  const sounds = await vi.importActual<
    typeof import('../src/utils/liveSounds')
  >('../src/utils/liveSounds');
  const background = howlInstances[1];
  sounds.stopQuestionLoopSound();
  sounds.playQuestionLoopSound('background');
  sounds.pauseQuestionLoopSoundForMedia();
  expect(background.pause).toHaveBeenCalledWith(7);

  sounds.playQuestionLoopSound('background');
  expect(background.pause).toHaveBeenCalledTimes(2);
  sounds.resumeQuestionLoopSoundAfterMedia();
  expect(background.play).toHaveBeenLastCalledWith(7);

  sounds.stopQuestionLoopSound();
  const calls = vi.mocked(background.play).mock.calls.length;
  sounds.resumeQuestionLoopSoundAfterMedia();
  expect(background.play).toHaveBeenCalledTimes(calls);
});

it('keeps the audio context awake so a question loop never starts silent', async () => {
  await vi.importActual('../src/utils/liveSounds');
  const { Howler } = await import('howler');
  expect(Howler.autoSuspend).toBe(false);
});
