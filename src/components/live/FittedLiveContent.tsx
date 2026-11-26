import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Keep long sentence boards and their feedback inside the audience stage. */
export function FittedLiveContent({
  fit,
  children,
}: {
  fit: boolean;
  children: ReactNode;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const content = contentRef.current;
    if (!fit || !frame || !content) return;
    const resize = () => {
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
  }, [fit]);

  if (!fit) return children;
  return (
    <div ref={frameRef} className="live-fitted-content">
      <div ref={contentRef} className="live-fitted-content__inner">
        {children}
      </div>
    </div>
  );
}
