// filepath: test/unit-test/mocks/MockAdminRepository.ts
import { vi, MockedFunction } from 'vitest';
import { IAdminRepository } from '../../../src/repositories/interfaces/i-admin-repository.js';
import { RoleCreateDTO, RoleRetrievedDTO, AdminUserRetrievedDTO, UserRoleLinkDTO, UserRoleRetrievedDTO } from '../../../src/services/dto/admin-role-service.dto.js';
import { Users } from '#database/models-ts/users.js';

export class MockAdminRepository implements IAdminRepository {
  // --- Role Management ---
  createRole: MockedFunction<(data: RoleCreateDTO) => Promise<RoleRetrievedDTO>> = vi.fn();
  findAllRoles: MockedFunction<() => Promise<RoleRetrievedDTO[]>> = vi.fn();

  // --- User Management ---
  findAllUsersWithRoles: MockedFunction<() => Promise<AdminUserRetrievedDTO[]>> = vi.fn();
  findUserById: MockedFunction<(id: string) => Promise<AdminUserRetrievedDTO | null>> = vi.fn();
  getUsersByRoleId: MockedFunction<(roleId: number) => Promise<Users[]>> = vi.fn();

  // --- User-Role Management ---
  assignRoleToUser: MockedFunction<(link: UserRoleLinkDTO) => Promise<UserRoleRetrievedDTO>> = vi.fn();
  removeUserRole: MockedFunction<(userId: string, roleId: string) => Promise<boolean>> = vi.fn();

  /**
   * Static helper to create a fresh instance of the mock repository.
   * Beneficial for keeping tests isolated.
   */
  public static createMockInstance(): MockAdminRepository {
    return new MockAdminRepository();
  }

  /**
   * Helper to reset all mocks in the instance to their initial state.
   */
  public resetAllMocks(): void {
    this.createRole.mockReset();
    this.findAllRoles.mockReset();
    this.findAllUsersWithRoles.mockReset();
    this.findUserById.mockReset();
    this.assignRoleToUser.mockReset();
    this.removeUserRole.mockReset();
    this.getUsersByRoleId.mockReset();
  }
}
