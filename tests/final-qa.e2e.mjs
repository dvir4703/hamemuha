import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { _electron, expect } from '@playwright/test';

const temporary = mkdtempSync(join(tmpdir(), 'hamemuha-final-qa-'));
const artifacts = resolve('test-results/final-qa');
mkdirSync(artifacts, { recursive: true });
mkdirSync(join(temporary, 'images/answers'), { recursive: true });
mkdirSync(join(temporary, 'media/questions'), { recursive: true });
const answerImage = 'images/answers/תמונה.png';
copyFileSync(
  'src/assets/images/company-logo.png',
  join(temporary, answerImage),
);
writeFileSync(
  join(temporary, 'media/questions/range.mp3'),
  Buffer.from(Array.from({ length: 256 }, (_, i) => i)),
);
const launcher = join(temporary, 'launcher.cjs');
writeFileSync(
  launcher,
  `const electron = require('electron');
electron.app.setPath('userData', ${JSON.stringify(temporary)});
require(${JSON.stringify(resolve('dist-electron/main.js'))});`,
);
let app;
try {
  app = await _electron.launch({
    args: [launcher],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '' },
    timeout: 20000,
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForFunction(() => Boolean(window.api));
  const fixture = await page.evaluate(async (imagePath) => {
    const api = window.api;
    const check = (condition, message) => {
      if (!condition) throw new Error(message);
    };
    const rejects = async (action) => {
      let rejected = false;
      try {
        await action();
      } catch {
        rejected = true;
      }
      check(rejected, 'Expected IPC validation error');
    };
    const quiz = await api.quiz.create({
      name: 'בית ספר אלמוג',
      timingMode: 'per_question',
    });
    const contestant = await api.contestant.create({
      quizId: quiz.id,
      name: 'מתמודד בדיקה',
      displayOrder: 1,
    });
    const base = {
      quizId: quiz.id,
      contestantId: contestant.id,
      questionType: 'complete_sentence',
      questionText: 'השלימו את המשפט',
      correctAnswerText: 'המילים במשפט נשארות שלמות לחלוטין',
      points: 100,
      timeLimit: null,
      answers: [],
      hints: [],
      prerevealedPositions: [0],
      shuffleAnswers: false,
    };
    const sentence = await api.question.create(base);
    const longWord = await api.question.create({
      ...base,
      questionText: 'מילה ארוכה במיוחד',
      correctAnswerText: 'לפני ' + 'אבגדהוזחטיכלמנסעפצקרשת'.repeat(2) + ' אחרי',
      prerevealedPositions: [],
    });
    const options = [];
    for (const questionType of [
      'multiple_choice',
      'true_false',
      'association_hints',
    ]) {
      const answers = ['נכון', 'לא נכון'].map((answerText, i) => ({
        answerText,
        imagePath,
        isCorrect: i === 0,
        displayOrder: i + 1,
      }));
      options.push(
        await api.question.create({
          ...base,
          questionType,
          questionText: questionType,
          answers,
          prerevealedPositions: [],
        }),
      );
    }
    const unchanged = JSON.stringify(await api.question.getByQuizId(quiz.id));
    await rejects(() =>
      api.question.create({ ...base, questionType: 'unknown' }),
    );
    await rejects(() =>
      api.question.update(sentence.id, { ...base, questionType: 'unknown' }),
    );
    await rejects(() =>
      api.question.create({
        ...base,
        hints: [
          {
            hintType: 'unknown',
            hintText: 'bad',
            hintOrder: 1,
            pointsPenalty: 0,
          },
        ],
      }),
    );
    await rejects(() => api.question.create({ ...base, points: -1 }));
    await rejects(() =>
      api.question.reorder(contestant.id, [sentence.id, sentence.id]),
    );
    check(
      JSON.stringify(await api.question.getByQuizId(quiz.id)) === unchanged,
      'Invalid request changed questions',
    );
    const ids = (await api.question.getByQuizId(quiz.id)).map((q) => q.id);
    await api.question.reorder(contestant.id, [...ids].reverse());
    check(
      (await api.question.getByQuizId(quiz.id))[0].id === ids.at(-1),
      'Reorder failed',
    );
    await api.question.reorder(contestant.id, ids);

    const scratch = await api.quiz.create({
      name: 'QA_%',
      timingMode: 'per_question',
    });
    check(
      (await api.quiz.search('_%')).length === 1,
      'Search did not escape wildcards',
    );
    await api.quiz.update(scratch.id, { name: 'QA_מעודכן%' });
    const other = await api.contestant.create({
      quizId: scratch.id,
      name: 'אחר',
      displayOrder: 1,
    });
    await api.contestant.update(other.id, { name: 'עודכן', displayOrder: 2 });
    check(
      (await api.contestant.getByQuizId(scratch.id))[0].name === 'עודכן',
      'Contestant update failed',
    );
    await rejects(() =>
      api.question.create({ ...base, contestantId: other.id }),
    );
    const copy = await api.question.duplicate(sentence.id, other.id);
    check(
      copy.quiz_id === scratch.id && copy.prerevealed_positions === '[0]',
      'Copy lost prereveal',
    );
    const result = {
      quizId: scratch.id,
      totalTime: 50,
      contestantResults: [
        {
          contestantId: other.id,
          totalScore: 100,
          correctCount: 1,
          wrongCount: 0,
          hintsUsed: 0,
        },
      ],
    };
    await rejects(() =>
      api.result.saveGameResult({
        ...result,
        contestantResults: [
          { ...result.contestantResults[0], contestantId: contestant.id },
        ],
      }),
    );
    await rejects(() =>
      api.result.saveGameResult({
        ...result,
        contestantResults: [{ ...result.contestantResults[0], totalScore: -1 }],
      }),
    );
    const saved = await api.result.saveGameResult(result);
    check(
      (await api.result.getById(saved.id)).contestantResults[0].total_score ===
        100,
      'Result save/load failed',
    );
    await api.contestant.delete(other.id);
    check(
      (await api.question.getByQuizId(scratch.id)).length === 0,
      'Contestant deletion left questions',
    );
    await api.quiz.delete(scratch.id);
    check(
      (await api.result.getById(saved.id)) === null,
      'Quiz deletion left results',
    );
    await rejects(() => api.file.getMediaUrl('../hamemuha.sqlite3'));
    await rejects(() => api.file.getImageUrl('/etc/passwd'));
    return { quiz, sentence, longWord, options };
  }, answerImage);
  console.log(
    'PASS: CRUD, search escaping, reorder, cross-quiz ownership, results transactions and cascades; invalid question/hint types rejected without data changes',
  );

  // Preserve legacy answer images while saving through each applicable editor.
  for (const question of fixture.options) {
    await page.evaluate(
      ({ quiz, question }) => {
        location.hash = `/quizzes/${quiz.id}/questions/${question.id}/edit`;
      },
      { quiz: fixture.quiz, question },
    );
    await page
      .getByLabel('טקסט השאלה', { exact: true })
      .fill(`${question.question_type} מעודכן`);
    await page.getByRole('button', { name: 'שמירת שאלה', exact: true }).click();
    await page.waitForURL(
      new RegExp(`#/quizzes/${fixture.quiz.id}/edit(?:\\?.*)?$`),
    );
    const saved = await page.evaluate(
      (id) => window.api.question.getById(id),
      question.id,
    );
    assert.deepEqual(
      saved.answers.map((a) => a.image_path),
      [answerImage, answerImage],
    );
    assert.equal(saved.question_text, `${question.question_type} מעודכן`);
  }
  await page.evaluate((id) => {
    location.hash = `/quizzes/${id}/questions/999999/edit`;
  }, fixture.quiz.id);
  await expect(
    page.getByText('השאלה לא נמצאה. ייתכן שהיא נמחקה.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'שמירת שאלה', exact: true }),
  ).toHaveCount(0);
  console.log(
    'PASS: all three option editors preserve answer media; missing question shows error',
  );

  const removed = await page.evaluate(
    (id) => window.api.question.duplicate(id),
    fixture.sentence.id,
  );
  await page.evaluate(
    ({ quizId, questionId }) => {
      location.hash = `/quizzes/${quizId}/questions/${questionId}/edit`;
    },
    { quizId: fixture.quiz.id, questionId: removed.id },
  );
  await expect(
    page.getByRole('button', { name: 'שמירת שאלה', exact: true }),
  ).toBeVisible();
  await page.evaluate((id) => window.api.question.delete(id), removed.id);
  await page.getByRole('button', { name: 'שמירת שאלה', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('השאלה לא נמצאה');
  assert.ok(page.url().endsWith(`/questions/${removed.id}/edit`));
  console.log(
    'PASS: deletion during editing reports save failure without false success navigation',
  );

  const mediaResults = await app.evaluate(async ({ net }) => {
    const output = [];
    for (const range of [
      null,
      'bytes=10-19',
      'bytes=-3',
      'bytes=250-',
      'bytes=-',
      'bytes=-0',
      'bytes=256-',
      'bytes=20-10',
      'bytes=0-1,5-6',
      'bytes=9007199254740992-',
    ]) {
      const response = await net.fetch(
        'app-media://local/media/questions/range.mp3',
        { headers: range ? { Range: range } : {} },
      );
      output.push({
        status: response.status,
        bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
      });
    }
    const head = await net.fetch(
      'app-media://local/media/questions/range.mp3',
      { method: 'HEAD' },
    );
    output.push({
      status: head.status,
      length: head.headers.get('content-length'),
      body: await head.text(),
    });
    return output;
  });
  assert.equal(mediaResults[0].bytes.length, 256);
  assert.deepEqual(mediaResults[1], {
    status: 206,
    bytes: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  });
  assert.deepEqual(mediaResults[2], { status: 206, bytes: [253, 254, 255] });
  assert.deepEqual(mediaResults[3], {
    status: 206,
    bytes: [250, 251, 252, 253, 254, 255],
  });
  for (const response of mediaResults.slice(4, 10))
    assert.equal(response.status, 416);
  assert.deepEqual(mediaResults[10], { status: 200, length: '256', body: '' });
  console.log(
    'PASS: real media protocol supports full/range/suffix/HEAD requests and rejects invalid ranges',
  );

  const screenshot = async (name) => {
    const png = await app.evaluate(async ({ BrowserWindow }) =>
      (await BrowserWindow.getAllWindows()[0].capturePage())
        .toPNG()
        .toString('base64'),
    );
    writeFileSync(join(artifacts, name), Buffer.from(png, 'base64'));
  };
  const checkWords = async () => {
    const layout = await page
      .locator('.live-letter-board')
      .evaluate((board) => {
        const rect = board.getBoundingClientRect();
        const frame = board
          .closest('.live-stage__question-frame')
          .getBoundingClientRect();
        return {
          board: {
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          },
          height: innerHeight,
          frame: { top: frame.top, bottom: frame.bottom },
          words: Array.from(
            board.querySelectorAll('.live-letter-board__word'),
            (word) =>
              Array.from(word.children, (tile) => {
                const r = tile.getBoundingClientRect();
                return {
                  top: r.top,
                  bottom: r.bottom,
                  left: r.left,
                  right: r.right,
                  width: r.width,
                };
              }),
          ),
        };
      });
    assert.ok(layout.board.right > layout.board.left + 100, 'Board collapsed');
    for (const word of layout.words) {
      for (const tile of word) {
        assert.ok(
          Math.abs(tile.top - word[0].top) < 1,
          'Word split across lines',
        );
        assert.ok(
          tile.left >= layout.board.left - 1 &&
            tile.right <= layout.board.right + 1,
          'Word overflows horizontally',
        );
        assert.ok(
          tile.top >= 0 && tile.bottom <= layout.height + 1,
          `Word clipped vertically: ${JSON.stringify(layout)}`,
        );
        assert.ok(
          tile.top >= layout.frame.top - 1 &&
            tile.bottom <= layout.frame.bottom + 1,
          'Word clipped by question frame',
        );
        assert.ok(tile.width > 2, 'Tile collapsed');
      }
    }
    return layout;
  };
  for (const [width, height] of [
    [960, 640],
    [1280, 800],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((id) => {
      location.hash = `/quiz/${id}/live`;
    }, fixture.quiz.id);
    await expect(page.locator('.live-opening')).toBeVisible();
    await expect(page.locator('.live-opening')).not.toContainText(
      fixture.quiz.name,
    );
    await expect(
      page.getByRole('img', { name: 'המומחה', exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(1200);
    if (width === 1280) await screenshot('opening-without-quiz-name.png');
    await page.keyboard.press('Enter');
    await expect(page.locator('.live-intro-video__media')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('.live-letter-board__word')).toHaveCount(5);
    await page.waitForTimeout(400);
    const layout = await checkWords();
    if (width === 960)
      assert.ok(
        new Set(layout.words.map((w) => Math.round(w[0].top))).size > 1,
        'Expected whole-word wrapping',
      );
    await screenshot(`sentence-${width}.png`);
    await page.keyboard.press('F1');
    await expect(
      page.locator('[data-answer-feedback="correct"]'),
    ).toBeVisible();
    await page.waitForTimeout(500);
    // The full answer is shown after a correct reply and stays in the frame.
    await checkWords();
    await screenshot(`sentence-correct-${width}.png`);
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'מילה ארוכה במיוחד' }),
    ).toBeVisible();
    await page.waitForTimeout(400);
    await checkWords();
    await screenshot(`long-word-${width}.png`);
    if (width === 1280) {
      await page.setViewportSize({ width: 960, height: 640 });
      await page.waitForTimeout(400);
      await checkWords();
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      await checkWords();
    }
    await page.keyboard.press('F1');
    await expect(
      page.locator('[data-answer-feedback="correct"]'),
    ).toBeVisible();
    await page.waitForTimeout(500);
    await checkWords();
    await page.keyboard.press('1');
    await expect(
      page.getByRole('heading', { name: 'מילה ארוכה במיוחד' }),
    ).toBeVisible();
    await page.keyboard.press('F2');
    await expect(page.locator('[data-answer-feedback="wrong"]')).toBeVisible();
    await page.waitForTimeout(500);
    await checkWords();
    if (width === 1280) await screenshot('long-word-wrong-1280.png');
    await page.evaluate(() => {
      location.hash = '/';
    });
    await expect(
      page.getByRole('button', { name: 'ייצוא גיבוי' }),
    ).toBeVisible();
  }
  console.log(
    'PASS: opening omits quiz name; words stay whole and within viewport at 960/1280/1920 widths, including success feedback and 44-character word',
  );
  // Long association answers stay large and whole; the decoration gives way.
  const longAnswers = [
    'הסכם השלום בין ישראל למצרים שנחתם בשנת 1979 בוושינגטון לאחר משא ומתן ממושך בקמפ דייוויד',
    'הכרזת העצמאות של מדינת ישראל במוזיאון תל אביב, שעות ספורות לפני סיום המנדט הבריטי',
    'מבצע אנטבה לשחרור החטופים באוגנדה בקיץ 1976, אלפי קילומטרים מגבולות הארץ',
  ];
  const longQuizId = await page.evaluate(async (longAnswers) => {
    const quiz = await window.api.quiz.create({
      name: 'תשובות ארוכות',
      timingMode: 'per_question',
    });
    const contestant = await window.api.contestant.create({
      quizId: quiz.id,
      name: 'מתמודד בדיקה',
      displayOrder: 1,
    });
    await window.api.question.create({
      quizId: quiz.id,
      contestantId: contestant.id,
      questionType: 'association_hints',
      questionText: 'אילו אירועים קשורים?',
      explanation: 'שלושת האירועים קשורים לתולדות מדינת ישראל.',
      points: 12,
      timeLimit: null,
      answers: [...longAnswers, 'שגויה אחת', 'שגויה שתיים'].map(
        (answerText, i) => ({
          answerText,
          imagePath: null,
          isCorrect: i < longAnswers.length,
          displayOrder: i + 1,
        }),
      ),
      hints: [],
      prerevealedPositions: [],
      shuffleAnswers: false,
    });
    return quiz.id;
  }, longAnswers);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate((id) => {
    location.hash = `/quiz/${id}/live`;
  }, longQuizId);
  await expect(page.locator('.live-opening')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.live-intro-video__media')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('פתיחת מתמודד')).toBeVisible();
  await page.keyboard.press('Enter');
  for (const [outcome, pick] of [
    ['wrong', 'שגויה אחת'],
    ['correct', 'מבצע אנטבה'],
  ]) {
    await page.getByRole('button', { name: new RegExp(pick) }).click();
    await page.keyboard.press('Enter');
    await expect(
      page.locator(`[data-answer-feedback="${outcome}"]`),
    ).toBeVisible();
    const revealed = page.locator('.live-feedback__answer-option');
    await expect(revealed).toHaveText(longAnswers);
    for (const [width, height, minimum] of [
      [960, 640, 18],
      [1920, 1080, 38],
      [1280, 720, 26],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(700);
      const layout = await revealed.evaluateAll((options) => {
        const frame = document
          .querySelector('.live-stage__question-frame')
          .getBoundingClientRect();
        const content = document.querySelector('.live-fitted-content__inner');
        const scale = Number(
          content.style.getPropertyValue('--content-scale') || 1,
        );
        return options.map((option) => {
          const rect = option.getBoundingClientRect();
          return {
            size: parseFloat(getComputedStyle(option).fontSize) * scale,
            inside:
              rect.top >= frame.top - 1 &&
              rect.bottom <= frame.bottom + 1 &&
              rect.left >= 0 &&
              rect.right <= innerWidth,
            whole:
              option.scrollWidth <= option.clientWidth + 1 &&
              option.scrollHeight <= option.clientHeight + 1,
          };
        });
      });
      for (const { size, inside, whole } of layout)
        assert.ok(
          size >= minimum && inside && whole,
          `Long answers at ${width}: ${JSON.stringify(layout)}`,
        );
    }
    await screenshot(`long-association-${outcome}-1280.png`);
    if (outcome === 'wrong') await page.keyboard.press('1');
  }
  console.log(
    'PASS: long association answers stay whole and readable at 960/1280/1920 widths',
  );
  assert.deepEqual(errors, [], 'Renderer exceptions');
  const database = new DatabaseSync(join(temporary, 'hamemuha.sqlite3'));
  try {
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(
      database.prepare('PRAGMA integrity_check').get().integrity_check,
      'ok',
    );
    assert.equal(
      database.prepare('SELECT COUNT(*) AS count FROM game_results').get()
        .count,
      0,
    );
  } finally {
    database.close();
  }
  console.log(
    'PASS: SQLite integrity, foreign keys, no partial result records, no renderer exceptions',
  );
} finally {
  if (app) await app.close();
  rmSync(temporary, { recursive: true, force: true });
}
