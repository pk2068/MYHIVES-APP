import { Sequelize } from 'sequelize-typescript';
import { Dialect } from 'sequelize';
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
import { seedInitialData, seedRolesData } from '#database/seeders/initial-data.js';
import { seedAdminUser } from '#database/seeders/admin-data.js';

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

export const connectDB = async (): Promise<void> => {
  console.log('PostgreSQL connection trying.');
  await sequelize.authenticate();
  console.log(`✅ PostgreSQL connection established successfully. [${config.nodeEnv}]`);

  associateModels();

  if (config.nodeEnv === 'development') {
    // Create missing tables only. Do not drop/recreate tables or alter an existing
    // schema automatically; use a migration when the schema needs to change.
    await sequelize.sync();
    await seedInitialData();
    await seedAdminUser();
    console.log('✅ Development database is ready.');
    return;
  }

  if (config.nodeEnv === 'test') {
    // Test setup intentionally creates missing tables; individual test files
    // control their own test-data reset strategy.
    await sequelize.sync();
    await seedRolesData();
    await seedInitialData();
    console.log('✅ Test database is ready.');
    return;
  }

  if (config.nodeEnv === 'production') {
    // Production schema changes must be applied explicitly through migrations.
    // Never call Sequelize sync() here: it can modify or destroy production data.
    console.log('✅ Production database connection verified; schema left unchanged.');
  }
};

export { sequelize as sequelizeInstance };
