import bcrypt from 'bcryptjs';
import { sequelizeInstance } from '../connect.js';
import { Users } from '../models-ts/users.js';
import { Roles } from '../models-ts/roles.js';
import { UserRoles } from '../models-ts/user-roles.js';
import { associateModels } from '../models-ts/associations.js';

function getRequiredVetConfig(): { email: string; username: string; password: string } {
  const email = process.env.INITIAL_VET_EMAIL?.trim().toLowerCase();
  const username = process.env.INITIAL_VET_USERNAME?.trim();
  const password = process.env.INITIAL_VET_PASSWORD;

  if (!email || !username || !password) {
    throw new Error(
      'Vet bootstrap requires INITIAL_VET_EMAIL, INITIAL_VET_USERNAME and INITIAL_VET_PASSWORD.',
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('INITIAL_VET_EMAIL must be a valid email address.');
  }
  if (username.length < 3 || username.length > 255) {
    throw new Error('INITIAL_VET_USERNAME must contain between 3 and 255 characters.');
  }
  if (password.length < 12) {
    throw new Error('INITIAL_VET_PASSWORD must contain at least 12 characters.');
  }

  return { email, username, password };
}

/**
 * Explicit vet-account bootstrap. The canonical vet role must already exist.
 * Existing non-vet accounts are never silently promoted.
 */
export async function seedVetUser(): Promise<void> {
  const { email, username, password } = getRequiredVetConfig();

  await sequelizeInstance.transaction(async (transaction) => {
    const vetRole = await Roles.findOne({
      where: { role_name: 'vet', is_active: true },
      transaction,
    });
    if (!vetRole?.role_id) {
      throw new Error('The active vet role is missing. Run the lookup seeder first.');
    }

    const existingUser = await Users.findOne({ where: { email }, transaction });
    if (existingUser) {
      const existingAssignment = await UserRoles.findOne({
        where: { user_id: existingUser.user_id!, role_id: vetRole.role_id },
        transaction,
      });
      if (!existingAssignment) {
        throw new Error(
          'An account with INITIAL_VET_EMAIL already exists but is not a vet. Refusing to promote it automatically.',
        );
      }
      console.log('↪ Configured vet account already exists; no changes made.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const vet = await Users.create(
      { username, email, password_hash: passwordHash, is_active: true },
      { transaction },
    );
    await UserRoles.create(
      { user_id: vet.user_id!, role_id: vetRole.role_id },
      { transaction },
    );
  });

  console.log(`✓ Initial vet account created: ${email}`);
}

async function main(): Promise<void> {
  try {
    await sequelizeInstance.authenticate();
    associateModels();
    await seedVetUser();
  } finally {
    await sequelizeInstance.close();
  }
}

main().catch((error: unknown) => {
  console.error('Vet bootstrap failed:', error);
  process.exitCode = 1;
});
