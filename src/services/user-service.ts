//import { usersAttributes } from '../database/models-ts/users.js'; // Importing the type for user creation attributes
import { IUserRepository } from '../repositories/interfaces/i-user-repository.js'; // The contract
import { UserRetrievedDTO, UserCreationDTO, UserUpdateDTO } from './dto/user-service.dto.js'; // The data shapes
import { CustomError } from '../middleware/errorHandler.js';
import httpStatus from 'http-status';

// This class handles business logic (e.g., uniqueness check, error handling). No direct access to DB, just through repository.
export class UserService {
  private readonly _userRepository: IUserRepository;
  constructor(userRepository: IUserRepository) {
    this._userRepository = userRepository;
  }

  public async findUserByEmail(email: string): Promise<UserRetrievedDTO | null> {
    return this._userRepository.readByEmail(email);
  }

  public async findUserByEmailWithRoles(email: string): Promise<UserRetrievedDTO | null> {
    return this._userRepository.findUserWithRoles(email);
  }

  public async findUserByIdWithRoles(id: string): Promise<UserRetrievedDTO | null> {
    return this._userRepository.findUserWithRolesById(id);
  }

  public async findUserById(id: string): Promise<UserRetrievedDTO | null> {
    return this._userRepository.readById(id);
  }

  public async findUserByGoogleId(googleId: string): Promise<UserRetrievedDTO | null> {
    return this._userRepository.readByGoogleId(googleId);
  }

  public async handleGoogleUser(profile: { id: string; emails?: { value: string; verified: boolean }[]; displayName: string }): Promise<UserRetrievedDTO> {
    const email = profile.emails?.find((profileEmail) => profileEmail.verified)?.value?.trim().toLowerCase();
    if (!email) {
      const error = new Error('Google account did not provide a verified email address.') as CustomError;
      error.statusCode = httpStatus.UNAUTHORIZED;
      throw error;
    }

    let user = await this._userRepository.readByGoogleId(profile.id);
    if (user) {
      const userWithRoles = await this._userRepository.findUserWithRolesById(user.user_id!);
      if (!userWithRoles || userWithRoles.is_active === false) {
        const error = new Error('User account is inactive or unavailable.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }
      return userWithRoles;
    }

    user = await this._userRepository.readByEmail(email);
    if (user) {
      if (user.is_active === false) {
        const error = new Error('User account is inactive or unavailable.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      await this._userRepository.update(user.user_id!, { google_id: profile.id });
      const linkedUser = await this._userRepository.findUserWithRolesById(user.user_id!);
      if (!linkedUser || linkedUser.is_active === false) {
        const error = new Error('User account is inactive or unavailable.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }
      return linkedUser;
    }

    const createdUser = await this._userRepository.createWithDefaultRole({
      email,
      username: profile.displayName,
      google_id: profile.id,
      password_hash: '',
      is_active: true,
    }, 'user');

    const userWithRoles = await this._userRepository.findUserWithRolesById(createdUser.user_id!);
    if (!userWithRoles) throw new Error('Failed to load the newly created Google user.');
    return userWithRoles;
  }

  public async createUser(userData: UserCreationDTO): Promise<UserRetrievedDTO> {
    // Check if user already exists (Business Logic)
    const existingUser = await this._userRepository.readByEmail(userData.email);
    if (existingUser) {
      // Throw a specific error that the Controller/ErrorHandler can catch
      const error = new Error('User with this email already exists.') as CustomError;
      error.statusCode = httpStatus.CONFLICT; // 409
      throw error;
    }

    // Delegate the creation to the repository (Data Access)
    return this._userRepository.create(userData);
  }

  public async updateUser(id: string, userData: Partial<UserUpdateDTO>): Promise<UserRetrievedDTO> {
    // Check if user exists
    const existingUser = await this._userRepository.readById(id);
    if (!existingUser) {
      const error = new Error('User not found.') as CustomError;
      error.statusCode = httpStatus.NOT_FOUND; // 404
      throw error;
    }

    // Delegate the update to the repository (Data Access)
    const [updatedCount, updatedUsers] = await this._userRepository.update(id, userData);

    if (updatedCount > 1) {
      const error = new Error(`Failed to update user with ID ${id}.`) as CustomError;
      error.statusCode = httpStatus.INTERNAL_SERVER_ERROR;
      throw error;
    }
    if (updatedCount === 0) {
      const error = new Error(`User with ID ${id} not found.`) as CustomError;
      error.statusCode = httpStatus.NOT_FOUND;
      throw error;
    }

    return updatedUsers[0]; // decide for later if you want to return array or single object
  }

  async registerUser(dto: UserCreationDTO): Promise<UserRetrievedDTO> {
    // 1. Check if user already exists
    const existingUser = await this._userRepository.readByEmail(dto.email);
    if (existingUser) {
      throw new Error('User with this email already exists.');
    }

    // 2. Hash password

    // 3. Create user + default role inside repository
    const newUser = await this._userRepository.createWithDefaultRole(dto, 'user'); // Assuming 'user' is the default role name

    return newUser;
  }
}
