import { useEffect, useRef, useState } from 'react';
import { getQuestionMediaType } from '../../utils/media';

export function InterludeMediaScreen({
  path,
  enabled,
}: {
  path: string;
  enabled: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [needsPlay, setNeedsPlay] = useState(false);
  const type = getQuestionMediaType(path);
  useEffect(() => {
    let active = true;
    window.api.file
      .getMediaUrl(path)
      .then((value) => {
        if (active) setUrl(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [path]);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (enabled && !element.ended) {
      void element.play().catch(() => setNeedsPlay(true));
    } else element.pause();
    return () => element.pause();
  }, [enabled, url]);
  return (
    <main className="live-interlude" aria-label="מדיה בין שאלות">
      {error ? (
        <p role="alert">לא ניתן להציג את המדיה.</p>
      ) : !url ? (
        <p role="status">טוענים מדיה…</p>
      ) : (
        <div className="live-interlude__frame">
          {type === 'video' ? (
            <video
              ref={video}
              src={url}
              playsInline
              preload="auto"
              onError={() => setError(true)}
              aria-label="סרטון בין שאלות"
            />
          ) : (
            <img
              src={url}
              alt="תמונה בין שאלות"
              onError={() => setError(true)}
            />
          )}
        </div>
      )}
      {needsPlay && !error ? (
        <button
          type="button"
          disabled={!enabled}
          className="live-interlude__play"
          onClick={() => {
            void video.current
              ?.play()
              .then(() => setNeedsPlay(false))
              .catch(() => setError(true));
          }}
        >
          הפעלת הסרטון
        </button>
      ) : null}
    </main>
  );
}
