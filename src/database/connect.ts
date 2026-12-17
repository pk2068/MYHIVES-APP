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

if (!DB_DIALECT || !DB_HOST || !DB_USER) {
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
  pool: { max: 5, min: 0, acquire: 30000, idle: 10000 },
  dialectOptions: { useUTC: false },
  timezone: '+00:00',
});

/**
 * The application does not create, alter, or migrate database structures.
 * It only connects when the canonical PostgreSQL schema is already present.
 */
const requiredColumns: Record<string, string[]> = {
  users: ['user_id', 'username', 'email', 'is_active'],
  roles: ['role_id', 'role_name', 'is_active'],
  user_roles: ['user_id', 'role_id'],
  colony_health_statuses: ['status_id', 'status_name', 'is_active'],
  queen_statuses: ['status_id', 'status_name', 'is_active'],
  queen_cell_statuses: ['status_id', 'status_name', 'is_active'],
  varroa_treatments: ['treatment_id', 'treatment_name', 'is_active'],
  locations: ['location_id', 'user_id', 'name', 'is_active'],
  hives: ['hive_id', 'location_id', 'hive_name', 'is_active', 'deactivated_by_location'],
  major_inspections: ['major_inspection_id', 'location_id', 'inspection_date'],
  hive_inspections: ['hive_inspection_id', 'major_inspection_id', 'hive_id', 'inspection_time', 'colony_health_status_id', 'queen_status_id'],
};

async function verifyCanonicalSchema(): Promise<void> {
  const tableNames = Object.keys(requiredColumns);
  const rows = await sequelize.query<{ table_name: string; column_name: string; data_type: string; is_nullable: string }>(
    `SELECT table_name, column_name, data_type, is_nullable
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name IN (:tableNames)`,
    { replacements: { tableNames }, type: QueryTypes.SELECT },
  );

  const actual = new Map<string, Set<string>>();
  for (const row of rows) {
    const columns = actual.get(row.table_name) ?? new Set<string>();
    columns.add(row.column_name);
    actual.set(row.table_name, columns);
  }

  const missing = Object.entries(requiredColumns).flatMap(([table, columns]) => {
    const actualColumns = actual.get(table);
    if (!actualColumns) return [`table public.${table}`];
    return columns
      .filter((column) => !actualColumns.has(column))
      .map((column) => `public.${table}.${column}`);
  });

  if (missing.length > 0) {
    throw new Error(
      `Database schema is missing required canonical objects: ${missing.join(', ')}. ` +
      'Create the database from myhives_db_schema.sql before starting the API.',
    );
  }

  const locationDeactivationColumn = rows.find(
    ({ table_name, column_name }) =>
      table_name === 'hives' && column_name === 'deactivated_by_location',
  );
  if (
    !locationDeactivationColumn ||
    locationDeactivationColumn.data_type !== 'boolean' ||
    locationDeactivationColumn.is_nullable !== 'NO'
  ) {
    throw new Error(
      'Database schema is incompatible: hives.deactivated_by_location must be BOOLEAN NOT NULL. ' +
      'Create the database from myhives_db_schema.sql before starting the API.',
    );
  }
}

export const connectDB = async (): Promise<void> => {
  console.log('PostgreSQL connection trying.');
  await sequelize.authenticate();
  await verifyCanonicalSchema();
  associateModels();
  console.log(`✅ PostgreSQL connection and canonical schema verified. [${config.nodeEnv}]`);
};

export { sequelize as sequelizeInstance };
