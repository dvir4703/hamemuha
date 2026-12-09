import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { createQuiz, duplicateQuiz } from '../electron/database/dal/quizzes';
import {
  createContestant,
  duplicateContestant,
} from '../electron/database/dal/contestants';
import {
  createQuestion,
  updateQuestion,
  duplicateQuestion,
  getQuestionsByQuizId,
} from '../electron/database/dal/questions';
import type { QuestionMutationInput } from '../src/types';

// Exercise production DAL SQL against SQLite without Electron's native ABI.
const database = vi.hoisted(() => ({ current: null as DatabaseSync | null }));
vi.mock('../electron/database/connection', () => ({
  getDatabase: () => ({
    prepare: (sql: string) => database.current!.prepare(sql),
    transaction: (run: () => unknown) => () => {
      database.current!.exec('BEGIN');
      try {
        const result = run();
        database.current!.exec('COMMIT');
        return result;
      } catch (error) {
        database.current!.exec('ROLLBACK');
        throw error;
      }
    },
  }),
}));
afterEach(() => database.current?.close());
const migration = (name: string) =>
  readFileSync(`electron/database/migrations/${name}.sql`, 'utf8');
it('migrates existing questions and persists both slots through edits and all three copy paths', () => {
  const db = (database.current = new DatabaseSync(':memory:'));
  for (const name of [
    '001_initial',
    '002_prerevealed_positions',
    '003_timing_modes',
    '004_multiple_options_oral_hints',
    '005_five_second_timing',
    '006_initial_hints',
  ])
    db.exec(migration(name));
  db.exec(
    "INSERT INTO quizzes (name) VALUES ('ישן'); INSERT INTO contestants (quiz_id,name,display_order) VALUES (1,'ישן',1); INSERT INTO questions (quiz_id,contestant_id,question_type,question_text,points,display_order) VALUES (1,1,'open_answer','שאלה קיימת',10,1);",
  );
  db.exec(migration('007_question_interludes'));
  expect(
    db
      .prepare(
        'SELECT before_media_path,after_media_path FROM questions WHERE id=1',
      )
      .get(),
  ).toMatchObject({ before_media_path: null, after_media_path: null });
  db.exec('PRAGMA foreign_keys=ON');
  const quiz = createQuiz({ name: 'חדש', timingMode: 'per_question' });
  const contestant = createContestant({
    quizId: quiz.id,
    name: 'מתמודד',
    displayOrder: 1,
  });
  const input: QuestionMutationInput = {
    quizId: quiz.id,
    contestantId: contestant.id,
    questionType: 'association_hints',
    questionText: 'שיוך',
    points: 100,
    timeLimit: 30,
    shuffleAnswers: false,
    initialHintCount: 1,
    beforeMediaPath: 'media/before.png',
    afterMediaPath: 'media/after.mp4',
    answers: [
      { answerText: 'א', isCorrect: true, displayOrder: 1 },
      { answerText: 'ב', isCorrect: false, displayOrder: 2 },
    ],
    hints: [
      { hintType: 'text', hintText: 'גלוי', hintOrder: 1, pointsPenalty: 99 },
      { hintType: 'text', hintText: 'נוסף', hintOrder: 2, pointsPenalty: 17 },
    ],
  };
  const q = createQuestion(input);
  const expected = {
    before_media_path: input.beforeMediaPath,
    after_media_path: input.afterMediaPath,
  };
  expect(q).toMatchObject(expected);
  expect(
    updateQuestion(q.id, {
      ...input,
      questionText: 'מעודכן',
      beforeMediaPath: undefined,
      afterMediaPath: undefined,
    }),
  ).toMatchObject(expected);
  expect(duplicateQuestion(q.id)).toMatchObject(expected);
  const contestantCopy = duplicateContestant(contestant.id);
  for (const copied of getQuestionsByQuizId(quiz.id).filter(
    (item) => item.contestant_id === contestantCopy.id,
  ))
    expect(copied).toMatchObject(expected);
  db.prepare('UPDATE quizzes SET logo_path = ? WHERE id = ?').run(
    'media/brand-logo.png',
    quiz.id,
  );
  const quizCopy = duplicateQuiz(quiz.id);
  expect(quizCopy.logo_path).toBe('media/brand-logo.png');
  const copies = getQuestionsByQuizId(quizCopy.id);
  expect(copies).toHaveLength(4);
  for (const copied of copies) {
    expect(copied).toMatchObject(expected);
    expect(copied.hints.map((h) => h.points_penalty)).toEqual([99, 17]);
  }
  const timed = createQuiz({ name: 'יעד', timingMode: 'per_contestant' });
  const target = createContestant({
    quizId: timed.id,
    name: 'יעד',
    displayOrder: 1,
    totalTimeLimit: 60,
  });
  expect(duplicateQuestion(q.id, target.id)).toMatchObject({
    ...expected,
    time_limit: null,
  });
  expect(
    updateQuestion(q.id, {
      ...input,
      beforeMediaPath: null,
      afterMediaPath: null,
    }),
  ).toMatchObject({ before_media_path: null, after_media_path: null });
  expect(() =>
    createQuestion({ ...input, beforeMediaPath: 'media/audio.mp3' }),
  ).toThrow();
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
});
