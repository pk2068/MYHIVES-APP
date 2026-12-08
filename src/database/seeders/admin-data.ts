import bcrypt from 'bcryptjs';
import { Users } from '../models-ts/users.js';
import { Roles } from '../models-ts/roles.js';
import { UserRoles } from '../models-ts/user-roles.js';

/**
 * creates a default admin user with credentials from environment variables or defaults if not set.
 * Also creates the Admin role if it doesn't exist and assigns the admin user to that role via UserRoles
 * @return Promise void
 */
export const seedAdminUser = async () => {
  try {
    // 1. Get credentials from environment variables (with fallback defaults)
    const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@beehive.com';
    const rawPassword = process.env.INITIAL_ADMIN_PASSWORD || 'AdminPassword123!';
    const adminUsername = process.env.INITIAL_ADMIN_USERNAME || 'SystemAdmin';

    // 2. Ensure the "Admin" role exists
    let [adminRole] = await Roles.findOrCreate({
      where: { role_name: 'admin' },
      defaults: { role_name: 'admin', description: 'System Administrator with full read-write access', is_active: true },
    });

    // 3. Check if the admin user already exists
    const existingAdmin = await Users.findOne({ where: { email: adminEmail } });

    if (existingAdmin) {
      console.log('ℹ️ Admin user already exists. Skipping seed.');
      return;
    }

    // 4. Hash the password
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(rawPassword, saltRounds);

    // 5. Create the Admin User
    const newAdmin = await Users.create({
      username: adminUsername,
      email: adminEmail,
      password_hash: hashedPassword,
      is_active: true,
    });
    const newAdminData = newAdmin.get({ plain: true });
    const adminRoleData = adminRole.get({ plain: true });

    // console.log('newAdmin:', newAdmin);
    // console.log('newAdminData:', newAdminData);
    console.log('adminRoleData:', adminRoleData);

    // 6. Associate User with Admin Role
    await UserRoles.create({
      user_id: newAdminData.user_id!,
      role_id: adminRole.role_id!,
    });

    console.log(`✅ Default admin user successfully created: ${adminEmail}`);
  } catch (error) {
    console.error('❌ Error seeding initial admin user:', error);
  }
};
