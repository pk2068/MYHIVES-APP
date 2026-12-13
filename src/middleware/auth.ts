import { Request, Response, NextFunction } from 'express';
import { getAccessTokenBlacklistKey, verifyAccessToken } from '../utils/jwt.js';
import { CustomError } from './errorHandler.js';
import redisClient from '../utils/redis.js';
import { UserRepository } from '../repositories/implementations/user-repository.js';
import { UserService } from '../services/user-service.js';

const userService = new UserService(new UserRepository());

export const isAuthenticated = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      const error = new Error('No token provided or invalid token format.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      const error = new Error('No token provided or invalid token format.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    const isBlacklisted =
      (await redisClient.get(getAccessTokenBlacklistKey(token))) ||
      // Check the previous key format during rollout so already-revoked tokens stay revoked.
      (await redisClient.get(`blacklist_${token}`));
    if (isBlacklisted) {
      const error = new Error('This session has expired. Please log in again.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    let decoded: ReturnType<typeof verifyAccessToken>;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      const error = new Error('Invalid or expired access token.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    const user = await userService.findUserByIdWithRoles(decoded.userId);
    if (!user || user.is_active === false) {
      const error = new Error('User account is inactive or unavailable.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    // Roles are loaded from the database so role changes take effect immediately.
    req.currentUser = {
      id: user.user_id!,
      username: user.username,
      roles: user.roles?.join(',') || '',
    };

    next();
  } catch (error) {
    const err = error as CustomError;
    if (err.statusCode) {
      next(err);
      return;
    }
    // Database/Redis infrastructure failures should remain 5xx, not masquerade as bad credentials.
    next(error);
  }
};
