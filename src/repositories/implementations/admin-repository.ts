// filepath: src/repositories/implementations/admin-repository.ts
//import { Sequelize } from 'sequelize';
import { IAdminRepository } from '../interfaces/i-admin-repository.js';
import { Users } from '../../database/models-ts/users.js';
import { Roles } from '../../database/models-ts/roles.js';
import { UserRoles } from '../../database/models-ts/user-roles.js';
import { RoleCreateDTO, RoleRetrievedDTO, AdminUserRetrievedDTO, UserRoleLinkDTO, UserRoleRetrievedDTO, UserRetrievedDTO } from '../../services/dto/admin-role-service.dto.js';

export class AdminRepository implements IAdminRepository {
  // private readonly db: Sequelize;

  // constructor(db: Sequelize) {
  //   this.db = db;
  // }

  // --- Role Management ---

  async createRole(data: RoleCreateDTO): Promise<RoleRetrievedDTO> {
    const role = await Roles.create(data);
    return role.get({ plain: true }) as RoleRetrievedDTO;
  }

  async findAllRoles(): Promise<RoleRetrievedDTO[]> {
    const roles = await Roles.findAll();
    return roles.map((role) => role.get({ plain: true }) as RoleRetrievedDTO);
  }

  // --- User Management ---

  async findAllUsersWithRoles(): Promise<AdminUserRetrievedDTO[]> {
    const users = await Users.findAll({
      include: [
        {
          model: Roles,
          as: 'roles_association', // Must match the association name in your Users model
          through: { attributes: [] }, // Exclude junction table fields from the 'roles' array
        },
      ],
    });

    return users.map((user) => {
      // Use any here to handle the mismatch between model attributes and included associations
      const userData = user.get({ plain: true }) as UserRetrievedDTO & { roles_association?: RoleRetrievedDTO[] }; // as any;

      return {
        user_id: userData.user_id!,
        username: userData.username,
        email: userData.email,
        created_at: userData.created_at!,
        is_active: userData.is_active!,
        // Map the included Roles models to RoleRetrievedDTO
        roles: (userData.roles_association || []).map(
          (role: RoleRetrievedDTO): RoleRetrievedDTO => ({
            role_id: role.role_id,
            role_name: role.role_name,
            description: role.description,
            is_active: role.is_active,
          })
        ),
      };
    });
  }

  async findUserById(id: string): Promise<AdminUserRetrievedDTO | null> {
    const user = await Users.findByPk(id, {
      include: [
        {
          model: Roles,
          as: 'roles_association', // roles // Ensure this matches your model association alias
          through: { attributes: [] },
        },
      ],
    });

    if (!user) return null;

    const userData = user.get({ plain: true }) as UserRetrievedDTO & { roles_association?: RoleRetrievedDTO[] };

    return {
      user_id: userData.user_id,
      username: userData.username,
      email: userData.email,
      created_at: userData.created_at,
      is_active: userData.is_active,
      roles: (userData.roles_association || []).map((role: RoleRetrievedDTO) => ({
        role_id: role.role_id,
        role_name: role.role_name,
        description: role.description,
        is_active: role.is_active,
      })),
    };
  }

  // --- User-Role Management ---

  async assignRoleToUser(link: UserRoleLinkDTO): Promise<UserRoleRetrievedDTO> {
    // findOrCreate prevents duplicate entries if the user already has the role
    const [assignment] = await UserRoles.findOrCreate({
      where: {
        user_id: link.user_id,
        role_id: link.role_id,
      },
    });

    return assignment.get({ plain: true }) as UserRoleRetrievedDTO;
  }

  async removeUserRole(userId: string, roleId: string): Promise<boolean> {
    const deletedCount = await UserRoles.destroy({
      where: {
        user_id: userId,
        role_id: roleId,
      },
    });

    return deletedCount > 0;
  }

  public async getUsersByRoleId(roleId: number): Promise<Users[]> {
    return await Users.findAll({
      include: [
        {
          model: Roles,
          as: 'roles_association',
          where: { role_id: roleId }, // Filters users who have this specific role
          through: { attributes: [] }, // Excludes junction table fields from result if not needed
        },
      ],
    });
  }
}
