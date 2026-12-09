import { motion, useReducedMotion } from 'framer-motion';
import companyLogo from '../../assets/images/company-logo.png';

export function ContestantIntroScreen({ number }: { number: number }) {
  const reducedMotion = useReducedMotion();
  return (
    <main className="live-opening live-presentation" aria-label="פתיחת מתמודד">
      <div className="live-opening__atmosphere" aria-hidden="true" />
      <div className="live-presentation__center">
        <motion.img
          className="live-presentation__logo"
          src={companyLogo}
          alt="המומחה"
          initial={reducedMotion ? false : { opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
        />
        <motion.h1
          className="live-presentation__title"
          initial={reducedMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
        >
          מתמודד מספר {number}
        </motion.h1>
      </div>
    </main>
  );
}
