import { QueryTypes } from 'sequelize';
import { sequelizeInstance } from './connect.js';
import { up as initialSchemaUp } from './migrations/202612140001-initial-schema.js';
import { up as queenStatusCleanupUp } from './migrations/202612140002-canonical-queen-status.js';
import { up as alignLegacySchemaUp } from './migrations/202612140003-align-legacy-schema.js';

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
  { name: '202612140003-align-legacy-schema', up: alignLegacySchemaUp },
];

const applicationTables = [
  'users', 'roles', 'user_roles', 'locations', 'hives', 'major_inspections',
  'hive_inspections', 'colony_health_statuses', 'queen_statuses',
  'queen_cell_statuses', 'varroa_treatments',
];

const requiredLegacyColumns: Record<string, string[]> = {
  users: ['user_id', 'username', 'email', 'is_active'],
  roles: ['role_id', 'role_name', 'is_active'],
  user_roles: ['user_id', 'role_id'],
  locations: ['location_id', 'user_id', 'name', 'notes', 'is_active'],
  hives: ['hive_id', 'location_id', 'hive_name', 'is_active'],
  major_inspections: ['major_inspection_id', 'location_id', 'inspection_date', 'general_notes'],
  hive_inspections: ['hive_inspection_id', 'major_inspection_id', 'hive_id', 'inspection_time', 'queen_status_id'],
  colony_health_statuses: ['status_id', 'status_name', 'is_active'],
  queen_statuses: ['status_id', 'status_name', 'is_active'],
  queen_cell_statuses: ['status_id', 'status_name', 'is_active'],
  varroa_treatments: ['treatment_id', 'treatment_name', 'is_active'],
};

async function baselineRecognizedLegacyDatabase(applied: Set<string>): Promise<void> {
  if (applied.size > 0) return;

  const existingTables = await sequelizeInstance.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       AND table_name IN (:tableNames)`,
    { replacements: { tableNames: applicationTables }, type: QueryTypes.SELECT },
  );

  if (existingTables.length === 0) return;

  const foundTables = new Set(existingTables.map(({ table_name }) => table_name));
  const missingTables = applicationTables.filter((name) => !foundTables.has(name));
  if (missingTables.length > 0 || foundTables.size !== applicationTables.length) {
    throw new Error(
      `Refusing to baseline an incomplete or unrecognized database. Missing application tables: ${missingTables.join(', ') || 'none'}.`,
    );
  }

  const columns = await sequelizeInstance.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name IN (:tableNames)`,
    { replacements: { tableNames: applicationTables }, type: QueryTypes.SELECT },
  );
  const actual = new Map<string, Set<string>>();
  for (const column of columns) {
    const tableColumns = actual.get(column.table_name) ?? new Set<string>();
    tableColumns.add(column.column_name);
    actual.set(column.table_name, tableColumns);
  }

  const mismatches = Object.entries(requiredLegacyColumns).flatMap(([table, required]) => {
    const present = actual.get(table) ?? new Set<string>();
    const missing = required.filter((column) => !present.has(column));
    return missing.length ? [`${table}(${missing.join(', ')})`] : [];
  });
  if (mismatches.length > 0) {
    throw new Error(
      `Refusing to baseline an unrecognized schema; required legacy columns are missing: ${mismatches.join('; ')}.`,
    );
  }

  // This is a deliberate baseline, not execution of the fresh-schema migration.
  // The next migrations perform the actual legacy data cleanup and schema alignment.
  await sequelizeInstance.transaction(async (transaction) => {
    await sequelizeInstance.query(
      'INSERT INTO "SequelizeMeta" (name) VALUES (:name)',
      { replacements: { name: migrations[0]!.name }, transaction },
    );
  });
  applied.add(migrations[0]!.name);
  console.log('✓ Recognized legacy MyHives schema; recorded initial-schema baseline.');
}

/**
 * Applies pending migrations in order. Each migration and its history record
 * are committed atomically. Migrations are forward-only; rollback is not
 * provided because it can destroy application data.
 */
export async function runMigrations(): Promise<void> {
  await sequelizeInstance.authenticate();
  await sequelizeInstance.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (name VARCHAR(255) PRIMARY KEY)
  `);

  const appliedRows = await sequelizeInstance.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta"',
    { type: QueryTypes.SELECT },
  );
  const applied = new Set(appliedRows.map(({ name }) => name));
  const known = new Set(migrations.map(({ name }) => name));
  const unknown = [...applied].filter((name) => !known.has(name));
  if (unknown.length > 0) {
    throw new Error(`Database migration history contains unknown migrations: ${unknown.join(', ')}.`);
  }

  for (let index = 0; index < applied.size; index += 1) {
    if (!applied.has(migrations[index]?.name ?? '')) {
      throw new Error('Database migration history is not sequential. Reconcile it before continuing.');
    }
  }

  await baselineRecognizedLegacyDatabase(applied);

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
