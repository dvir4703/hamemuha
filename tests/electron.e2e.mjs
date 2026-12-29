import assert from 'node:assert/strict';
import {
  mkdtempSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { _electron, expect } from '@playwright/test';

const temporary = mkdtempSync(join(tmpdir(), 'hamemuha-live-test-'));
const artifactDir = resolve('test-results/live');
mkdirSync(artifactDir, { recursive: true });
const databasePath = join(temporary, 'hamemuha.sqlite3');
const db = new DatabaseSync(databasePath);
db.exec(readFileSync('electron/database/migrations/001_initial.sql', 'utf8'));
db.prepare('INSERT INTO quizzes (id, name) VALUES (1, ?)').run('בדיקת לייב');
db.prepare(
  'INSERT INTO contestants (id, quiz_id, name, display_order) VALUES (1, 1, ?, 1)',
).run('מתמודד בדיקה');
const types = [
  'multiple_choice',
  'true_false',
  'complete_sentence',
  'open_answer',
  'multiple_options',
  'association_hints',
];
for (const [index, type] of types.entries()) {
  const id = index + 1;
  db.prepare(
    'INSERT INTO questions (id, quiz_id, contestant_id, question_type, question_text, correct_answer_text, points, time_limit, display_order) VALUES (?, 1, 1, ?, ?, ?, 10, ?, ?)',
  ).run(
    id,
    type,
    `שאלה ${id} — ${type}`,
    type === 'multiple_options' ? null : 'אב גד',
    type === 'true_false' ? 30 : null,
    id,
  );
  if (![3, 4].includes(id)) {
    const count = id === 2 ? 2 : 6;
    for (let option = 0; option < count; option++) {
      const text =
        id === 2 ? ['נכון', 'לא נכון'][option] : `אפשרות ${option + 1}`;
      db.prepare(
        'INSERT INTO answers (question_id, answer_text, is_correct, display_order) VALUES (?, ?, ?, ?)',
      ).run(
        id,
        text,
        option === 0 || (id !== 2 && option === 1) || (id === 6 && option === 2)
          ? 1
          : 0,
        option + 1,
      );
    }
  }
}
const legacyImageDirectory = join(temporary, 'images', 'question-images');
mkdirSync(legacyImageDirectory, { recursive: true });
copyFileSync(
  resolve('src/assets/images/company-logo.png'),
  join(legacyImageDirectory, 'existing.png'),
);
db.prepare(
  "UPDATE questions SET image_path = 'images/question-images/existing.png' WHERE id IN (1, 6)",
).run();
db.prepare(
  "INSERT INTO hints (question_id, hint_type, hint_text, hint_order, points_penalty) VALUES (3, 'letter_reveal', '1', 1, 2)",
).run();
db.prepare(
  "INSERT INTO hints (question_id, hint_type, hint_text, hint_order, points_penalty) VALUES (6, 'text', 'רמז מדורג ישן', 1, 8)",
).run();
db.close();
const launcher = join(temporary, 'launcher.cjs');
writeFileSync(
  launcher,
  `const electron = require('electron');\nconst mediaSelections = ${JSON.stringify(
    [
      resolve('src/assets/videos/intro.mp4'),
      resolve('src/assets/sounds/timer-countdown.mp3'),
    ],
  )};\nelectron.dialog.showOpenDialog = async (options) => {\n  if (options.title !== 'בחירת מדיה לשאלה') throw new Error('Unexpected file dialog');\n  const filePath = mediaSelections.shift();\n  return filePath ? { canceled: false, filePaths: [filePath] } : { canceled: true, filePaths: [] };\n};\nelectron.app.setPath('userData', ${JSON.stringify(temporary)});\nrequire(${JSON.stringify(resolve('dist-electron/main.js'))});\n`,
);
let app;
const errors = [];
try {
  app = await _electron.launch({
    args: [launcher],
    timeout: 20000,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '' },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  const screenshot = async (name) => {
    await page.waitForTimeout(1200);
    const png = await app.evaluate(async ({ BrowserWindow }) => {
      const image = await BrowserWindow.getAllWindows()[0].capturePage();
      return image.toPNG().toString('base64');
    });
    writeFileSync(join(artifactDir, name), Buffer.from(png, 'base64'));
  };
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForFunction(() => Boolean(window.api));
  await expect(
    page.getByRole('button', { name: 'הפעלת החידון בדיקת לייב' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'הפעלת החידון בדיקת לייב' }).click();
  await page.waitForURL('**#/quiz/1/live');
  await expect(page.locator('.live-opening')).toBeVisible();
  await expect(page.getByRole('img', { name: /החידון והחוויה/ })).toBeVisible();
  await expect(page.getByText('התחל!', { exact: true })).toBeVisible();
  await screenshot('opening-branding.png');
  await page.keyboard.press('Escape');
  await expect(page.getByText('לצאת מהמשחק?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ביטול', exact: true }).click();
  await expect(page.getByText('לצאת מהמשחק?', { exact: true })).toBeHidden();
  await expect(page.locator('.live-opening')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-intro-video__media')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-question__media img')).toBeVisible();
  await page.waitForFunction(
    () => document.querySelector('.live-question__media img')?.naturalWidth > 0,
  );
  await page.evaluate(() => {
    location.hash = '/';
  });
  await page.getByRole('button', { name: 'פתיחת החידון בדיקת לייב' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  await screenshot('quiz-editor-numbers.png');
  console.log(
    'PASS: direct play, card edit navigation, opening copy/logo, Enter intro skip and legacy image media',
  );

  const migrated = await page.evaluate(() => window.api.question.getById(3));
  assert.equal(migrated.prerevealed_positions, '[]');
  assert.equal(
    (await page.evaluate(() => window.api.question.getById(6))).hints.length,
    1,
  );
  const migratedMultipleOptions = await page.evaluate(() =>
    window.api.question.getById(5),
  );
  assert.equal(migratedMultipleOptions.correct_answer_text, 'אפשרות 1');
  assert.equal(migratedMultipleOptions.answers.length, 0);
  console.log(
    'PASS: legacy database migrated type-5 answers and preserved association hints',
  );

  const firstQuestion = page
    .locator('article')
    .filter({ hasText: 'שאלה 1 — multiple_choice' });
  await expect(firstQuestion.getByLabel('שאלה מספר 1')).toBeVisible();
  await page.evaluate(() => window.api.question.reorder(1, [2, 1, 3, 4, 5, 6]));
  await page.reload();
  await page.waitForFunction(() => Boolean(window.api));
  await expect(firstQuestion.getByLabel('שאלה מספר 2')).toBeVisible();
  await page.evaluate(() => window.api.question.reorder(1, [1, 2, 3, 4, 5, 6]));
  console.log('PASS: question numbering updates after persisted reorder');

  const targetContestant = await page.evaluate(() =>
    window.api.contestant.create({
      quizId: 1,
      name: 'מתמודד יעד',
      displayOrder: 2,
    }),
  );
  await page.reload();
  await page.waitForFunction(() => Boolean(window.api));
  await expect(
    page.getByRole('heading', { name: 'השאלות של מתמודד בדיקה' }),
  ).toBeVisible();
  await page
    .getByRole('button', {
      name: /שכפול שאלה 6 — association_hints/,
    })
    .click();
  await screenshot('duplicate-question-dialog.png');
  await page.getByLabel('מתמודד יעד').selectOption(String(targetContestant.id));
  await page.getByRole('button', { name: 'יצירת עותק' }).click();
  await expect(
    page.getByRole('heading', { name: 'השאלות של מתמודד יעד' }),
  ).toBeVisible();
  const copiedToTarget = await page.evaluate(
    async (contestantId) =>
      (await window.api.question.getByQuizId(1)).find(
        (question) => question.contestant_id === contestantId,
      ),
    targetContestant.id,
  );
  assert.equal(copiedToTarget.display_order, 1);
  assert.equal(copiedToTarget.answers.length, 6);
  assert.equal(copiedToTarget.hints.length, 1);
  assert.equal(
    copiedToTarget.image_path,
    'images/question-images/existing.png',
  );
  await page.evaluate(
    (contestantId) => window.api.contestant.delete(contestantId),
    targetContestant.id,
  );
  console.log('PASS: target contestant dialog and full deep-copy');

  // Exercise the real editor -> preload IPC -> SQLite -> edit hydration boundary.
  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/3/edit';
  });
  await expect(page.getByLabel('המילה או הביטוי החסרים')).toHaveValue('אב גד');
  await expect(
    page
      .getByRole('group', { name: 'בחירת אותיות גלויות מראש' })
      .getByRole('button', { name: 'ב, מיקום 2', exact: true }),
  ).toBeDisabled();
  await page
    .getByRole('group', { name: 'בחירת אותיות גלויות מראש' })
    .getByRole('button', { name: 'א, מיקום 1', exact: true })
    .click();
  await expect(
    page
      .getByRole('group', { name: 'בחירת מיקומי אותיות לרמז 1' })
      .getByRole('button', { name: 'א, מיקום 1', exact: true }),
  ).toBeDisabled();
  await page
    .getByRole('group', { name: 'בחירת מיקומי אותיות לרמז 1' })
    .getByRole('button', { name: 'ג, מיקום 4', exact: true })
    .click();
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  const saved = await page.evaluate(() => window.api.question.getById(3));
  assert.equal(saved.prerevealed_positions, '[0]');
  assert.equal(saved.hints[0].hint_text, '[1,3]');
  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/3/edit';
  });
  await expect(
    page
      .getByRole('group', { name: 'בחירת אותיות גלויות מראש' })
      .getByRole('button', { name: 'א, מיקום 1', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  console.log('PASS: editor multi-letter hint/prerevealed save and hydration');

  const typeChangeCopy = await page.evaluate(() =>
    window.api.question.duplicate(3),
  );
  await page.evaluate((id) => {
    location.hash = `/quizzes/1/questions/${id}/edit`;
  }, typeChangeCopy.id);
  await page.getByRole('combobox').first().selectOption('open_answer');
  await expect(page.getByLabel('התשובה הנכונה')).toHaveValue('');
  await page.getByLabel('התשובה הנכונה').fill('תשובה אחרי שינוי סוג');
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  const changedType = await page.evaluate(
    (id) => window.api.question.getById(id),
    typeChangeCopy.id,
  );
  assert.equal(changedType.question_type, 'open_answer');
  assert.equal(changedType.correct_answer_text, 'תשובה אחרי שינוי סוג');
  assert.equal(changedType.answers.length, 0);
  assert.equal(changedType.hints.length, 0);
  assert.equal(changedType.prerevealed_positions, '[]');
  await page.evaluate(
    (id) => window.api.question.delete(id),
    typeChangeCopy.id,
  );
  console.log('PASS: changing type resets old type-specific data');

  // All three copy paths must carry the new field.
  const copies = await page.evaluate(async () => {
    const q = await window.api.question.duplicate(3);
    await window.api.question.delete(q.id);
    const legacyTypeFiveQuestionCopy = await window.api.question.duplicate(5);
    await window.api.question.delete(legacyTypeFiveQuestionCopy.id);
    const contestant = await window.api.contestant.duplicate(1);
    const contestantQuestions = await window.api.question.getByQuizId(1);
    const cq = contestantQuestions.find(
      (item) =>
        item.contestant_id === contestant.id &&
        item.question_type === 'complete_sentence',
    );
    const cm = contestantQuestions.find(
      (item) =>
        item.contestant_id === contestant.id &&
        item.question_type === 'multiple_options',
    );
    await window.api.contestant.delete(contestant.id);
    const quiz = await window.api.quiz.duplicate(1);
    const quizQuestions = await window.api.question.getByQuizId(quiz.id);
    const qq = quizQuestions.find(
      (item) => item.question_type === 'complete_sentence',
    );
    const qm = quizQuestions.find(
      (item) => item.question_type === 'multiple_options',
    );
    await window.api.quiz.delete(quiz.id);
    return {
      prerevealed: [
        q.prerevealed_positions,
        cq?.prerevealed_positions,
        qq?.prerevealed_positions,
      ],
      legacyTypeFiveAnswerCounts: [
        legacyTypeFiveQuestionCopy.answers.length,
        cm?.answers.length,
        qm?.answers.length,
      ],
    };
  });
  assert.deepEqual(copies.prerevealed, ['[0]', '[0]', '[0]']);
  assert.deepEqual(copies.legacyTypeFiveAnswerCounts, [0, 0, 0]);
  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/6/edit';
  });
  await expect(page.getByRole('button', { name: 'שמירת שאלה' })).toBeVisible();
  await expect(page.getByRole('combobox').first()).toHaveValue(
    'association_hints',
  );
  // The association editor has no hints, and saving keeps any stored ones.
  await expect(page.getByLabel('חלוקת הניקוד')).toBeVisible();
  await expect(page.getByText('הוספת רמז', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  assert.equal(
    (await page.evaluate(() => window.api.question.getById(6))).hints.length,
    1,
  );
  console.log(
    'PASS: question/contestant/quiz duplication and legacy type-6 edit',
  );

  // Finish the migrated type-5 question by adding its new graded hints.
  const legacyMultipleOptions = await page.evaluate(() =>
    window.api.question.getById(5),
  );
  assert.equal(legacyMultipleOptions.answers.length, 0);
  assert.equal(legacyMultipleOptions.hints.length, 0);
  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/5/edit';
  });
  await expect(page.getByLabel('התשובה הנכונה')).toHaveValue('אפשרות 1');
  await page.getByLabel('התשובה הנכונה').fill('אב גד');
  assert.equal(
    await page.getByRole('button', { name: /הוספת אפשרות/ }).count(),
    0,
  );
  for (const [index, text] of ['רמז ראשון', 'רמז שני', 'רמז שלישי'].entries()) {
    await page.getByRole('button', { name: 'הוספת רמז' }).click();
    await page.getByLabel(`טקסט רמז ${index + 1}`).fill(text);
  }
  // The first hint is an initial (free) hint, so its deduction is locked.
  await expect(page.getByLabel('הפחתת נקודות לרמז 1')).toBeDisabled();
  await page.getByLabel('הפחתת נקודות לרמז 2').fill('2');
  await page.getByLabel('הפחתת נקודות לרמז 3').fill('3');
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  const convertedMultipleOptions = await page.evaluate(() =>
    window.api.question.getById(5),
  );
  assert.equal(convertedMultipleOptions.correct_answer_text, 'אב גד');
  assert.equal(convertedMultipleOptions.answers.length, 0);
  assert.deepEqual(
    convertedMultipleOptions.hints.map((hint) => ({
      type: hint.hint_type,
      text: hint.hint_text,
      penalty: hint.points_penalty,
    })),
    [
      { type: 'text', text: 'רמז ראשון', penalty: 1 },
      { type: 'text', text: 'רמז שני', penalty: 2 },
      { type: 'text', text: 'רמז שלישי', penalty: 3 },
    ],
  );
  const copiedMultipleOptions = await page.evaluate(async () => {
    const copy = await window.api.question.duplicate(5);
    await window.api.question.delete(copy.id);
    return copy;
  });
  assert.equal(copiedMultipleOptions.correct_answer_text, 'אב גד');
  assert.equal(copiedMultipleOptions.answers.length, 0);
  assert.equal(copiedMultipleOptions.hints.length, 3);
  await expect(page.getByText('תשובה בעל־פה · 3 רמזים').first()).toBeVisible();
  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/new?contestantId=1';
  });
  await page.getByRole('combobox').first().selectOption('multiple_options');
  await page.getByLabel('טקסט השאלה').fill('מי המקום המסתתר?');
  await page.getByLabel('התשובה הנכונה').fill('ירושלים');
  await page.getByLabel('טקסט רמז 1').fill('עיר עתיקה');
  await page.getByRole('button', { name: 'הוספת רמז' }).click();
  await page.getByLabel('טקסט רמז 2').fill('בירת ישראל');
  await page.getByLabel('הפחתת נקודות לרמז 2').fill('2');
  await page.getByRole('button', { name: 'הוספת רמז' }).click();
  await page.getByLabel('טקסט רמז 3').fill('עיר של זהב');
  await page.getByLabel('הפחתת נקודות לרמז 3').fill('3');
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  const createdMultipleOptions = await page.evaluate(async () => {
    const questions = await window.api.question.getByQuizId(1);
    const created = questions.find(
      (question) => question.question_text === 'מי המקום המסתתר?',
    );
    if (created) await window.api.question.delete(created.id);
    return created;
  });
  assert.ok(createdMultipleOptions);
  assert.equal(createdMultipleOptions.correct_answer_text, 'ירושלים');
  assert.equal(createdMultipleOptions.answers.length, 0);
  assert.equal(createdMultipleOptions.hints.length, 3);
  console.log(
    'PASS: type-5 create/edit persists oral answer and graded hints, cleans legacy answers and deep-copies',
  );

  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/1/edit';
  });
  await expect(page.locator('img[alt="תצוגה מקדימה"]')).toBeVisible();
  await page.getByRole('button', { name: 'החלפת מדיה' }).click();
  await expect(page.getByLabel('תצוגה מקדימה של הווידאו')).toBeVisible();
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  assert.match(
    (await page.evaluate(() => window.api.question.getById(1))).image_path,
    /^media\/question-media\/.+\.mp4$/,
  );
  await page.evaluate(() => {
    location.hash = '/quiz/1/live';
  });
  await expect(page.locator('.live-opening')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-intro-video__media')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('וידאו מצורף לשאלה')).toBeVisible();
  await page.waitForTimeout(1200);
  const videoState = await page
    .getByLabel('וידאו מצורף לשאלה')
    .evaluate((media) => ({
      currentSrc: media.currentSrc,
      errorCode: media.error?.code ?? null,
      errorMessage: media.error?.message ?? null,
      networkState: media.networkState,
      readyState: media.readyState,
    }));
  assert.ok(videoState.readyState >= 1, JSON.stringify(videoState));
  await screenshot('question-video.png');

  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/1/edit';
  });
  await page.getByRole('button', { name: 'החלפת מדיה' }).click();
  await expect(page.getByLabel('תצוגה מקדימה של האודיו')).toBeVisible();
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  assert.match(
    (await page.evaluate(() => window.api.question.getById(1))).image_path,
    /^media\/question-media\/.+\.mp3$/,
  );
  await page.evaluate(() => {
    location.hash = '/quiz/1/live';
  });
  await expect(page.locator('.live-opening')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-intro-video__media')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('אודיו מצורף לשאלה')).toBeVisible();
  // The clip starts by itself in the show's own player, not the browser's.
  const audio = page.locator('.live-audio audio');
  const isPaused = () => audio.evaluate((media) => media.paused);
  await expect(
    page.getByRole('button', { name: 'עצירת האודיו' }),
  ).toBeVisible();
  await expect
    .poll(() => audio.evaluate((m) => m.currentTime))
    .toBeGreaterThan(0);
  assert.equal(await audio.evaluate((media) => media.controls), false);
  await expect(page.locator('.live-audio__time')).toHaveText(
    /^0:\d\d \/ 0:13$/,
  );
  const spacing = await page
    .locator('.live-audio__toggle')
    .evaluate((button) => {
      const inner = button.getBoundingClientRect();
      const frame = button.closest('figure').getBoundingClientRect();
      return [inner.top - frame.top, frame.bottom - inner.bottom];
    });
  assert.ok(Math.abs(spacing[0] - spacing[1]) <= 1 && spacing[1] >= 6, spacing);
  for (const part of ['.live-audio__toggle', '.live-audio__track span'])
    assert.match(
      await page
        .locator(part)
        .evaluate((element) => getComputedStyle(element).backgroundImage),
      /gradient/,
      `${part} lost its gold`,
    );
  await screenshot('question-audio.png');
  // Pausing the game or opening a dialog holds the clip, then continues it.
  await page.keyboard.press('Space');
  await expect(page.getByText('המשחק מושהה')).toBeVisible();
  await expect.poll(isPaused).toBe(true);
  const heldAt = await audio.evaluate((m) => m.currentTime);
  await page.waitForTimeout(400);
  assert.equal(await audio.evaluate((m) => m.currentTime), heldAt);
  await page.keyboard.press('Space');
  await expect.poll(isPaused).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.getByText('לצאת מהמשחק?', { exact: true })).toBeVisible();
  await expect.poll(isPaused).toBe(true);
  await page.getByRole('button', { name: 'ביטול', exact: true }).click();
  await expect.poll(isPaused).toBe(false);
  await page.getByRole('button', { name: 'עצירת האודיו' }).click();
  assert.equal(await isPaused(), true);
  // Game keys keep their meaning after the player was clicked.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByText('המשחק מושהה')).toBeVisible();
  await page.keyboard.press('Space');
  assert.equal(await isPaused(), true);
  await page.locator('.live-audio__track').click({ position: { x: 1, y: 5 } });
  await page.getByRole('button', { name: 'הפעלת האודיו' }).click();
  assert.equal(await isPaused(), false);
  await page.locator('.live-audio__track').click();
  const position = await audio.evaluate((m) => m.currentTime / m.duration);
  assert.ok(position > 0.45 && position < 0.6, `Seek landed at ${position}`);
  await page.evaluate(() => {
    location.hash = '/quizzes/1/questions/1/edit';
  });
  await page.getByRole('button', { name: 'הסרת מדיה' }).click();
  await page.getByRole('button', { name: 'שמירת שאלה' }).click();
  await page.waitForURL(/#\/quizzes\/1\/edit(?:\?.*)?$/);
  assert.equal(
    (await page.evaluate(() => window.api.question.getById(1))).image_path,
    null,
  );
  console.log('PASS: image, MP4 and MP3 editor/live media flow');

  await page.evaluate(() => {
    window.__audioStarts = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.__audioStarts.push({
        args,
        loopEnd: this.loopEnd,
        bufferDuration: this.buffer?.duration,
      });
      return original.apply(this, args);
    };
    location.hash = '/quiz/1/live';
  });
  await expect(page.locator('.live-opening')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-intro-video__media')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-answer-tile')).toHaveCount(6, {
    timeout: 2000,
  });
  await page.waitForFunction(
    () =>
      window.__audioStarts.some(
        (sound) => sound.loopEnd > 50 && sound.loopEnd < 60,
      ),
    undefined,
    { timeout: 3000 },
  );
  await page.keyboard.press('F1');
  await page.keyboard.press('F2');
  await expect(page.locator('.live-answer-tile')).toHaveCount(6);
  await page.keyboard.press('F4');
  await expect(page.locator('.live-answer-tile')).toHaveCount(4);
  await page.keyboard.press('F4');
  await expect(page.locator('.live-answer-tile')).toHaveCount(4);
  await screenshot('type-1-fifty-fifty.png');
  for (const name of ['אפשרות 1', 'אפשרות 2'])
    await page.getByRole('button', { name: new RegExp(name) }).click();
  assert.equal(await page.getByRole('button', { name: /הגש|הגשת/ }).count(), 0);
  await page.keyboard.press('Enter');
  await expect(page.getByText('תשובה נכונה!', { exact: true })).toBeVisible();
  await page.waitForTimeout(6200);
  await expect(page.getByText('תשובה נכונה!', { exact: true })).toBeVisible();
  assert.equal(await page.locator('.live-feedback__progress').count(), 0);
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-answer-tile')).toHaveCount(2, {
    timeout: 2000,
  });
  await page.waitForFunction(
    () => window.__audioStarts.some((sound) => sound.loopEnd === 10),
    undefined,
    { timeout: 3000 },
  );
  await page.getByRole('button', { name: 'נכון', exact: true }).click();
  await page.keyboard.press('Enter');
  await expect(page.getByText('תשובה נכונה!', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  console.log(
    'PASS: types 1/2, real function keys, manual feedback and immediate background/countdown Web Audio',
  );

  await expect(
    page.getByRole('group', { name: 'תיבות התשובה — מענה בעל פה' }),
  ).toBeInViewport();
  await expect(page.locator('[data-revealed="true"]')).toHaveCount(1);
  assert.equal(await page.locator('input').count(), 0);
  await page.keyboard.press('Enter');
  await page.keyboard.type('abc');
  await expect(page.locator('[data-revealed="true"]')).toHaveCount(1);
  await page.keyboard.press('F4');
  await expect(page.locator('[data-revealed="true"]')).toHaveCount(3);
  await screenshot('type-3-hint.png');
  await page.keyboard.press('F1');
  await expect(page.getByText('תשובה נכונה!', { exact: true })).toBeVisible();
  // Completing a sentence shows the full answer after a correct reply too.
  await expect(
    page.getByRole('group', { name: 'התשובה הנכונה: אב גד', exact: true }),
  ).toBeVisible();
  await screenshot('type-3-correct.png');
  // Revisit via the contestant shortcut, which is intentionally retained.
  await page.keyboard.press('1');
  await expect(page.locator('.live-letter-board')).toBeVisible();
  await page.keyboard.press('F2');
  await expect(
    page.getByRole('group', { name: 'התשובה הנכונה: אב גד', exact: true }),
  ).toBeVisible();
  await expect(page.locator('[data-revealed="true"]')).toHaveCount(4);
  await page.waitForTimeout(6200);
  await expect(
    page.getByRole('group', { name: 'התשובה הנכונה: אב גד', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-question--open-answer')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-question--open-answer')).toBeVisible();
  await page.keyboard.press('F2');
  await expect(page.getByText('אב גד', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  console.log(
    'PASS: types 3/4 oral judging, multi-letter hint, filled celebration and full wrong answer',
  );

  await expect(page.locator('.live-question--multiple-options')).toBeVisible();
  await expect(page.locator('.live-answer-tile')).toHaveCount(0);
  await expect(page.getByText('רמז ראשון', { exact: true })).toBeVisible();
  await expect(page.getByText('רמז שני', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await page.locator('.live-question--multiple-options').click();
  await expect(page.locator('.live-question--multiple-options')).toBeVisible();
  assert.equal(await page.locator('[data-answer-feedback]').count(), 0);
  await page.keyboard.press('F2');
  await expect(page.getByText('אב גד', { exact: true })).toBeVisible();
  await page.keyboard.press('1');
  await expect(page.getByText('רמז ראשון', { exact: true })).toBeVisible();
  await page.keyboard.press('F4');
  await expect(page.getByText('רמז שני', { exact: true })).toBeVisible();
  await page.keyboard.press('F4');
  await expect(page.getByText('רמז שלישי', { exact: true })).toBeVisible();
  await page.keyboard.press('F4');
  await screenshot('type-5-graded-hints.png');
  await page.keyboard.press('F1');
  await expect(page.getByText('תשובה נכונה!', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(page.locator('.live-question--association')).toBeVisible();
  await expect(page.locator('.live-answer-tile')).toHaveCount(6);
  await page.keyboard.press('F4');
  await page.keyboard.press('F1');
  await page.keyboard.press('F2');
  await expect(page.locator('.live-answer-tile')).toHaveCount(6);
  // Hints stored by older versions are no longer part of this question type.
  await expect(page.getByText('רמז מדורג ישן', { exact: true })).toHaveCount(0);
  await screenshot('type-6-association.png');
  await expect(page.locator('.live-answer-bank__instruction')).toBeInViewport({
    ratio: 1,
  });
  // Every outcome reveals all the correct answers, and only them.
  for (const [outcome, picks, heading] of [
    ['wrong', ['אפשרות 4', 'אפשרות 5', 'אפשרות 6'], 'התשובה היא'],
    ['partial', ['אפשרות 1', 'אפשרות 4', 'אפשרות 5'], 'התשובה היא'],
    ['correct', ['אפשרות 1', 'אפשרות 2', 'אפשרות 3'], 'תשובה נכונה!'],
  ]) {
    for (const name of picks)
      await page.getByRole('button', { name: new RegExp(name) }).click();
    await page.keyboard.press('Enter');
    await expect(page.getByText(heading, { exact: true })).toBeVisible();
    await page.waitForTimeout(1200);
    await screenshot(`type-6-${outcome}.png`);
    const revealed = page.locator('.live-feedback__answer-option');
    await expect(revealed).toHaveText(['אפשרות 1', 'אפשרות 2', 'אפשרות 3']);
    for (let index = 0; index < 3; index++)
      await expect(revealed.nth(index)).toBeInViewport({ ratio: 1 });
    if (outcome !== 'correct') {
      // Reopen the same question; the new answer replaces the previous one.
      await page.keyboard.press('1');
      await expect(page.locator('.live-question--association')).toBeVisible();
    }
  }
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('סיום החידון')).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'המומחה', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('תודה על ההשתתפות!')).toBeVisible();
  await screenshot('scoreboard-branding.png');
  const results = new DatabaseSync(databasePath);
  const savedStats = results
    .prepare('SELECT * FROM contestant_results ORDER BY id DESC LIMIT 1')
    .get();
  // Type 5 now keeps 7 (staged total deduction 3) instead of 5.
  assert.equal(savedStats.total_score, 32);
  assert.equal(savedStats.correct_count, 4);
  assert.equal(savedStats.wrong_count, 2);
  assert.equal(savedStats.hints_used, 4);
  results.close();
  assert.deepEqual(errors, []);
  console.log(
    'PASS: types 5/6, scoreboard and persisted results; no renderer errors',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByText('לצאת מהמשחק?', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'יציאה מהמשחק', exact: true }).click();
  await page.waitForURL('**#/');
  await app.close();
  app = undefined;
  // Opening the same migrated database again must not ALTER it a second time.
  app = await _electron.launch({
    args: [launcher],
    timeout: 20000,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '' },
  });
  const reopened = await app.firstWindow();
  assert.equal(
    (await reopened.evaluate(() => window.api.question.getById(3)))
      .prerevealed_positions,
    '[0]',
  );
  console.log('PASS: migration is idempotent on restart');
} finally {
  if (app) await app.close();
  rmSync(temporary, { recursive: true, force: true });
}
