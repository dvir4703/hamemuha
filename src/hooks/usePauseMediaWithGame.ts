import { useEffect, useRef, type RefObject } from 'react';

import {
  pauseQuestionLoopSoundForMedia,
  resumeQuestionLoopSoundAfterMedia,
} from '../utils/liveSounds';

/** Holds the question's audio or video while the game is paused or a dialog is
    open, and continues it afterwards only if it was playing before. */
export function usePauseMediaWithGame(
  mediaRef: RefObject<HTMLMediaElement | null>,
  src: string | null,
  paused: boolean,
): void {
  const resumeRef = useRef(false);

  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;
    if (paused) {
      // A clip that has not begun yet is still waiting for its autoplay.
      resumeRef.current = !media.paused || media.played.length === 0;
      media.pause();
      return;
    }
    if (!resumeRef.current) return;
    resumeRef.current = false;
    // Hold the music first, so it is not heard for a moment before the clip.
    pauseQuestionLoopSoundForMedia();
    void media.play().catch(resumeQuestionLoopSoundAfterMedia);
  }, [mediaRef, paused, src]);
}
