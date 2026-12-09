import { useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import companyLogo from '../../assets/images/company-logo.png';

export function ClosingScreen({
  isSavingResults,
  enabled,
  onReturnHome,
}: {
  isSavingResults: boolean;
  enabled: boolean;
  onReturnHome: () => void;
}) {
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (isSavingResults || !enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.repeat) return;
      event.preventDefault();
      onReturnHome();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, isSavingResults, onReturnHome]);
  return (
    <main className="live-opening live-presentation" aria-label="סיום החידון">
      <div className="live-opening__atmosphere" aria-hidden="true" />
      <div className="live-presentation__center">
        <motion.img
          className="live-presentation__logo"
          src={companyLogo}
          alt="המומחה"
          initial={reducedMotion ? false : { opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        />
        <motion.h1
          className="live-presentation__title"
          initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.65, delay: 0.2 }}
        >
          תודה על ההשתתפות!
        </motion.h1>
      </div>
    </main>
  );
}
