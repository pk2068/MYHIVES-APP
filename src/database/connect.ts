import { Sequelize } from 'sequelize-typescript';
import { Dialect } from 'sequelize'; // <-- Import Dialect
import config from '#config/index.js';
import { Users } from '#database/models-ts/users.js'; // To be created
import { Locations } from '#database/models-ts/locations.js'; // To be created
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hives } from '#database/models-ts/hives.js'; // To be created
import { Roles } from '#database/models-ts/roles.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Queen_cell_statuses } from '#database/models-ts/queen-cell-statuses.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { Varroa_treatments } from '#database/models-ts/varroa-treatments.js';
import { associateModels } from '#database/models-ts/associations.js';
import { setupDummyData } from '#database/seeders/dummy-data.js';
import { seedInitialData, seedRolesData } from '#database/seeders/initial-data.js';
import { seedAdminUser } from '#database/seeders/admin-data.js';

const DB_DIALECT = (process.env.DB_DIALECT || 'postgres') as Dialect;
const DB_HOST = process.env.DB_HOST as string;
const DB_PORT = parseInt(process.env.DB_PORT || '5432', 10);
const DB_USER = process.env.DB_USER as string;
const DB_PASSWORD = process.env.DB_PASSWORD as string;
const DB_NAME = process.env.DB_NAME as string;

// Ensure all required environment variables are present
if (!DB_DIALECT || !DB_HOST || !DB_USER || !DB_NAME) {
  console.error('Missing one or more database environment variables!');
  // Optionally, throw an error to stop the application from starting
  // throw new Error('Database configuration incomplete.');
}

// Construct the database connection string
const databaseUrl = `${DB_DIALECT}://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}`;

if (process.env.NODE_ENV === 'development') {
  console.log('Database connection string : ', databaseUrl);
}

// Initialize Sequelize with your database connection string<br>
const sequelize = new Sequelize({
  database: process.env.NODE_ENV === 'test' ? config.dbNameTest : config.dbName,
  username: DB_USER,
  password: DB_PASSWORD,
  host: DB_HOST,
  port: DB_PORT,
  dialect: DB_DIALECT,
  logging: false, // Enable logging to see SQL queries
  models: [Users, Locations, Major_inspections, Hives, Roles, UserRoles, Colony_health_statuses, Queen_cell_statuses, Varroa_treatments, Queen_statuses, Hive_inspections], // Add all models here
  pool: {
    max: 5,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
  // Required for proper PostgreSQL UUID handling
  dialectOptions: {
    useUTC: false,
  },
  timezone: '+00:00', // Set timezone to UTC for consistency
});

export const connectDB = async () => {
  try {
    console.log('PostgreSQL connection trying.');
    await sequelize.authenticate();
    console.log(`✅ PostgreSQL connection has been established successfully. [${config.nodeEnv}]`);

    // Set up associations between models
    associateModels();
    // Sync all models with the database.
    // In production, you'd typically use migrations (e.g., `sequelize-cli`)
    // `alter: true` is good for development but can cause data loss in production.
    if (config.nodeEnv === 'development') {
      console.log('Syncing database models (development mode)...');
      await sequelize.sync({ alter: true, force: true }); // Use { force: true } to drop and recreate tables
      // await sequelize.sync({ alter: false });
      console.log('✅Database models synchronized.');
      await seedInitialData();
      await seedAdminUser();
      //await setupDummyData(); // locations, hives
      console.log('✅ Dummy data setup completed.');
    } else if (config.nodeEnv === 'test') {
      await sequelize.sync();
      await seedRolesData();
      console.log('✅Database[Test] models synchronized.');
      await seedInitialData();
      // await seedAdminUser();
      // await setupDummyData();
      console.log('✅Database[Test] models filled with test data.');
    } else if (config.nodeEnv === 'production') {
      await sequelize.sync({ alter: true, force: true });
      console.log('✅Database[Production] models synchronized.');
      await seedInitialData();
      //await seedAdminUser();
      //await setupDummyData();
      console.log('✅Database[Production] models filled with initial data.');
    }
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    process.exit(1); // Exit process if database connection fails
  }
};

export { sequelize as sequelizeInstance };
//export const db = sequelize;
