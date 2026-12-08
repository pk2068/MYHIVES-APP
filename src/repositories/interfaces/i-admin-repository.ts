import { RoleCreateDTO, RoleRetrievedDTO, AdminUserRetrievedDTO, UserRoleLinkDTO, UserRoleRetrievedDTO } from '#services/dto/admin-role-service.dto.js';
import { Users } from '#database/models-ts/users.js';

export interface IAdminRepository {
  // Role Management
  createRole(data: RoleCreateDTO): Promise<RoleRetrievedDTO>;
  findAllRoles(): Promise<RoleRetrievedDTO[]>;

  // User Management
  findAllUsersWithRoles(): Promise<AdminUserRetrievedDTO[]>;
  findUserById(id: string): Promise<AdminUserRetrievedDTO | null>;
  getUsersByRoleId(roleId: number): Promise<Users[]>;

  // User-Role Management (Composite Key logic)
  assignRoleToUser(link: UserRoleLinkDTO): Promise<UserRoleRetrievedDTO>;
  removeUserRole(userId: string, roleId: string): Promise<boolean>;
}
