import { useRef, useState, type PointerEvent } from 'react';
import { Pause, Play } from 'lucide-react';

import { usePauseMediaWithGame } from '../../../hooks/usePauseMediaWithGame';
import {
  pauseQuestionLoopSoundForMedia,
  resumeQuestionLoopSoundAfterMedia,
} from '../../../utils/liveSounds';

function formatTime(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** The question's audio clip: starts by itself, with a play/pause button,
    a seekable progress bar and the elapsed time. */
export function LiveAudioPlayer({
  src,
  gamePaused,
}: {
  src: string;
  gamePaused: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  usePauseMediaWithGame(audioRef, src, gamePaused);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const stopped = () => {
    setIsPlaying(false);
    resumeQuestionLoopSoundAfterMedia();
  };
  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => undefined);
    else audio.pause();
  };
  const seek = (event: PointerEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - left) / width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  return (
    <div
      className="live-audio"
      role="group"
      aria-label="אודיו מצורף לשאלה"
      dir="ltr"
    >
      <audio
        ref={audioRef}
        src={src}
        autoPlay
        preload="auto"
        onPlay={() => {
          setIsPlaying(true);
          pauseQuestionLoopSoundForMedia();
        }}
        onPause={stopped}
        onEnded={stopped}
        onError={() => {
          setFailed(true);
          stopped();
        }}
        onTimeUpdate={(event) =>
          setCurrentTime(event.currentTarget.currentTime)
        }
        onDurationChange={(event) => {
          const value = event.currentTarget.duration;
          setDuration(Number.isFinite(value) ? value : 0);
        }}
      />
      {failed ? (
        <p className="live-audio__error" role="alert" dir="rtl">
          לא ניתן להשמיע את האודיו.
        </p>
      ) : (
        <>
          <button
            type="button"
            className="live-audio__toggle"
            onClick={togglePlayback}
            aria-label={isPlaying ? 'עצירת האודיו' : 'הפעלת האודיו'}
          >
            {isPlaying ? (
              <Pause fill="currentColor" strokeWidth={0} aria-hidden="true" />
            ) : (
              <Play fill="currentColor" strokeWidth={0} aria-hidden="true" />
            )}
          </button>
          <div
            className="live-audio__track"
            role="progressbar"
            aria-label="התקדמות האודיו"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            onPointerDown={seek}
          >
            <span style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="live-audio__time">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </>
      )}
    </div>
  );
}
