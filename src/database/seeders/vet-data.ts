import bcrypt from 'bcryptjs';
import { Users } from '../models-ts/users.js';
import { Roles } from '../models-ts/roles.js';
import { UserRoles } from '../models-ts/user-roles.js';
import { sequelizeInstance } from '#database/connect.js';
import { associateModels } from '#database/models-ts/associations.js';

export const seedVetUser = async () => {
  console.log('🌱 Checking for existing vet user and role...');
  try {
    // 1. Get credentials from environment variables (with fallback defaults)
    const adminEmail = process.env.INITIAL_VET_EMAIL || 'vet@beehive.com';
    const rawPassword = process.env.INITIAL_VET_PASSWORD || 'VetPassword123!';
    const vetUsername = process.env.INITIAL_VET_USERNAME || 'Veterinarian';

    // Never log credentials, even when running a local seeder.

    // 2. Ensure the canonical vet role exists
    let [vetRole] = await Roles.findOrCreate({
      where: { role_name: 'vet' },
      defaults: { role_name: 'vet', description: 'Veterinarian with global read-only access', is_active: true },
    });

    // 3. Reuse an existing vet account or create one.
    const existingVet = await Users.findOne({ where: { email: adminEmail } });
    const vetUser = existingVet ?? await Users.create({
      username: vetUsername,
      email: adminEmail,
      password_hash: await bcrypt.hash(rawPassword, 10),
      is_active: true,
    });

    // Always ensure the account has the canonical role, including older accounts
    // that may have been created while the role was named 'Vets2' or 'vets'.
    await UserRoles.findOrCreate({
      where: { user_id: vetUser.user_id!, role_id: vetRole.role_id! },
      defaults: { user_id: vetUser.user_id!, role_id: vetRole.role_id! },
    });

    console.log(`✅ Vet account is linked to the canonical vet role: ${adminEmail}`);
  } catch (error) {
    console.error('❌ Error seeding initial vet user:', error);
  }
};

// --- CLI EXECUTION RUNNER ---
// Runs automatically when the file is executed directly via ts-node
const run = async () => {
  console.log('🔌 Connecting to the database...');
  try {
    await sequelizeInstance.authenticate();
    associateModels();
    await seedVetUser();
    process.exit(0);
  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    process.exit(1);
  } finally {
    await sequelizeInstance.close();
    console.log('🔌 Database connection closed.');
  }
};

run();
