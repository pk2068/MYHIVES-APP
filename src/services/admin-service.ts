// filepath: src/services/admin-service.ts
import { Users } from '#database/models-ts/index.js';
import { IAdminRepository } from '../repositories/interfaces/i-admin-repository.js';
import { RoleCreateDTO, RoleRetrievedDTO, AdminUserRetrievedDTO, UserRoleLinkDTO, UserRoleRetrievedDTO, UserRetrievedDTO } from './dto/admin-role-service.dto.js';

export class AdminService {
  private readonly _adminRepository: IAdminRepository;

  constructor(adminRepository: IAdminRepository) {
    this._adminRepository = adminRepository;
  }

  // --- Role Management ---

  /**
   * Creates a new role in the system.
   */
  public async createRole(roleData: RoleCreateDTO): Promise<RoleRetrievedDTO> {
    // Business logic: check if role name is unique or perform validation here
    return await this._adminRepository.createRole(roleData);
  }

  /**
   * Retrieves all defined roles.
   */
  public async getAllRoles(): Promise<RoleRetrievedDTO[]> {
    return await this._adminRepository.findAllRoles();
  }

  // --- User Management ---

  /**
   * Retrieves all users along with their assigned roles.
   * This is typically used for the user management dashboard.
   */
  public async getUsersDashboardData(): Promise<AdminUserRetrievedDTO[]> {
    return await this._adminRepository.findAllUsersWithRoles();
  }

  /**
   *
   * @param id - user id
   * @returns the user with its associated roles
   */
  public async getUserDetails(id: string) {
    return await this._adminRepository.findUserById(id);
  }

  // --- User-Role Junction Management ---

  /**
   * Links a specific role to a user.
   */
  public async assignRoleToUser(assignmentData: UserRoleLinkDTO): Promise<UserRoleRetrievedDTO> {
    // Business logic: check if user exists or if role exists before assigning
    const data: UserRoleRetrievedDTO = await this._adminRepository.assignRoleToUser(assignmentData);
    return data;
  }

  /**
   * Removes a role from a user.
   */
  public async removeRoleFromUser(userId: string, roleId: string): Promise<boolean> {
    return await this._adminRepository.removeUserRole(userId, roleId);
  }

  /**
   * Retrieves all users that have a specific role assigned.
   * @param roleId - The ID of the role to filter users by.
   * @returns A list of users that have the specified role.
   */
  public async getUsersByRoleId(roleId: number): Promise<UserRetrievedDTO[]> {
    const users = await this._adminRepository.getUsersByRoleId(roleId);

    //const user : Users = {}

    // Map database entities to DTOs or plain objects if necessary
    const _users: UserRetrievedDTO[] = users.map((user) => {
      const plainUser = user.get({ plain: true });
      const { password_hash, ...userDTO } = plainUser;
      return userDTO;
    });

    return _users;
  }
}
