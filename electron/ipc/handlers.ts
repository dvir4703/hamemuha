import { dialog, ipcMain } from 'electron';
import {
  assertBackupIdle,
  exportBackup,
  importBackup,
} from '../services/backup.service';

import {
  createContestant,
  deleteContestant,
  duplicateContestant,
  getContestantsByQuizId,
  updateContestant,
} from '../database/dal/contestants';
import {
  createQuiz,
  deleteQuiz,
  duplicateQuiz,
  getAllQuizzes,
  getQuizById,
  searchQuizzes,
  updateQuiz,
} from '../database/dal/quizzes';
import {
  createQuestion,
  deleteQuestion,
  duplicateQuestion,
  getQuestionById,
  getQuestionsByQuizId,
  reorderQuestions,
  updateQuestion,
} from '../database/dal/questions';
import { getGameResultById, saveGameResult } from '../database/dal/results';
import {
  getImageDataUrl,
  getImageUrl,
  getMediaUrl,
  saveImage,
  saveMedia,
} from '../services/file.service';

function requirePositiveId(id: number): number {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('המזהה שנשלח אינו תקין.');
  }

  return id;
}

export function registerIpcHandlers(): void {
  const handle: typeof ipcMain.handle = (channel, listener) => {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      assertBackupIdle();
      return listener(event, ...args);
    });
  };
  ipcMain.handle('backup:export', exportBackup);
  ipcMain.handle('backup:import', importBackup);
  handle('quiz:getAll', () => getAllQuizzes());
  handle('quiz:getById', (_event, id: number) =>
    getQuizById(requirePositiveId(id)),
  );
  handle('quiz:create', (_event, data) => createQuiz(data));
  handle('quiz:update', (_event, id: number, data) =>
    updateQuiz(requirePositiveId(id), data),
  );
  handle('quiz:delete', (_event, id: number) =>
    deleteQuiz(requirePositiveId(id)),
  );
  handle('quiz:duplicate', (_event, id: number) =>
    duplicateQuiz(requirePositiveId(id)),
  );
  handle('quiz:search', (_event, query: string) => searchQuizzes(query));

  handle('contestant:getByQuizId', (_event, quizId: number) =>
    getContestantsByQuizId(requirePositiveId(quizId)),
  );
  handle('contestant:create', (_event, data) => createContestant(data));
  handle('contestant:update', (_event, id: number, data) =>
    updateContestant(requirePositiveId(id), data),
  );
  handle('contestant:delete', (_event, id: number) =>
    deleteContestant(requirePositiveId(id)),
  );
  handle('contestant:duplicate', (_event, id: number) =>
    duplicateContestant(requirePositiveId(id)),
  );

  handle('question:getByQuizId', (_event, quizId: number) =>
    getQuestionsByQuizId(requirePositiveId(quizId)),
  );
  handle('question:getById', (_event, id: number) =>
    getQuestionById(requirePositiveId(id)),
  );
  handle('question:create', (_event, data) => createQuestion(data));
  handle('question:update', (_event, id: number, data) =>
    updateQuestion(requirePositiveId(id), data),
  );
  handle('question:delete', (_event, id: number) =>
    deleteQuestion(requirePositiveId(id)),
  );
  handle(
    'question:reorder',
    (_event, contestantId: number, orderedIds: number[]) =>
      reorderQuestions(requirePositiveId(contestantId), orderedIds),
  );
  handle(
    'question:duplicate',
    (_event, id: number, targetContestantId?: number) =>
      duplicateQuestion(
        requirePositiveId(id),
        targetContestantId === undefined
          ? undefined
          : requirePositiveId(targetContestantId),
      ),
  );

  handle('result:saveGameResult', (_event, data) => saveGameResult(data));
  handle(
    'file:selectAndSaveMedia',
    async (_event, category: string, visualOnly = false) => {
      const result = await dialog.showOpenDialog({
        title: visualOnly ? 'בחירת תמונה או סרטון' : 'בחירת מדיה לשאלה',
        properties: ['openFile'],
        filters: [
          {
            name: 'מדיה נתמכת',
            extensions: visualOnly
              ? ['png', 'jpg', 'jpeg', 'mp4']
              : ['png', 'jpg', 'jpeg', 'mp4', 'mp3'],
          },
          { name: 'וידאו', extensions: ['mp4'] },
          ...(visualOnly ? [] : [{ name: 'אודיו', extensions: ['mp3'] }]),
          { name: 'תמונות', extensions: ['png', 'jpg', 'jpeg'] },
        ],
      });

      assertBackupIdle();
      if (result.canceled || !result.filePaths[0]) return null;
      return saveMedia(result.filePaths[0], category);
    },
  );
  handle('result:getById', (_event, id: number) =>
    getGameResultById(requirePositiveId(id)),
  );

  handle('file:selectAndSaveImage', async (_event, category: string) => {
    const result = await dialog.showOpenDialog({
      title: 'בחירת תמונה',
      properties: ['openFile'],
      filters: [
        {
          name: 'תמונות',
          extensions: ['png', 'jpg', 'jpeg'],
        },
      ],
    });

    assertBackupIdle();
    if (result.canceled || !result.filePaths[0]) {
      return null;
    }

    return saveImage(result.filePaths[0], category);
  });
  handle('file:getImageUrl', (_event, relativePath: string) =>
    getImageUrl(relativePath),
  );
  handle('file:getMediaUrl', (_event, relativePath: string) =>
    getMediaUrl(relativePath),
  );
  handle('file:getImageDataUrl', (_event, relativePath: string) =>
    getImageDataUrl(relativePath),
  );
}
