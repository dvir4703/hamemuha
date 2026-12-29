import { useLayoutEffect, useRef, type ReactNode } from 'react';

const SCALE_STEP = 0.05;
const MIN_TITLE_SCALE = 0.5;
const MIN_TEXT_SCALE = 0.6;

/**
 * Keep every question and its feedback inside the audience stage.
 *
 * Text is made smaller first, so it re-wraps across the full width and stays as
 * large as possible: a long question shrinks its own title before anything
 * else, and revealed association answers first take the room of the decoration
 * around them. Only what still does not fit is scaled down as a whole.
 */
export function FittedLiveContent({ children }: { children: ReactNode }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const content = contentRef.current;
    if (!frame || !content) return;
    const setScale = (name: string, value: number) =>
      content.style.setProperty(name, String(Math.round(value * 100) / 100));
    // Smaller text only wins height; excess width is left to the final scale.
    const fits = () => content.offsetHeight <= frame.clientHeight;
    const shrinkUntilItFits = (name: string, minimum: number) => {
      for (let scale = 1; !fits() && scale > minimum;) {
        scale = Math.max(minimum, scale - SCALE_STEP);
        setScale(name, scale);
      }
    };
    const resize = () => {
      setScale('--live-title-scale', 1);
      setScale('--live-text-scale', 1);
      delete content.dataset.compact;
      if (
        !fits() &&
        content.querySelector(
          '.live-feedback__answer-options[data-correct-only="true"]',
        )
      )
        content.dataset.compact = 'true';
      if (content.querySelector('.live-question__title[data-long="true"]'))
        shrinkUntilItFits('--live-title-scale', MIN_TITLE_SCALE);
      shrinkUntilItFits('--live-text-scale', MIN_TEXT_SCALE);
      const scale = Math.min(
        1,
        frame.clientHeight / Math.max(1, content.offsetHeight),
        frame.clientWidth / Math.max(1, content.scrollWidth),
      );
      content.style.setProperty('--content-scale', String(scale));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    observer.observe(content);
    resize();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={frameRef} className="live-fitted-content">
      <div ref={contentRef} className="live-fitted-content__inner">
        {children}
      </div>
    </div>
  );
}
