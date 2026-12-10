import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom has no layout observer; real resize/fit behavior is covered in Electron.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});

Object.defineProperty(window, 'matchMedia', {
  value: vi.fn(() => ({
    matches: true,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
});
vi.mock('../src/utils/liveSounds', () => ({
  playHintSound: vi.fn(),
  playQuestionLoopSound: vi.fn(),
  stopQuestionLoopSound: vi.fn(),
  pauseQuestionLoopSoundForMedia: vi.fn(),
  resumeQuestionLoopSoundAfterMedia: vi.fn(),
}));
vi.mock('canvas-confetti', () => ({ default: { create: () => vi.fn() } }));
vi.mock('howler', () => ({
  Howler: { autoSuspend: true },
  Howl: class {
    play = vi.fn();
    stop = vi.fn();
    unload = vi.fn();
  },
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});
