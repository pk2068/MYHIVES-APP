import { sequelizeInstance } from '#database/connect.js'; // Import your Sequelize instance
import { seedAdminUser } from './admin-data.js';

const run = async () => {
  try {
    console.log('🔌 Connecting to the database...');
    await sequelizeInstance.authenticate();

    console.log('🌱 Running Admin Seeder...');
    await seedAdminUser();

    console.log('✅ Seeding completed successfully.');
    process.exit(0); // Exit process with success status code
  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    process.exit(1); // Exit process with failure status code
  } finally {
    await sequelizeInstance.close(); // Ensure connection pool is closed
  }
};

run();
