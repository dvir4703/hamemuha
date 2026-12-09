import { join } from 'node:path';

import Database from 'better-sqlite3';
import { app } from 'electron';

import initialMigration from './migrations/001_initial.sql?raw';
import prerevealedMigration from './migrations/002_prerevealed_positions.sql?raw';
import timingMigration from './migrations/003_timing_modes.sql?raw';
import multipleOptionsOralHintsMigration from './migrations/004_multiple_options_oral_hints.sql?raw';
import fiveSecondTimingMigration from './migrations/005_five_second_timing.sql?raw';
import questionInterludesMigration from './migrations/007_question_interludes.sql?raw';
import initialHintsMigration from './migrations/006_initial_hints.sql?raw';

type ExistingTable = {
  name: string;
};

export const DATABASE_FILENAME = 'hamemuha.sqlite3';

class DatabaseConnection {
  private connection: Database.Database | null = null;

  getConnection(): Database.Database {
    if (this.connection) {
      return this.connection;
    }

    if (!app.isReady()) {
      throw new Error(
        'The database can only be opened after Electron is ready.',
      );
    }

    const databasePath = join(app.getPath('userData'), DATABASE_FILENAME);
    const connection = new Database(databasePath);
    try {
      connection.pragma('foreign_keys = ON');

      const quizzesTable = connection
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'quizzes'",
        )
        .get() as ExistingTable | undefined;

      if (!quizzesTable) {
        connection.transaction(() => {
          connection.exec(initialMigration);
        })();
      }

      const questionColumns = connection.pragma(
        'table_info(questions)',
      ) as Array<{ name: string }>;
      if (
        !questionColumns.some(
          (column) => column.name === 'prerevealed_positions',
        )
      ) {
        connection.transaction(() => connection.exec(prerevealedMigration))();
      }

      const quizColumns = connection.pragma('table_info(quizzes)') as Array<{
        name: string;
      }>;
      if (!quizColumns.some((column) => column.name === 'timing_mode')) {
        connection.transaction(() => connection.exec(timingMigration))();
      }

      // This data migration is intentionally idempotent: new type-5 questions
      // have no answer rows, while legacy rows are normalized on first open.
      connection.transaction(() =>
        connection.exec(multipleOptionsOralHintsMigration),
      )();

      if (Number(connection.pragma('user_version', { simple: true })) < 5) {
        connection.pragma('foreign_keys = OFF');
        try {
          connection.transaction(() => {
            connection.exec(fiveSecondTimingMigration);
            if ((connection.pragma('foreign_key_check') as unknown[]).length)
              throw new Error('שגיאה בקשרי הנתונים בעת עדכון בסיס הנתונים.');
          })();
        } finally {
          connection.pragma('foreign_keys = ON');
        }
      }
      if (
        !questionColumns.some((column) => column.name === 'initial_hint_count')
      ) {
        connection.transaction(() => connection.exec(initialHintsMigration))();
      }
      if (
        !questionColumns.some((column) => column.name === 'before_media_path')
      ) {
        connection.transaction(() =>
          connection.exec(questionInterludesMigration),
        )();
      }
      this.connection = connection;
      return connection;
    } catch (error) {
      connection.close();
      throw error;
    }
  }

  close(): void {
    this.connection?.close();
    this.connection = null;
  }
}

export const databaseConnection = new DatabaseConnection();

export function getDatabase(): Database.Database {
  return databaseConnection.getConnection();
}

export default databaseConnection;
