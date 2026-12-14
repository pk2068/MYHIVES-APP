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

export async function runMigrations(command: 'up' | 'down' = 'up'): Promise<void> {
  await sequelizeInstance.authenticate();
  await sequelizeInstance.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (
      name VARCHAR(255) PRIMARY KEY
    )
  `);

  if (command === 'up') {
    const [rows] = await sequelizeInstance.query<{ name: string }>('SELECT name FROM "SequelizeMeta"');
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
    return;
  }

  const [rows] = await sequelizeInstance.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1',
  );
  const latest = rows[0]?.name;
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
