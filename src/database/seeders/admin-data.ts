import bcrypt from 'bcryptjs';
import { sequelizeInstance } from '../connect.js';
import { Users } from '../models-ts/users.js';
import { Roles } from '../models-ts/roles.js';
import { UserRoles } from '../models-ts/user-roles.js';

function getRequiredAdminConfig(): { email: string; username: string; password: string } {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const username = process.env.INITIAL_ADMIN_USERNAME?.trim();
  const password = process.env.INITIAL_ADMIN_PASSWORD;

  if (!email || !username || !password) {
    throw new Error(
      'Admin bootstrap requires INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_USERNAME and INITIAL_ADMIN_PASSWORD.',
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('INITIAL_ADMIN_EMAIL must be a valid email address.');
  }
  if (username.length < 3 || username.length > 255) {
    throw new Error('INITIAL_ADMIN_USERNAME must contain between 3 and 255 characters.');
  }
  if (password.length < 12) {
    throw new Error('INITIAL_ADMIN_PASSWORD must contain at least 12 characters.');
  }

  return { email, username, password };
}

/**
 * Explicit one-time bootstrap operation. It never uses a built-in password,
 * never silently promotes an existing account, and fails loudly on errors.
 */
export async function seedAdminUser(): Promise<void> {
  const { email, username, password } = getRequiredAdminConfig();

  await sequelizeInstance.transaction(async (transaction) => {
    const adminRole = await Roles.findOne({
      where: { role_name: 'admin', is_active: true },
      transaction,
    });
    if (!adminRole?.role_id) {
      throw new Error('The active admin role is missing. Run the lookup seeder first.');
    }

    const existingUser = await Users.findOne({ where: { email }, transaction });
    if (existingUser) {
      const existingAssignment = await UserRoles.findOne({
        where: { user_id: existingUser.user_id!, role_id: adminRole.role_id },
        transaction,
      });
      if (!existingAssignment) {
        throw new Error(
          'An account with INITIAL_ADMIN_EMAIL already exists but is not an administrator. Refusing to promote it automatically.',
        );
      }
      console.log('↪ Configured administrator already exists; no changes made.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await Users.create(
      {
        username,
        email,
        password_hash: passwordHash,
        is_active: true,
      },
      { transaction },
    );

    await UserRoles.create(
      { user_id: admin.user_id!, role_id: adminRole.role_id },
      { transaction },
    );
  });

  console.log(`✓ Initial administrator created: ${email}`);
}
