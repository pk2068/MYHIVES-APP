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

    console.log('Vet user credentials:', {
      email: adminEmail,
      username: vetUsername,
      password: rawPassword,
    });

    // 2. Ensure the "Vets" role exists
    let [vetRole] = await Roles.findOrCreate({
      where: { role_name: 'vet' },
      defaults: { role_name: 'vet', description: 'Veterinarian with global read-only access', is_active: true },
    });

    // 3. Check if the vet user already exists
    const existingVet = await Users.findOne({ where: { email: adminEmail } });

    if (existingVet) {
      console.log('ℹ️ Vet user already exists. Skipping seed.');
      return;
    }

    // 4. Hash the password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(rawPassword, saltRounds);

    // 5. Create the Admin User
    const newVet = await Users.create({
      username: adminUsername,
      email: adminEmail,
      password_hash: hashedPassword,
      is_active: true,
    });

    // 6. Associate User with Vets Role
    console.log('Associating vet user with Vets role...');
    await UserRoles.create({
      user_id: newVet.user_id!,
      role_id: vetRole.role_id!,
    });

    console.log(`✅ Default vet user successfully created: ${adminEmail}`);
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
