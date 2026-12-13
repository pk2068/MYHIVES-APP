// Import the interface and DTOs to ensure the mock signature is correct
//import { IUserRepository } from '../../../src/repositories/interfaces/IUserRepository.js';
import { IUserRepository } from '../../../src/repositories/interfaces/i-user-repository.js';
import { UserRetrievedDTO, UserCreationDTO, UserUpdateDTO } from '../../../src/services/dto/user-service.dto.js';
import { vi, MockedFunction } from 'vitest';

// Define the shape of a mock user for testing purposes
const mockUser: UserRetrievedDTO = {
  user_id: 'test-uuid-123',
  username: 'TestUser',
  email: 'test@example.com',
  password_hash: 'hashedPassword123',
  created_at: new Date(),
  updated_at: new Date(),
  roles: ['user'],
  google_id: 'test-google-id-456',
  is_active: true,
};

// Implement the interface with Jest mock functions
export class MockUserRepository implements IUserRepository {
  // Use vi.fn() for methods you want to track or control

  // readByEmail must return Promise<UserRetrievedDTO | null>
  readByEmail: MockedFunction<(email: string) => Promise<UserRetrievedDTO | null>> = vi.fn();

  readById: MockedFunction<(id: string) => Promise<UserRetrievedDTO | null>> = vi.fn();

  create: MockedFunction<(data: UserCreationDTO) => Promise<UserRetrievedDTO>> = vi.fn();

  createWithDefaultRole: MockedFunction<(data: UserCreationDTO, defaultRoleName?: string) => Promise<UserRetrievedDTO>> = vi.fn();

  readAll: MockedFunction<() => Promise<UserRetrievedDTO[]>> = vi.fn();

  update: MockedFunction<(id: string, data: UserUpdateDTO) => Promise<[number, UserRetrievedDTO[]]>> = vi.fn();

  delete: MockedFunction<(id: string) => Promise<number>> = vi.fn();

  findUserWithRoles: MockedFunction<(email: string) => Promise<UserRetrievedDTO | null>> = vi.fn();

  findUserWithRolesById: MockedFunction<(id: string) => Promise<UserRetrievedDTO | null>> = vi.fn();

  readByGoogleId: MockedFunction<(googleId: string) => Promise<UserRetrievedDTO | null>> = vi.fn();

  // Helper properties and methods for test setup
  public static mockUser = mockUser;
  public static mockUserId: string = mockUser.user_id as string;

  // Use a factory method to create an instance and set default behaviors (optional, but clean)
  public static createMockInstance(): MockUserRepository {
    const mockRepo = new MockUserRepository();

    // Default mock implementation: always resolve with the mock user
    mockRepo.readById.mockResolvedValue(MockUserRepository.mockUser);
    mockRepo.readByEmail.mockResolvedValue(null); // Default to not finding a user by email to allow creation tests
    mockRepo.create.mockImplementation((userData: UserCreationDTO) => Promise.resolve({ ...MockUserRepository.mockUser, ...userData, user_id: 'new-id-' + Math.random() }));
    mockRepo.createWithDefaultRole.mockImplementation((userData: UserCreationDTO) => Promise.resolve({ ...MockUserRepository.mockUser, ...userData, user_id: 'new-id-' + Math.random() }));
    mockRepo.update.mockResolvedValue([1, [MockUserRepository.mockUser]]);
    mockRepo.delete.mockResolvedValue(1);
    mockRepo.readAll.mockResolvedValue([MockUserRepository.mockUser]);
    mockRepo.findUserWithRoles.mockResolvedValue(MockUserRepository.mockUser);
    mockRepo.findUserWithRolesById.mockResolvedValue(MockUserRepository.mockUser);
    mockRepo.readByGoogleId.mockResolvedValue(MockUserRepository.mockUser);

    return mockRepo;
  }
}
