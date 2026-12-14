import { sequelizeInstance } from '../connect.js';
import { associateModels } from '../models-ts/associations.js';
import { seedAdminUser } from './admin-data.js';

async function main(): Promise<void> {
  try {
    await sequelizeInstance.authenticate();
    associateModels();
    await seedAdminUser();
  } finally {
    await sequelizeInstance.close();
  }
}

main().catch((error: unknown) => {
  console.error('Administrator bootstrap failed:', error);
  process.exitCode = 1;
});
