import { createHash, randomUUID } from 'node:crypto';
import jwt, { JwtPayload as JsonWebTokenPayload } from 'jsonwebtoken';
import config from '../config/index.js';

export interface AuthTokenPayload {
  userId: string;
  username: string;
  roles: string;
}

export interface RefreshTokenPayload extends AuthTokenPayload {
  jti: string;
}

export const getAccessTokenBlacklistKey = (token: string): string => {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return `blacklist_access:${tokenHash}`;
};

export interface GeneratedRefreshToken {
  token: string;
  tokenId: string;
}

export const generateAccessToken = (payload: AuthTokenPayload): string => {
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.tokenExpiry as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
};

// Kept as a compatibility alias for existing callers while the codebase migrates.
export const generateToken = generateAccessToken;

export const generateRefreshToken = (payload: AuthTokenPayload): GeneratedRefreshToken => {
  const tokenId = randomUUID();
  const token = jwt.sign(payload, config.refreshTokenSecret, {
    expiresIn: config.refreshTokenExpiry as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
    jwtid: tokenId,
  });

  return { token, tokenId };
};

export const verifyAccessToken = (token: string): AuthTokenPayload => {
  const decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || !decoded.userId || !decoded.username) {
    throw new Error('Invalid access token payload.');
  }

  return {
    userId: String(decoded.userId),
    username: String(decoded.username),
    roles: typeof decoded.roles === 'string' ? decoded.roles : '',
  };
};

// Compatibility alias used by the existing authentication middleware.
export const verifyToken = verifyAccessToken;

export const verifyRefreshToken = (token: string): RefreshTokenPayload => {
  const decoded = jwt.verify(token, config.refreshTokenSecret, { algorithms: ['HS256'] });
  if (
    typeof decoded === 'string' ||
    !decoded.userId ||
    !decoded.username ||
    typeof decoded.jti !== 'string'
  ) {
    throw new Error('Invalid refresh token payload.');
  }

  return {
    userId: String(decoded.userId),
    username: String(decoded.username),
    roles: typeof decoded.roles === 'string' ? decoded.roles : '',
    jti: decoded.jti,
  };
};

export const calculateTokenExpiry = (token: string): number | null => {
  try {
    const decoded = jwt.decode(token) as JsonWebTokenPayload | null;
    if (decoded && typeof decoded.exp === 'number') {
      return Math.max(0, decoded.exp - Math.floor(Date.now() / 1000));
    }
    return null;
  } catch {
    return null;
  }
};
