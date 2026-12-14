import { sequelizeInstance } from './connect.js';
import { runMigrations } from './migrate.js';

const command = process.argv[2] ?? 'up';
if (command !== 'up' && command !== 'down') {
  throw new Error('Usage: npm run db:migrate -- [up|down]');
}

runMigrations(command)
  .catch((error: unknown) => {
    console.error('Database migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await sequelizeInstance.close();
  });
