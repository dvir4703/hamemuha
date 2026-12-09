import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  copyFileSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import archiver from 'archiver';
import yauzl from 'yauzl';
import { _electron, expect } from '@playwright/test';

const temporary = mkdtempSync(join(tmpdir(), 'hamemuha-backup-test-'));
const storage = join(temporary, 'computer-a');
const destinationStorage = join(temporary, 'computer-b');
const archivePath = join(temporary, 'גיבוי.zip');
mkdirSync(storage);
mkdirSync(destinationStorage);
mkdirSync(resolve('test-results/backup'), { recursive: true });
const paths = [
  'images/quiz-logos/logo.png',
  'media/questions/image.png',
  'media/questions/audio.mp3',
  'media/questions/video.mp4',
];
const assets = [
  'src/assets/images/company-logo.png',
  'src/assets/images/company-logo.png',
  'src/assets/sounds/correct.mp3',
  'src/assets/videos/intro.mp4',
];
paths.forEach((path, index) => {
  mkdirSync(join(storage, path, '..'), { recursive: true });
  copyFileSync(assets[index], join(storage, path));
});

async function makeZip(path, entries) {
  const zip = archiver('zip');
  const done = pipeline(zip, createWriteStream(path));
  for (const [name, content] of entries) zip.append(content, { name });
  await zip.finalize();
  await done;
}
async function namesInZip(path) {
  return new Promise((done, reject) => {
    yauzl.open(path, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(error);
      const names = [];
      zip.on('error', reject);
      zip.on('entry', (entry) => {
        names.push(entry.fileName);
        zip.readEntry();
      });
      zip.on('end', () => done(names));
      zip.readEntry();
    });
  });
}
function launcherFor(directory) {
  const launcher = join(directory, 'launcher.cjs');
  writeFileSync(
    launcher,
    `
    const electron = require('electron');
    globalThis.backupTest = { source: ${JSON.stringify(archivePath)}, destination: ${JSON.stringify(archivePath)}, confirm: 1, confirmations: 0 };
    electron.dialog.showSaveDialog = async () => ({ canceled: false, filePath: globalThis.backupTest.destination });
    electron.dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [globalThis.backupTest.source] });
    electron.dialog.showMessageBox = async (_window, options) => {
      if (!options.message.includes('יחליף את כל הנתונים')) throw new Error('Missing warning');
      if (options.defaultId !== 0 || options.cancelId !== 0) throw new Error('Unsafe default');
      globalThis.backupTest.confirmations++;
      return { response: globalThis.backupTest.confirm };
    };
    electron.app.setPath('userData', ${JSON.stringify(directory)});
    require(${JSON.stringify(resolve('dist-electron/main.js'))});
  `,
  );
  return launcher;
}
let app;
const launch = async (directory) => {
  app = await _electron.launch({
    args: [launcherFor(directory)],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '' },
    timeout: 20000,
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  await expect(page.getByRole('button', { name: 'ייצוא גיבוי' })).toBeVisible();
  return page;
};

try {
  let page = await launch(storage);
  const seed = await page.evaluate(async (paths) => {
    const quiz = await window.api.quiz.create({
      name: 'גיבוי עם מדיה',
      timingMode: 'per_question',
    });
    const contestant = await window.api.contestant.create({
      quizId: quiz.id,
      name: 'מתמודד',
      displayOrder: 1,
    });
    const inputs = paths.slice(1).map((imagePath, index) => ({
      quizId: quiz.id,
      contestantId: contestant.id,
      questionType: 'open_answer',
      questionText: `מדיה ${index}`,
      imagePath,
      correctAnswerText: 'תשובה נכונה',
      points: 100,
      timeLimit: null,
      shuffleAnswers: false,
      answers: [],
      hints: [],
    }));
    const questions = [];
    for (const input of inputs)
      questions.push(await window.api.question.create(input));
    const targetQuiz = await window.api.quiz.create({
      name: 'א חידון יעד',
      timingMode: 'per_contestant',
    });
    const target = await window.api.contestant.create({
      quizId: targetQuiz.id,
      name: 'יעד',
      displayOrder: 1,
      totalTimeLimit: 35,
    });
    const hintInput = {
      ...inputs[0],
      questionType: 'association_hints',
      initialHintCount: 2,
      timeLimit: 5,
      answers: [
        { answerText: 'נכון', isCorrect: true, displayOrder: 1 },
        { answerText: 'שגוי', isCorrect: false, displayOrder: 2 },
      ],
      hints: ['א', 'ב', 'ג'].map((hintText, index) => ({
        hintType: 'text',
        hintText,
        hintOrder: index + 1,
        pointsPenalty: 3,
      })),
    };
    const hintQuestion = await window.api.question.create(hintInput);
    const copied = await window.api.question.duplicate(
      hintQuestion.id,
      target.id,
    );
    if (
      copied.quiz_id !== targetQuiz.id ||
      copied.time_limit !== null ||
      copied.initial_hint_count !== 2 ||
      copied.hints.length !== 3
    )
      throw new Error('Cross quiz copy lost data');
    await window.api.question.update(hintQuestion.id, {
      ...hintInput,
      initialHintCount: 0,
    });
    const zero = await window.api.question.getById(hintQuestion.id);
    if (zero.initial_hint_count !== 0)
      throw new Error('Initial count update failed');
    const quizCopy = await window.api.quiz.duplicate(targetQuiz.id);
    const copiedQuestions = await window.api.question.getByQuizId(quizCopy.id);
    if (copiedQuestions[0].initial_hint_count !== 2)
      throw new Error('Quiz copy lost hints');
    const contestantCopy = await window.api.contestant.duplicate(target.id);
    const contestantQuestions = await window.api.question.getByQuizId(
      targetQuiz.id,
    );
    if (
      contestantQuestions.find((q) => q.contestant_id === contestantCopy.id)
        .initial_hint_count !== 2
    )
      throw new Error('Contestant copy lost hints');
    return { quiz, contestant, questions, hintQuestion, targetQuiz, target };
  }, paths);
  console.log(
    'PASS: cross-quiz copy, 5/35-second limits, initial hints update and both duplication paths',
  );
  await page.evaluate((id) => {
    location.hash = `/quizzes/${id}/edit`;
  }, seed.quiz.id);
  await page
    .getByRole('button', { name: 'שכפול מדיה 0', exact: true })
    .first()
    .click();
  await page.getByLabel('חידון יעד').selectOption(String(seed.targetQuiz.id));
  await page.getByLabel('מתמודד יעד').selectOption(String(seed.target.id));
  await page.getByRole('button', { name: 'יצירת עותק' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const targetQuestions = await page.evaluate(
    (id) => window.api.question.getByQuizId(id),
    seed.targetQuiz.id,
  );
  assert.equal(
    targetQuestions.filter((q) => q.contestant_id === seed.target.id).length,
    2,
  );
  await page.evaluate(() => {
    location.hash = '/';
  });
  await expect(page.getByRole('button', { name: 'ייצוא גיבוי' })).toBeVisible();
  console.log('PASS: UI copies a question to a contestant in another quiz');
  const db = new DatabaseSync(join(storage, 'hamemuha.sqlite3'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;');
  db.prepare('UPDATE quizzes SET logo_path = ? WHERE id = ?').run(
    paths[0],
    seed.quiz.id,
  );
  const before = await page.evaluate(() => window.api.quiz.getAll());
  await page.reload();
  await page.getByLabel('מיון חידונים').selectOption('az');
  await expect(
    page.getByRole('button', { name: 'פתיחת החידון א חידון יעד', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'ייצוא גיבוי' }).click();
  await expect(
    page.getByText(`הגיבוי נשמר בהצלחה: ${archivePath}`, { exact: true }),
  ).toBeVisible();
  assert.ok(existsSync(archivePath));
  const names = await namesInZip(archivePath);
  for (const path of ['hamemuha.sqlite3', ...paths])
    assert.ok(names.includes(path), path);
  db.close();
  console.log(
    'PASS: export button creates ZIP containing DB with WAL data, images and all media',
  );

  await page.evaluate(async (id) => {
    await window.api.quiz.delete(id);
  }, seed.quiz.id);
  await page.reload();
  await page.getByRole('button', { name: 'ייבוא גיבוי' }).click();
  await expect(
    page.getByText('הגיבוי שוחזר בהצלחה. כל הנתונים נטענו מחדש.'),
  ).toBeVisible();
  assert.deepEqual(await page.evaluate(() => window.api.quiz.getAll()), before);
  console.log(
    'PASS: delete quiz, import, confirm, refresh and recover all original quiz data',
  );

  await app.close();
  app = undefined;
  page = await launch(destinationStorage);
  await page.getByRole('button', { name: 'ייבוא גיבוי' }).click();
  await expect(
    page.getByText('הגיבוי שוחזר בהצלחה. כל הנתונים נטענו מחדש.'),
  ).toBeVisible();
  for (let index = 0; index < paths.length; index++) {
    assert.deepEqual(
      readFileSync(join(destinationStorage, paths[index])),
      readFileSync(assets[index]),
    );
  }
  assert.deepEqual(await page.evaluate(() => window.api.quiz.getAll()), before);
  const restored = await page.evaluate(
    (id) => window.api.question.getByQuizId(id),
    seed.quiz.id,
  );
  assert.equal(restored.length, 4);
  await page.evaluate((id) => {
    location.hash = `/quiz/${id}/live`;
  }, seed.quiz.id);
  await expect(page.locator('.live-opening')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.querySelector('.live-question__media img')?.naturalWidth > 0,
  );
  await page.keyboard.press('F1');
  // The correct-answer screen no longer repeats the answer text itself.
  await expect(page.getByText('תשובה נכונה!', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.querySelector('audio')?.readyState >= 1,
  );
  await page.keyboard.press('F3');
  await page.waitForFunction(
    () => document.querySelector('video')?.readyState >= 1,
  );
  console.log(
    'PASS: restore onto another computer path; image, audio and video load in live mode',
  );
  await page.evaluate(() => {
    location.hash = '/';
  });
  await expect(page.getByRole('button', { name: 'ייבוא גיבוי' })).toBeVisible();
  await page.screenshot({ path: resolve('test-results/backup/home.png') });
  const stable = await page.evaluate(() => window.api.quiz.getAll());
  const mediaBefore = readFileSync(join(destinationStorage, paths[2]));
  await app.evaluate(() => {
    globalThis.backupTest.confirm = 0;
  });
  assert.equal(await page.evaluate(() => window.api.backup.import()), false);
  assert.deepEqual(await page.evaluate(() => window.api.quiz.getAll()), stable);
  await app.evaluate(() => {
    globalThis.backupTest.confirm = 1;
  });

  const invalid = join(temporary, 'invalid.zip');
  const badDb = join(temporary, 'unusable.sqlite3');
  const incomplete = new DatabaseSync(badDb);
  for (const table of [
    'quizzes',
    'contestants',
    'questions',
    'answers',
    'hints',
    'game_results',
    'contestant_results',
  ])
    incomplete.exec(`CREATE TABLE ${table} (id INTEGER PRIMARY KEY)`);
  incomplete.close();
  const cases = [
    [
      'path traversal',
      async () => {
        await makeZip(invalid, [['media/evil.txt', 'data']]);
        const content = readFileSync(invalid);
        const oldName = Buffer.from('media/evil.txt');
        const newName = Buffer.from('../evilxxx.txt');
        assert.equal(oldName.length, newName.length);
        for (
          let index = content.indexOf(oldName);
          index !== -1;
          index = content.indexOf(oldName, index + newName.length)
        )
          newName.copy(content, index);
        writeFileSync(invalid, content);
      },
    ],
    [
      'media CRC corruption',
      async () => {
        await makeZip(invalid, [['media/test.mp3', 'fake media bytes']]);
        const content = readFileSync(invalid);
        const central = content.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
        content.writeUInt32LE(
          (content.readUInt32LE(central + 16) + 1) >>> 0,
          central + 16,
        );
        writeFileSync(invalid, content);
      },
    ],
    ['random bytes', async () => writeFileSync(invalid, 'not a zip')],
    ['empty ZIP', async () => makeZip(invalid, [])],
    ['unrelated ZIP', async () => makeZip(invalid, [['hello.txt', 'hello']])],
    [
      'corrupt SQLite',
      async () => makeZip(invalid, [['hamemuha.sqlite3', 'not sqlite']]),
    ],
    [
      'failed migration rolls back DB and media',
      async () => makeZip(invalid, [['hamemuha.sqlite3', readFileSync(badDb)]]),
    ],
  ];
  for (const [name, prepare] of cases) {
    await prepare();
    await app.evaluate((_electron, path) => {
      globalThis.backupTest.source = path;
    }, invalid);
    const error = await page.evaluate(async () => {
      try {
        await window.api.backup.import();
        return null;
      } catch (error) {
        return error.message;
      }
    });
    assert.ok(error, name);
    assert.deepEqual(
      await page.evaluate(() => window.api.quiz.getAll()),
      stable,
      name,
    );
    assert.deepEqual(
      readFileSync(join(destinationStorage, paths[2])),
      mediaBefore,
      name,
    );
    console.log(`PASS: ${name} preserves current data`);
  }
  await page.getByRole('button', { name: 'ייבוא גיבוי' }).click();
  await expect(page.getByRole('alert')).toContainText('לא ניתן לשחזר');
  console.log(
    'PASS: invalid backup shows UI error; cancellation is non-destructive',
  );
} finally {
  if (app) await app.close();
  rmSync(temporary, { recursive: true, force: true });
}
