import { sequelizeInstance } from './connect.js';
import { up as initialSchemaUp } from './migrations/202612140001-initial-schema.js';
import { up as queenStatusCleanupUp } from './migrations/202612140002-canonical-queen-status.js';

interface MigrationContext {
  sequelize: typeof sequelizeInstance;
  transaction: import('sequelize').Transaction;
}
interface Migration {
  name: string;
  up: (context: MigrationContext) => Promise<void>;
}

const migrations: Migration[] = [
  { name: '202612140001-initial-schema', up: initialSchemaUp },
  { name: '202612140002-canonical-queen-status', up: queenStatusCleanupUp },
];

/**
 * Forward-only migration runner. Data-normalization migrations may be
 * irreversible; production recovery should use a verified database backup.
 */
export async function runMigrations(): Promise<void> {
  await sequelizeInstance.authenticate();
  await sequelizeInstance.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (
      name VARCHAR(255) PRIMARY KEY
    )
  `);

  const [rows] = await sequelizeInstance.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta"',
  );
  const applied = new Set(rows.map((row) => row.name));

  for (const migration of migrations) {
    if (applied.has(migration.name)) {
      console.log(`↪ Migration already applied: ${migration.name}`);
      continue;
    }

    await sequelizeInstance.transaction(async (transaction) => {
      await migration.up({ sequelize: sequelizeInstance, transaction });
      await sequelizeInstance.query(
        'INSERT INTO "SequelizeMeta" (name) VALUES (:name)',
        { replacements: { name: migration.name }, transaction },
      );
    });
    console.log(`✓ Migration applied: ${migration.name}`);
  }
}
