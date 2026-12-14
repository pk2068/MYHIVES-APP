import { Sequelize } from 'sequelize-typescript';
import { Dialect, QueryTypes } from 'sequelize';
import config from '#config/index.js';
import { Users } from '#database/models-ts/users.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hives } from '#database/models-ts/hives.js';
import { Roles } from '#database/models-ts/roles.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Queen_cell_statuses } from '#database/models-ts/queen-cell-statuses.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { Varroa_treatments } from '#database/models-ts/varroa-treatments.js';
import { associateModels } from '#database/models-ts/associations.js';


const DB_DIALECT = (process.env.DB_DIALECT || 'postgres') as Dialect;
const DB_HOST = process.env.DB_HOST as string;
const DB_PORT = parseInt(process.env.DB_PORT || '5432', 10);
const DB_USER = process.env.DB_USER as string;
const DB_PASSWORD = process.env.DB_PASSWORD as string;
const DB_NAME = process.env.DB_NAME as string;

if (!DB_DIALECT || !DB_HOST || !DB_USER || !DB_NAME) {
  throw new Error('Missing one or more required database environment variables.');
}

const sequelize = new Sequelize({
  database: config.nodeEnv === 'test' ? config.dbNameTest : config.dbName,
  username: DB_USER,
  password: DB_PASSWORD,
  host: DB_HOST,
  port: DB_PORT,
  dialect: DB_DIALECT,
  logging: false,
  models: [
    Users,
    Locations,
    Major_inspections,
    Hives,
    Roles,
    UserRoles,
    Colony_health_statuses,
    Queen_cell_statuses,
    Varroa_treatments,
    Queen_statuses,
    Hive_inspections,
  ],
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  dialectOptions: {
    useUTC: false,
  },
  timezone: '+00:00',
});

const REQUIRED_LATEST_MIGRATION = '202612140002-canonical-queen-status';

export const connectDB = async (): Promise<void> => {
  console.log('PostgreSQL connection trying.');
  await sequelize.authenticate();

  const [migrationRows] = await sequelize.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta" WHERE name = :name',
    { replacements: { name: REQUIRED_LATEST_MIGRATION } },
  );
  if (migrationRows.length === 0) {
    throw new Error(
      `Database migrations are missing or outdated. Run "npm run db:migrate" before starting the API. Required migration: ${REQUIRED_LATEST_MIGRATION}`,
    );
  }

  console.log(`✅ PostgreSQL connection and migration state verified. [${config.nodeEnv}]`);

  associateModels();

  // The API never creates or alters the schema. It refuses to start unless
  // the latest required migration has already been applied.
  const migrationTable = await sequelize.query<{ exists: boolean }>(
    `SELECT to_regclass('public."SequelizeMeta"') IS NOT NULL AS migration_table_exists`,
    { type: QueryTypes.SELECT },
  );
  if (!migrationTable[0]?.migration_table_exists) {
    throw new Error('Database migrations are missing. Run "npm run db:migrate" before starting the API.');
  }

  const requiredMigrations = [
    '202612140001-initial-schema',
    '202612140002-canonical-queen-status',
  ];
  const appliedMigrations = await sequelize.query<{ name: string }>(
    'SELECT name FROM "SequelizeMeta" WHERE name IN (:names)',
    {
      replacements: { names: requiredMigrations },
      type: QueryTypes.SELECT,
    },
  );
  const appliedMigrationNames = new Set(appliedMigrations.map(({ name }) => name));
  const missingMigrations = requiredMigrations.filter((name) => !appliedMigrationNames.has(name));

  if (missingMigrations.length > 0) {
    throw new Error(
      `Database migrations are not up to date (missing: ${missingMigrations.join(', ')}). Run "npm run db:migrate" before starting the API.`,
    );
  }

  // Lookup data and the initial administrator are separate explicit operations.
  console.log(`✅ PostgreSQL connection ready; required migrations are applied. [${config.nodeEnv}]`);
};

export { sequelize as sequelizeInstance };
