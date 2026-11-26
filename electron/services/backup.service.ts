import {
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { crc32 } from 'node:zlib';
import archiver from 'archiver';
import Database from 'better-sqlite3';
import { app, BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron';
import yauzl from 'yauzl';

import {
  databaseConnection,
  getDatabase,
  DATABASE_FILENAME,
} from '../database/connection';

const roots = [DATABASE_FILENAME, 'images', 'media'];
let busy = false;

export function assertBackupIdle(): void {
  if (busy) throw new Error('מתבצע גיבוי או שחזור. יש להמתין לסיום הפעולה.');
}

async function exclusively<T>(
  event: IpcMainInvokeEvent,
  operation: (window: BrowserWindow) => Promise<T>,
): Promise<T> {
  assertBackupIdle();
  const window = BrowserWindow.fromWebContents(event.sender);
  const route =
    new URL(event.sender.getURL()).hash.slice(1).split('?')[0] || '/';
  if (!window || route !== '/') {
    throw new Error('גיבוי ושחזור זמינים ממסך הבית בלבד.');
  }
  busy = true;
  try {
    return await operation(window);
  } finally {
    busy = false;
  }
}

async function addDirectory(
  archive: archiver.Archiver,
  storage: string,
  relative: string,
): Promise<void> {
  archive.append('', { name: `${relative}/` });
  const directory = join(storage, relative);
  if (!existsSync(directory)) return;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = `${relative}/${entry.name}`;
    if (entry.isDirectory()) await addDirectory(archive, storage, name);
    else if (entry.isFile()) archive.file(join(storage, name), { name });
    else throw new Error('תיקיית המדיה מכילה קישור או קובץ לא נתמך.');
  }
}

export function exportBackup(
  event: IpcMainInvokeEvent,
): Promise<string | null> {
  return exclusively(event, async (window) => {
    const date = new Date();
    const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const result = await dialog.showSaveDialog(window, {
      title: 'ייצוא גיבוי',
      defaultPath: `גיבוי-החידון-והחוויה-${stamp}.zip`,
      filters: [{ name: 'גיבוי ZIP', extensions: ['zip'] }],
    });
    if (result.canceled || !result.filePath) return null;
    const storage = app.getPath('userData');
    const destination = resolve(result.filePath);
    if (
      destination === resolve(storage) ||
      destination.startsWith(`${resolve(storage)}${sep}`)
    ) {
      throw new Error('יש לשמור את הגיבוי מחוץ לתיקיית נתוני האפליקציה.');
    }
    const temporary = mkdtempSync(
      join(dirname(destination), '.hamemuha-export-'),
    );
    try {
      // SQLite's backup API creates a consistent snapshot, including committed WAL pages.
      await getDatabase().backup(join(temporary, DATABASE_FILENAME));
      const archive = archiver('zip', { zlib: { level: 6 } });
      archive.on('warning', (error) => archive.destroy(error));
      const writing = pipeline(
        archive,
        createWriteStream(join(temporary, 'backup.zip')),
      );
      // Attach a rejection handler before asynchronous directory traversal.
      void writing.catch(() => undefined);
      try {
        archive.file(join(temporary, DATABASE_FILENAME), {
          name: DATABASE_FILENAME,
        });
        await addDirectory(archive, storage, 'images');
        await addDirectory(archive, storage, 'media');
        await archive.finalize();
        await writing;
      } catch (error) {
        archive.destroy();
        await writing.catch(() => undefined);
        throw error;
      }
      renameSync(join(temporary, 'backup.zip'), destination);
      return destination;
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  });
}

async function extractBackup(source: string, target: string): Promise<void> {
  const zip = await new Promise<yauzl.ZipFile>((resolveZip, reject) => {
    yauzl.open(
      source,
      { lazyEntries: true, strictFileNames: true },
      (error, file) => {
        if (error || !file) reject(error ?? new Error('קובץ ZIP לא תקין.'));
        else resolveZip(file);
      },
    );
  });
  const seen = new Set<string>();
  let totalSize = 0;
  try {
    await new Promise<void>((done, reject) => {
      zip.on('error', reject);
      zip.on('end', done);
      zip.on('entry', (entry: yauzl.Entry) => {
        void (async () => {
          const name = entry.fileName;
          const parts = name.replace(/\/$/, '').split('/');
          const type = (entry.externalFileAttributes >>> 16) & 0o170000;
          totalSize += entry.uncompressedSize;
          if (
            !roots.includes(parts[0]) ||
            (parts[0] === DATABASE_FILENAME &&
              (parts.length !== 1 || name.endsWith('/'))) ||
            (parts[0] !== DATABASE_FILENAME &&
              parts.length === 1 &&
              !name.endsWith('/')) ||
            parts.some(
              (part) =>
                !part ||
                part === '.' ||
                part === '..' ||
                /[\\:]/.test(part) ||
                [...part].some((char) => char.charCodeAt(0) < 32) ||
                /[. ]$/.test(part),
            ) ||
            (type !== 0 && type !== 0o100000 && type !== 0o040000) ||
            entry.isEncrypted() ||
            seen.has(name.toLowerCase()) ||
            seen.size >= 100000 ||
            totalSize > 100 * 1024 ** 3
          )
            throw new Error('הגיבוי מכיל נתיב, גודל או סוג קובץ שאינו מורשה.');
          seen.add(name.toLowerCase());
          const destination = join(target, ...parts);
          if (name.endsWith('/')) await mkdir(destination, { recursive: true });
          else {
            await mkdir(dirname(destination), { recursive: true });
            const input = await new Promise<NodeJS.ReadableStream>(
              (resolveStream, rejectStream) => {
                zip.openReadStream(entry, (error, stream) => {
                  if (error || !stream)
                    rejectStream(
                      error ?? new Error('לא ניתן לקרוא קובץ מהגיבוי.'),
                    );
                  else resolveStream(stream);
                });
              },
            );
            let checksum = 0;
            const verify = new Transform({
              transform(chunk: Buffer, _encoding, callback) {
                checksum = crc32(chunk, checksum);
                callback(null, chunk);
              },
              flush(callback) {
                callback(
                  checksum === entry.crc32
                    ? null
                    : new Error('קובץ בגיבוי פגום (CRC).'),
                );
              },
            });
            await pipeline(
              input,
              verify,
              createWriteStream(destination, { flags: 'wx' }),
            );
          }
          zip.readEntry();
        })().catch(reject);
      });
      zip.readEntry();
    });
  } finally {
    zip.close();
  }
  if (!existsSync(join(target, DATABASE_FILENAME))) {
    throw new Error(`הגיבוי אינו מכיל את קובץ הנתונים ${DATABASE_FILENAME}.`);
  }
  const database = new Database(join(target, DATABASE_FILENAME), {
    readonly: true,
    fileMustExist: true,
  });
  try {
    if (
      database.pragma('integrity_check', { simple: true }) !== 'ok' ||
      (database.pragma('foreign_key_check') as unknown[]).length
    ) {
      throw new Error('בסיס הנתונים בגיבוי פגום.');
    }
    // Reject unrelated SQLite databases before touching any current data.
    for (const table of [
      'quizzes',
      'contestants',
      'questions',
      'answers',
      'hints',
      'game_results',
      'contestant_results',
    ]) {
      database.prepare(`SELECT id FROM ${table} LIMIT 1`).all();
    }
  } finally {
    database.close();
  }
  for (const root of ['images', 'media'])
    mkdirSync(join(target, root), { recursive: true });
}

export function importBackup(event: IpcMainInvokeEvent): Promise<boolean> {
  return exclusively(event, async (window) => {
    const result = await dialog.showOpenDialog(window, {
      title: 'ייבוא גיבוי',
      properties: ['openFile'],
      filters: [{ name: 'גיבוי ZIP', extensions: ['zip'] }],
    });
    if (result.canceled || !result.filePaths[0]) return false;
    const storage = app.getPath('userData');
    const temporary = mkdtempSync(join(storage, '.restore-'));
    const staged = join(temporary, 'staged');
    const previous = join(temporary, 'previous');
    mkdirSync(staged);
    mkdirSync(previous);
    let preserveRecovery = false;
    try {
      await extractBackup(result.filePaths[0], staged);
      const confirmation = await dialog.showMessageBox(window, {
        type: 'warning',
        title: 'שחזור גיבוי',
        message:
          'שחזור גיבוי יחליף את כל הנתונים הקיימים (חידונים, שאלות, מדיה). לא ניתן לבטל פעולה זו. להמשיך?',
        buttons: ['ביטול', 'שחזור גיבוי'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (confirmation.response !== 1) return false;
      const checkpoint = getDatabase().pragma(
        'wal_checkpoint(TRUNCATE)',
      ) as Array<{ busy: number }>;
      if (checkpoint.some((row) => row.busy))
        throw new Error('בסיס הנתונים בשימוש. נסו שוב.');
      databaseConnection.close();
      const moved: string[] = [];
      const installed: string[] = [];
      try {
        for (const root of [
          ...roots,
          `${DATABASE_FILENAME}-wal`,
          `${DATABASE_FILENAME}-shm`,
          `${DATABASE_FILENAME}-journal`,
        ]) {
          if (existsSync(join(storage, root))) {
            renameSync(join(storage, root), join(previous, root));
            moved.push(root);
          }
        }
        for (const root of roots) {
          renameSync(join(staged, root), join(storage, root));
          installed.push(root);
        }
        getDatabase(); // Reopen and apply migrations; failure rolls back both DB and media.
      } catch (error) {
        databaseConnection.close();
        try {
          for (const root of [
            ...installed,
            ...(installed.includes(DATABASE_FILENAME)
              ? [
                  `${DATABASE_FILENAME}-wal`,
                  `${DATABASE_FILENAME}-shm`,
                  `${DATABASE_FILENAME}-journal`,
                ]
              : []),
          ]) {
            rmSync(join(storage, root), { recursive: true, force: true });
          }
          for (const root of moved)
            renameSync(join(previous, root), join(storage, root));
          getDatabase();
        } catch {
          preserveRecovery = true;
          throw new Error(
            `השחזור נכשל. עותק הנתונים המקוריים נשמר לשחזור ידני בתיקייה: ${previous}`,
          );
        }
        throw error;
      }
      return true;
    } catch (error) {
      throw new Error(
        `לא ניתן לשחזר את הגיבוי: ${error instanceof Error ? error.message : 'קובץ לא תקין'}`,
      );
    } finally {
      if (!preserveRecovery)
        await rm(temporary, { recursive: true, force: true });
    }
  });
}
