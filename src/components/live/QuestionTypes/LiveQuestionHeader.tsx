import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

import { useMediaUrl } from '../../../hooks/useMediaUrl';
import { usePauseMediaWithGame } from '../../../hooks/usePauseMediaWithGame';
import { getQuestionMediaType } from '../../../utils/media';
import { hasHebrewMarks } from '../../../utils/hebrewText';
import {
  pauseQuestionLoopSoundForMedia,
  resumeQuestionLoopSoundAfterMedia,
} from '../../../utils/liveSounds';
import { LiveAudioPlayer } from './LiveAudioPlayer';

/** From this length a question is a paragraph rather than a headline. */
const LONG_TITLE_LENGTH = 90;

interface LiveQuestionHeaderProps {
  headingId: string;
  imagePath: string | null;
  title: string;
  variant?: 'default' | 'cinematic';
  mediaPaused?: boolean;
}

export function LiveQuestionHeader({
  headingId,
  imagePath,
  title,
  variant = 'default',
  mediaPaused = false,
}: LiveQuestionHeaderProps) {
  const mediaUrl = useMediaUrl(imagePath);
  const mediaType = getQuestionMediaType(imagePath);
  const videoRef = useRef<HTMLVideoElement>(null);
  usePauseMediaWithGame(videoRef, mediaUrl, mediaPaused);

  useEffect(() => {
    if (mediaType === 'video' || mediaType === 'audio') {
      return resumeQuestionLoopSoundAfterMedia;
    }
  }, [imagePath, mediaType]);

  return (
    <motion.header
      initial={false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.44, ease: [0.22, 0.82, 0.24, 1] }}
      className={`live-question-header live-question-header--${variant}`}
      data-has-image={Boolean(mediaUrl)}
    >
      {mediaUrl && mediaType ? (
        <motion.figure
          initial={false}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{
            delay: 0.08,
            duration: 0.46,
            ease: [0.22, 0.82, 0.24, 1],
          }}
          className="live-question__media"
          data-media-type={mediaType}
        >
          {mediaType === 'image' ? <img src={mediaUrl} alt="" /> : null}
          {mediaType === 'video' ? (
            <video
              ref={videoRef}
              src={mediaUrl}
              controls
              autoPlay
              playsInline
              preload="auto"
              onPlay={pauseQuestionLoopSoundForMedia}
              onPause={resumeQuestionLoopSoundAfterMedia}
              onEnded={resumeQuestionLoopSoundAfterMedia}
              onError={resumeQuestionLoopSoundAfterMedia}
              aria-label="וידאו מצורף לשאלה"
            />
          ) : null}
          {mediaType === 'audio' ? (
            <LiveAudioPlayer
              key={mediaUrl}
              src={mediaUrl}
              gamePaused={mediaPaused}
            />
          ) : null}
        </motion.figure>
      ) : null}

      <div className="live-question-header__copy">
        <motion.h3
          id={headingId}
          initial={false}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{
            delay: 0.13,
            duration: 0.45,
            ease: [0.22, 0.82, 0.24, 1],
          }}
          className="live-question__title"
          data-niqqud={hasHebrewMarks(title)}
          data-long={title.length > LONG_TITLE_LENGTH}
        >
          {title}
        </motion.h3>
      </div>
    </motion.header>
  );
}
