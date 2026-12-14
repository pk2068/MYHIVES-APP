import { sequelizeInstance } from './connect.js';
import { up as initialSchemaUp, down as initialSchemaDown } from './migrations/202612140001-initial-schema.js';

interface Migration {
  name: string;
  up: typeof initialSchemaUp;
  down: typeof initialSchemaDown;
}

const migrations: Migration[] = [
  {
    name: '202612140001-initial-schema',
    up: initialSchemaUp,
    down: initialSchemaDown,
  },
];

async function ensureMigrationTable(): Promise<void> {
  await sequelizeInstance.query(`
    CREATE TABLE IF NOT EXISTS "SequelizeMeta" (
      name VARCHAR(255) PRIMARY KEY
    )
  `);
}

async function run(): Promise<void> {
  const command = process.argv[2] ?? 'up';
  if (command !== 'up' && command !== 'down') {
    throw new Error('Usage: node dist/database/migrate.js [up|down]');
  }

  await sequelizeInstance.authenticate();
  await ensureMigrationTable();

  if (command === 'up') {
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
  } else {
    const [rows] = await sequelizeInstance.query<{ name: string }>(
      'SELECT name FROM "SequelizeMeta" ORDER BY name DESC LIMIT 1',
    );
    const latest = rows[0]?.name;
    if (!latest) {
      console.log('No migration to roll back.');
    } else {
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
  }
}

run()
  .catch((error: unknown) => {
    console.error('Database migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelizeInstance.close();
  });
