import { Request, Response, NextFunction } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  generateRefreshToken,
  generateAccessToken,
  getAccessTokenBlacklistKey,
  verifyAccessToken,
  verifyRefreshToken,
  calculateTokenExpiry,
} from '#utils/jwt.js';
import { getSecondsFromConfig } from '#utils/time-utils.js';
import { CustomError } from '#middleware/errorHandler.js';
import { UserService } from '#services/user-service.js';
import redisClient from '#utils/redis.js';
import config from '#config/index.js';
import httpStatus from 'http-status';
import { LoginUserOutgoingDTO, UserOutgoingDTO, GetMeUserOutgoingDTO, UpdateUserIncomingDTO } from './dto/auth-controller.dto.js';
import { UserCreationDTO, UserUpdateDTO, UserRetrievedDTO } from '../services/dto/user-service.dto.js';

const REFRESH_COOKIE_NAME = 'refreshToken';
const REFRESH_SESSION_PREFIX = 'refresh_session:';
const REFRESH_COOKIE_PATH = '/api/v1/auth';
const GOOGLE_CODE_COOKIE_NAME = 'googleOAuthCode';
const GOOGLE_CODE_COOKIE_PATH = '/api/v1/auth/oauth/exchange';
const GOOGLE_CODE_TTL_SECONDS = 60;
const GOOGLE_CODE_PREFIX = 'google_oauth_code:';

const getCookieValue = (req: Request, name: string): string | undefined => {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return undefined;

  for (const cookiePart of cookieHeader.split(';')) {
    const separatorIndex = cookiePart.indexOf('=');
    if (separatorIndex < 0) continue;

    const cookieName = cookiePart.slice(0, separatorIndex).trim();
    if (cookieName !== name) continue;

    const value = cookiePart.slice(separatorIndex + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return undefined;
};

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: 'strict' as const,
  path: REFRESH_COOKIE_PATH,
  maxAge: getSecondsFromConfig(config.refreshTokenExpiry) * 1000,
});

const googleCodeCookieOptions = () => ({
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: 'strict' as const,
  path: GOOGLE_CODE_COOKIE_PATH,
  maxAge: GOOGLE_CODE_TTL_SECONDS * 1000,
});

const clearGoogleCodeCookie = (res: Response): void => {
  res.clearCookie(GOOGLE_CODE_COOKIE_NAME, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict',
    path: GOOGLE_CODE_COOKIE_PATH,
  });
};

const getGoogleCodeKey = (code: string): string => {
  const codeHash = createHash('sha256').update(code).digest('hex');
  return `${GOOGLE_CODE_PREFIX}${codeHash}`;
};

const revokeExistingRefreshSession = async (req: Request): Promise<void> => {
  const existingRefreshToken = getCookieValue(req, REFRESH_COOKIE_NAME);
  if (!existingRefreshToken) return;

  let decoded: ReturnType<typeof verifyRefreshToken>;
  try {
    decoded = verifyRefreshToken(existingRefreshToken);
  } catch {
    return;
  }

  await redisClient.getDel(`${REFRESH_SESSION_PREFIX}${decoded.jti}`);
};

const clearLegacyAccessCookie = (res: Response): void => {
  res.clearCookie('jwtcookie', {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict',
    path: '/',
  });
};

const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict',
    path: REFRESH_COOKIE_PATH,
  });
};

const assertTrustedOrigin = (req: Request): void => {
  const origin = req.get('origin');
  if (!origin) return;

  let allowedOrigin: string;
  try {
    allowedOrigin = new URL(config.frontendUrl).origin;
  } catch {
    throw new Error('FRONTEND_URL must be a valid absolute URL.');
  }

  if (origin !== allowedOrigin) {
    const error = new Error('Request origin is not allowed.') as CustomError;
    error.statusCode = httpStatus.FORBIDDEN;
    throw error;
  }
};

export class AuthController {
  private readonly _userService: UserService;

  constructor(userService: UserService) {
    this._userService = userService;
  }

  public register = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { username, email, password } = req.body;
      const existingUser = await this._userService.findUserByEmail(email);

      if (existingUser) {
        const error = new Error('User with this email already exists.') as CustomError;
        error.statusCode = httpStatus.CONFLICT;
        throw error;
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const userData: UserCreationDTO = {
        username,
        email,
        password_hash: hashedPassword,
        is_active: true,
      };

      const createdUser = await this._userService.registerUser(userData);
      const newUser = createdUser.user_id
        ? await this._userService.findUserByIdWithRoles(createdUser.user_id)
        : null;

      const responseObj: UserOutgoingDTO = {
        success: true,
        message: 'User registered successfully! Please log in.',
        user: {
          id: createdUser.user_id!,
          username: createdUser.username,
          email: createdUser.email,
          roles: newUser?.roles || [],
        },
      };

      res.status(httpStatus.CREATED).json(responseObj);
    } catch (error) {
      next(error);
    }
  };

  public login = async (req: Request, res: Response, next: NextFunction) => {
    try {
      assertTrustedOrigin(req);
      const { email, password } = req.body;
      const user = await this._userService.findUserByEmailWithRoles(email);

      if (!user || !user.password_hash || user.is_active === false) {
        const error = new Error('Invalid credentials.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        const error = new Error('Invalid credentials.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      await revokeExistingRefreshSession(req);

      const payload = {
        userId: user.user_id!,
        username: user.username,
        roles: user.roles?.join(',') || '',
      };
      const accessToken = generateAccessToken(payload);
      const refresh = generateRefreshToken(payload);

      await redisClient.set(
        `${REFRESH_SESSION_PREFIX}${refresh.tokenId}`,
        user.user_id!,
        { EX: getSecondsFromConfig(config.refreshTokenExpiry), NX: true }
      );

      clearLegacyAccessCookie(res);
      res.cookie(REFRESH_COOKIE_NAME, refresh.token, refreshCookieOptions());

      const responseObj: LoginUserOutgoingDTO = {
        success: true,
        message: 'Logged in successfully!',
        accessToken,
        user: {
          id: user.user_id!,
          username: user.username,
          email: user.email,
          roles: user.roles || [],
        },
      };

      res.status(httpStatus.OK).json(responseObj);
    } catch (error) {
      next(error);
    }
  };

  public logout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      assertTrustedOrigin(req);

      const refreshToken = getCookieValue(req, REFRESH_COOKIE_NAME);
      if (refreshToken) {
        let decodedRefresh: ReturnType<typeof verifyRefreshToken> | undefined;
        try {
          decodedRefresh = verifyRefreshToken(refreshToken);
        } catch {
          // Invalid, expired or already-revoked cookies are cleared idempotently.
        }
        if (decodedRefresh) {
          // Redis failures must propagate; never report successful logout if revocation failed.
          await redisClient.getDel(`${REFRESH_SESSION_PREFIX}${decodedRefresh.jti}`);
        }
      }

      const authorization = req.headers.authorization;
      const accessToken = authorization?.startsWith('Bearer ')
        ? authorization.slice('Bearer '.length).trim()
        : undefined;

      if (accessToken) {
        let isValidAccessToken = false;
        try {
          verifyAccessToken(accessToken);
          isValidAccessToken = true;
        } catch {
          // An expired or invalid access token does not prevent refresh-session logout.
        }

        if (isValidAccessToken) {
          const remainingSeconds = calculateTokenExpiry(accessToken);
          if (remainingSeconds && remainingSeconds > 0) {
            await redisClient.set(getAccessTokenBlacklistKey(accessToken), 'true', { EX: remainingSeconds });
          }
        }
      }

      clearRefreshCookie(res);
      clearLegacyAccessCookie(res);
      res.status(httpStatus.OK).json({
        success: true,
        message: 'Logged out successfully.',
      });
    } catch (error) {
      next(error);
    }
  };

  public getMe = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('User not authenticated.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const user = await this._userService.findUserById(req.currentUser.id);
      if (!user || user.is_active === false) {
        const error = new Error('User not found or inactive.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }

      if (!user.user_id) {
        const error = new Error('Authenticated user record is missing its ID.') as CustomError;
        error.statusCode = httpStatus.INTERNAL_SERVER_ERROR;
        throw error;
      }

      const responseObj: GetMeUserOutgoingDTO = {
        success: true,
        user: {
          id: user.user_id,
          username: user.username,
          email: user.email,
          roles: req.currentUser.roles.split(',').filter(Boolean),
        },
      };

      res.status(httpStatus.OK).json(responseObj);
    } catch (error) {
      next(error);
    }
  };

  public updateMe = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('User not authenticated.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const updateData: UpdateUserIncomingDTO = req.body;
      const { password, ...profileData } = updateData;
      const readyToUpdate: UserUpdateDTO = {
        ...profileData,
        ...(password ? { password_hash: await bcrypt.hash(password, 10) } : {}),
      };

      const updatedUser = await this._userService.updateUser(req.currentUser.id, readyToUpdate);
      const user = await this._userService.findUserById(updatedUser.user_id!);
      if (!user) {
        const error = new Error('Updated user could not be reloaded.') as CustomError;
        error.statusCode = httpStatus.INTERNAL_SERVER_ERROR;
        throw error;
      }

      const responseObj: UserOutgoingDTO = {
        success: true,
        message: 'User updated successfully!',
        user: {
          id: user.user_id!,
          username: user.username,
          email: user.email,
          roles: req.currentUser.roles.split(',').filter(Boolean),
        },
      };

      res.status(httpStatus.OK).json(responseObj);
    } catch (error) {
      next(error);
    }
  };

  public googleLoginCallback = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const passportUser = req.user as UserRetrievedDTO | undefined;
      if (!passportUser?.user_id || passportUser.is_active === false) {
        const error = new Error('Google authentication failed.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const user = await this._userService.findUserByIdWithRoles(passportUser.user_id);
      if (!user || user.is_active === false) {
        const error = new Error('User account is inactive or unavailable.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      // Keep the authorization code out of the URL and inaccessible to JavaScript.
      const code = randomBytes(32).toString('base64url');
      await redisClient.set(getGoogleCodeKey(code), user.user_id!, {
        EX: GOOGLE_CODE_TTL_SECONDS,
        NX: true,
      });

      res.cookie(GOOGLE_CODE_COOKIE_NAME, code, googleCodeCookieOptions());
      const callbackUrl = new URL('/auth/callback', config.frontendUrl).toString();
      res.redirect(callbackUrl);
    } catch (error) {
      next(error);
    }
  };

  public exchangeOAuthCode = async (req: Request, res: Response, next: NextFunction) => {
    try {
      assertTrustedOrigin(req);

      const code = getCookieValue(req, GOOGLE_CODE_COOKIE_NAME);
      if (!code) {
        const error = new Error('Google OAuth exchange code is missing.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      clearGoogleCodeCookie(res);
      const userId = await redisClient.getDel(getGoogleCodeKey(code));
      if (!userId) {
        const error = new Error('Google OAuth exchange code is invalid, expired or already used.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const user = await this._userService.findUserByIdWithRoles(userId);
      if (!user || user.is_active === false) {
        const error = new Error('User account is inactive or unavailable.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      await revokeExistingRefreshSession(req);

      const payload = {
        userId: user.user_id!,
        username: user.username,
        roles: user.roles?.join(',') || '',
      };
      const accessToken = generateAccessToken(payload);
      const refresh = generateRefreshToken(payload);

      await redisClient.set(
        `${REFRESH_SESSION_PREFIX}${refresh.tokenId}`,
        user.user_id!,
        { EX: getSecondsFromConfig(config.refreshTokenExpiry), NX: true }
      );

      clearLegacyAccessCookie(res);
      res.cookie(REFRESH_COOKIE_NAME, refresh.token, refreshCookieOptions());
      const responseObj: LoginUserOutgoingDTO = {
        success: true,
        message: 'Logged in with Google successfully!',
        accessToken,
        user: {
          id: user.user_id!,
          username: user.username,
          email: user.email,
          roles: user.roles || [],
        },
      };

      res.status(httpStatus.OK).json(responseObj);
    } catch (error) {
      next(error);
    }
  };

  public refreshToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
      assertTrustedOrigin(req);

      const refreshToken = getCookieValue(req, REFRESH_COOKIE_NAME);
      if (!refreshToken) {
        const error = new Error('Refresh token cookie is missing.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      let decoded: ReturnType<typeof verifyRefreshToken>;
      try {
        decoded = verifyRefreshToken(refreshToken);
      } catch {
        clearRefreshCookie(res);
        const error = new Error('Invalid or expired refresh token.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      // Load the user before touching the current session. A transient database
      // failure must not consume the user's only valid refresh session.
      const user = await this._userService.findUserByIdWithRoles(decoded.userId);
      if (!user || user.is_active === false) {
        clearRefreshCookie(res);
        const error = new Error('User account is inactive or unavailable.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const payload = {
        userId: user.user_id!,
        username: user.username,
        roles: user.roles?.join(',') || '',
      };
      const accessToken = generateAccessToken(payload);
      const rotatedRefresh = generateRefreshToken(payload);
      const refreshTtl = getSecondsFromConfig(config.refreshTokenExpiry);

      // Verify, create the replacement session and consume the old session in
      // one Redis transaction. If the old session was already used, no cookie
      // is cleared: a parallel request may already have set the new cookie.
      const rotationResult = await redisClient.eval(
        `
          local currentUserId = redis.call('GET', KEYS[1])
          if currentUserId ~= ARGV[1] then
            return 0
          end

          local created = redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2], 'NX')
          if not created then
            return -1
          end

          redis.call('DEL', KEYS[1])
          return 1
        `,
        {
          keys: [
            `${REFRESH_SESSION_PREFIX}${decoded.jti}`,
            `${REFRESH_SESSION_PREFIX}${rotatedRefresh.tokenId}`,
          ],
          arguments: [user.user_id!, String(refreshTtl)],
        }
      );

      if (Number(rotationResult) !== 1) {
        const error = new Error('Refresh session is invalid, expired or already used.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      res.cookie(REFRESH_COOKIE_NAME, rotatedRefresh.token, refreshCookieOptions());
      res.status(httpStatus.OK).json({
        success: true,
        message: 'Access token refreshed successfully.',
        accessToken,
        user: {
          id: user.user_id!,
          username: user.username,
          email: user.email,
          roles: user.roles || [],
        },
      });
    } catch (error) {
      next(error);
    }
  };
}
