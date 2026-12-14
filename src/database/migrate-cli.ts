import { sequelizeInstance } from './connect.js';
import { runMigrations } from './migrate.js';

runMigrations()
  .catch((error: unknown) => {
    console.error('Database migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelizeInstance.close();
  });
