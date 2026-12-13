import { IUserRepository } from '../interfaces/i-user-repository.js';
import { Users } from '#database/models-ts/users.js';
import { Roles } from '#database/models-ts/roles.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { sequelizeInstance as database } from '#database/connect.js';
import { UserRetrievedDTO, UserUpdateDTO, UserCreationDTO } from '#services/dto/user-service.dto.js';
import { IUsersAttributes } from '#database/models-ts/users.js';

// 1. Define an internal type that extends your base attributes with the association
type UserWithRoles = IUsersAttributes & {
  roles_association?: { role_name: string }[];
};

export class UserRepository implements IUserRepository {
  private readonly db = database;

  async create(user: UserCreationDTO): Promise<UserRetrievedDTO> {
    const newUser = await Users.create(user);
    return newUser.toJSON() as UserRetrievedDTO;
  }

  async createWithDefaultRole(userData: UserCreationDTO, defaultRoleName = 'user'): Promise<UserRetrievedDTO> {
    // Managed transaction automatically commits if complete, or rolls back if an error occurs
    return await database.transaction(async (t) => {
      // 1. Create the base User record
      const createdUser = await Users.create(
        {
          username: userData.username,
          email: userData.email,
          password_hash: userData.password_hash,
          google_id: userData.google_id,
          is_active: true,
        },
        { transaction: t }
      );

      // 2. Fetch the default 'User' role ID
      const userRole = await Roles.findOne({
        where: { role_name: defaultRoleName },
        transaction: t,
      });

      if (!userRole) {
        throw new Error(`Default role '${defaultRoleName}' does not exist in the database.`);
      }

      // 3. Link User and Role in the UserRoles junction table
      await UserRoles.create(
        {
          user_id: createdUser.user_id!,
          role_id: userRole.role_id!,
        },
        { transaction: t }
      );

      return createdUser.toJSON() as UserRetrievedDTO;
    });
  }

  async readById(id: string): Promise<UserRetrievedDTO | null> {
    const user = await Users.findByPk(id);

    // console.log('UserRepository.readByID - found user:', user);
    // console.log('UserRepository.readByID - found user.toJSON():', user?.toJSON());
    // console.log('UserRepository.readByID - found user as UserRetrievedDTO:', user as UserRetrievedDTO);

    return user ? (user.toJSON() as UserRetrievedDTO) : null;
  }

  async readByEmail(email: string): Promise<UserRetrievedDTO | null> {
    const user = await Users.findOne({
      where: { email },
    });

    // console.log('UserRepository.readByEmail - found user:', user);
    // console.log('UserRepository.readByEmail - found user.toJSON():', user?.toJSON());
    // console.log('UserRepository.readByEmail - found user as UserRetrievedDTO:', user as UserRetrievedDTO);
    return user ? (user.toJSON() as UserRetrievedDTO) : null;
  }

  async readByGoogleId(googleId: string): Promise<UserRetrievedDTO | null> {
    const user = await Users.findOne({
      where: { google_id: googleId },
      include: [
        {
          model: Roles,
          as: 'roles_association', // Matches the alias in associations.ts
          attributes: ['role_name'], // Only get the names
          through: { attributes: [] }, // Exclude junction table data
        },
      ],
    });
    return user ? this.mapUserWithRoles(user) : null;
  }

  async findUserWithRolesById(id: string): Promise<UserRetrievedDTO | null> {
    const user = await Users.findByPk(id, {
      include: [
        {
          model: Roles,
          as: 'roles_association',
          attributes: ['role_name'],
          through: { attributes: [] },
        },
      ],
    });

    return user ? this.mapUserWithRoles(user) : null;
  }

  async findUserWithRoles(email: string): Promise<UserRetrievedDTO | null> {
    const user = await Users.findOne({
      where: { email },
      include: [
        {
          model: Roles,
          as: 'roles_association', // Matches the alias in associations.ts
          attributes: ['role_name'], // Only get the names
          through: { attributes: [] }, // Exclude junction table data
        },
      ],
    });

    // console.log('UserRepository.findUserWithRoles - found user.toJSON():', user?.toJSON());
    return user ? this.mapUserWithRoles(user) : null;
  }

  async readAll(): Promise<UserRetrievedDTO[]> {
    const allUsers = await Users.findAll();

    return allUsers.map((user) => user.toJSON() as UserRetrievedDTO);
  }

  async update(id: string, user: UserUpdateDTO): Promise<[number, UserRetrievedDTO[]]> {
    const transaction = await this.db.transaction();
    try {
      const [updatedCount, updatedUsers] = await Users.update(user, {
        where: { user_id: id },
        returning: true,
        transaction: transaction,
      });

      if (updatedCount > 1) {
        // Rollback if the count is unexpected (the actual fix would be to prevent this query from updating >1 in the first place,
        // but the rollback is the safety net).
        await transaction.rollback();
        throw new Error('Concurrency failure: More than one record updated.');
      }

      // COMMIT if successful
      await transaction.commit();

      return [updatedCount, updatedUsers.map((user) => user.toJSON() as UserRetrievedDTO)];
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  async delete(id: string): Promise<number> {
    const deletedCount = await Users.destroy({ where: { user_id: id } });
    return deletedCount;
  }

  //#region Private Methods
  private mapUserWithRoles(user: Users): UserRetrievedDTO {
    const userData = user.get({ plain: true }) as UserWithRoles;
    return {
      ...userData,
      roles: userData.roles_association?.map((r) => r.role_name) || [],
    } as UserRetrievedDTO;
  }
  //#endregion Private Methods
}
