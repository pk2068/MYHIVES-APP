// src/routes/authRoutes.ts

import { Router, Request, Response, NextFunction } from 'express';
import { randomBytes } from 'node:crypto';

import Joi from 'joi'; // Import Joi
import { validate } from '../middleware/validation.js'; // Import your Joi-based validate
import { UserRepository } from '../repositories/implementations/user-repository.js';
import { UserService } from '../services/user-service.js';
//import { RegisterUserDto } from '../types/DTO/per-controller/dtos.js'; // Assuming these DTOs exist
import { RegisterUserIncomingDTO, LoginUserIncomingDTO, UpdateUserIncomingDTO } from '../controllers/dto/auth-controller.dto.js';

import { AuthController } from '../controllers/auth-controller.js';

import { isAuthenticated } from '../middleware/auth.js';

import passport from '../config/passport.js';
import { authorizeRole } from '../middleware/permission.js';
import redisClient from '../utils/redis.js';
import config from '../config/index.js';
import { CustomError } from '../middleware/errorHandler.js';

const GOOGLE_STATE_COOKIE = 'googleOAuthState';
const GOOGLE_CALLBACK_PATH = '/api/v1/auth/google-login/callback';
const GOOGLE_STATE_TTL_SECONDS = 300;

const readCookie = (req: Request, name: string): string | undefined => {
  const header = req.headers.cookie;
  if (!header) return undefined;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;

    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  return undefined;
};

const googleStateCookieOptions = () => ({
  httpOnly: true,
  secure: config.nodeEnv === 'production',
  sameSite: 'lax' as const,
  path: GOOGLE_CALLBACK_PATH,
  maxAge: GOOGLE_STATE_TTL_SECONDS * 1000,
});

const startGoogleLogin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const state = randomBytes(32).toString('hex');
    await redisClient.set(`google_oauth_state:${state}`, '1', {
      EX: GOOGLE_STATE_TTL_SECONDS,
      NX: true,
    });

    res.cookie(GOOGLE_STATE_COOKIE, state, googleStateCookieOptions());
    passport.authenticate('google', {
      scope: ['profile', 'email'],
      state,
    })(req, res, next);
  } catch (error) {
    next(error);
  }
};

const validateGoogleOAuthState = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const stateCookie = readCookie(req, GOOGLE_STATE_COOKIE);

    if (!state || !stateCookie || state !== stateCookie) {
      const error = new Error('Google OAuth state validation failed.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    // Consume state once so a callback cannot be replayed.
    const storedState = await redisClient.getDel(`google_oauth_state:${state}`);
    if (!storedState) {
      const error = new Error('Google OAuth state is expired or already used.') as CustomError;
      error.statusCode = 401;
      throw error;
    }

    res.clearCookie(GOOGLE_STATE_COOKIE, {
      httpOnly: true,
      secure: config.nodeEnv === 'production',
      sameSite: 'lax',
      path: GOOGLE_CALLBACK_PATH,
    });
    next();
  } catch (error) {
    next(error);
  }
};

const authRouter = Router();

// --- DI SETUP ---
const userRepository = new UserRepository(); // Concrete implementation
const userService = new UserService(userRepository); // Inject Repository into Service
const authController = new AuthController(userService); // Inject Service into Controller
// --- END DI SETUP ---

const registerSchema = Joi.object<RegisterUserIncomingDTO>({
  username: Joi.string().trim().required().messages({
    'string.empty': 'Username is required',
    'any.required': 'Username is required',
  }),
  email: Joi.string().email().required().messages({
    'string.empty': 'Email is required',
    'string.email': 'Email must be a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().min(6).required().messages({
    'string.empty': 'Password is required',
    'string.min': 'Password must be at least 6 characters long',
    'any.required': 'Password is required',
  }),
});

const loginSchema = Joi.object<LoginUserIncomingDTO>({
  email: Joi.string().email().required().messages({
    'string.empty': 'Email is required',
    'string.email': 'Email must be a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().required().messages({
    'string.empty': 'Password is required',
    'any.required': 'Password is required',
  }),
});

const updateSchema = Joi.object<UpdateUserIncomingDTO>({
  username: Joi.string().trim().optional(),
  email: Joi.string().email().optional().messages({
    'string.email': 'Email must be a valid email address',
  }),
  password: Joi.string().min(6).optional().messages({
    'string.min': 'Password must be at least 6 characters long',
  }),
});

// --- Local Authentication ---

authRouter.post(
  '/register',
  validate({ body: registerSchema }), // Apply Joi validation middleware
  authController.register // Call the controller function here
);

authRouter.post(
  '/login',
  validate({ body: loginSchema }), // Apply Joi validation middleware
  authController.login // Call the controller function here
);

authRouter.get('/google-login', startGoogleLogin);
authRouter.get('/google-login/callback', validateGoogleOAuthState, passport.authenticate('google', { session: false }), authController.googleLoginCallback);
authRouter.post('/oauth/exchange', authController.exchangeOAuthCode);
authRouter.post('/refresh-token', authController.refreshToken);

authRouter.get('/me', isAuthenticated, authorizeRole(['admin', 'vet', 'spectator', 'user']), authController.getMe);

authRouter.post('/logout', authController.logout);

authRouter.put('/me', isAuthenticated, validate({ body: updateSchema }), authController.updateMe);

// ... (other auth routes like /logout, /me, Google/LinkedIn OAuth)

export default authRouter;
