import { sequelizeInstance } from '../connect.js';
import { associateModels } from '../models-ts/associations.js';
import { seedInitialData } from './initial-data.js';

async function main(): Promise<void> {
  try {
    await sequelizeInstance.authenticate();
    associateModels();
    await seedInitialData();
  } finally {
    await sequelizeInstance.close();
  }
}

main().catch((error: unknown) => {
  console.error('Lookup seeding failed:', error);
  process.exitCode = 1;
});
