import { QueryTypes } from 'sequelize';
import { sequelizeInstance } from './connect.js';
import { up as initialSchemaUp, down as initialSchemaDown } from './migrations/202612140001-initial-schema.js';
import { up as queenStatusCleanupUp, down as queenStatusCleanupDown } from './migrations/202612140002-canonical-queen-status.js';

interface MigrationContext {
  sequelize: typeof sequelizeInstance;
  transaction: import('sequelize').Transaction;
}
interface Migration {
  name: string;
  up: (context: MigrationContext) => Promise<void>;
  down: (context: MigrationContext) => Promise<void>;
}

const migrations: Migration[] = [
  { name: '202612140001-initial-schema', up: initialSchemaUp, down: initialSchemaDown },
  { name: '202612140002-canonical-queen-status', up: queenStatusCleanupUp, down: queenStatusCleanupDown },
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

export async function runMigrations(command: 'up' | 'down' = 'up'): Promise<void> {
  await sequelizeInstance.authenticate();
  await sequelizeInstance.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (
      name VARCHAR(255) PRIMARY KEY
    )
  `);

  if (command === 'up') {
    const appliedRows = await sequelizeInstance.query<{ name: string }>(
      'SELECT name FROM "SequelizeMeta"',
      { type: QueryTypes.SELECT },
    );
    const applied = new Set(appliedRows.map((row) => row.name));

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
    return;
  }

  const latestRows = await sequelizeInstance.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1',
    { type: QueryTypes.SELECT },
  );
  const latest = latestRows[0]?.name;
  if (!latest) {
    console.log('No migration to roll back.');
    return;
  }

  const migration = migrations.find((item) => item.name === latest);
  if (!migration) throw new Error(`Migration implementation not found: ${latest}`);

  await sequelizeInstance.transaction(async (transaction) => {
    await migration.down({ sequelize: sequelizeInstance, transaction });
    await sequelizeInstance.query(
      'DELETE FROM "SequelizeMeta" WHERE name = :name',
      { replacements: { name: latest }, transaction },
    );
  });
  console.log(`↶ Migration rolled back: ${latest}`);
}
