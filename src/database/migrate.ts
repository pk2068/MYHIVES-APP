import { QueryTypes } from 'sequelize';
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

const applicationTables = [
  'users',
  'roles',
  'user_roles',
  'locations',
  'hives',
  'major_inspections',
  'hive_inspections',
  'colony_health_statuses',
  'queen_statuses',
  'queen_cell_statuses',
  'varroa_treatments',
];

async function assertFreshDatabaseWhenNoMigrationHistory(appliedCount: number): Promise<void> {
  if (appliedCount > 0) return;

  const existingTables = await sequelizeInstance.query<{ table_name: string }>(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_type = 'BASE TABLE'
       AND table_name IN (:tableNames)`,
    {
      replacements: { tableNames: applicationTables },
      type: QueryTypes.SELECT,
    },
  );

  if (existingTables.length > 0) {
    const names = existingTables.map(({ table_name }) => table_name).sort().join(', ');
    throw new Error(
      `Refusing to apply the initial migration: application tables already exist without migration history (${names}). Back up the database and create a deliberate baseline, or use a new empty database.`,
    );
  }
}

/**
 * Applies pending migrations in order. Each migration and its history record
 * are committed atomically. Migrations are forward-only; schema rollback is
 * intentionally not provided because it can destroy application data.
 */
export async function runMigrations(): Promise<void> {
  await sequelizeInstance.authenticate();
  await sequelizeInstance.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (
      name VARCHAR(255) PRIMARY KEY
    )
  `);

  const appliedRows = await sequelizeInstance.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta"',
    { type: QueryTypes.SELECT },
  );
  const applied = new Set(appliedRows.map((row) => row.name));
  const knownMigrations = new Set(migrations.map((migration) => migration.name));
  const unknownMigrations = [...applied].filter((name) => !knownMigrations.has(name));

  if (unknownMigrations.length > 0) {
    throw new Error(
      `Database migration history contains migrations unknown to this code version: ${unknownMigrations.join(', ')}.`,
    );
  }

  for (let index = 0; index < applied.size; index += 1) {
    if (!applied.has(migrations[index]?.name ?? '')) {
      throw new Error('Database migration history is not sequential. Restore a verified backup or reconcile the migration history before continuing.');
    }
  }

  await assertFreshDatabaseWhenNoMigrationHistory(applied.size);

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
