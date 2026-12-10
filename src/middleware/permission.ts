import { Request, Response, NextFunction } from 'express';
import httpStatus from 'http-status';
import { CustomError } from './errorHandler.js';

/**
 * Returns the authenticated user's roles in a normalized array.
 * JWT currently stores roles as a comma-separated string.
 */
export const getCurrentUserRoles = (req: Request): string[] => {
  const roles = req.currentUser?.roles;

  if (Array.isArray(roles)) {
    return roles.map((role) => role.trim()).filter(Boolean);
  }

  if (typeof roles === 'string') {
    return roles.split(',').map((role) => role.trim()).filter(Boolean);
  }

  return [];
};

/**
 * AuthorizeRole Middleware Factory.
 * Must run after isAuthenticated, which populates req.currentUser.
 */
export const authorizeRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser) {
        const error = new Error('Authentication required for authorization check.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const userRoles = getCurrentUserRoles(req);
      const hasPermission = allowedRoles.some((role) => userRoles.includes(role));

      // A vet account is read-only even if it has also been assigned the user role.
      // Admin remains the explicit write-capable override.
      const isUserOrAdminWriteRoute =
        allowedRoles.includes('user') && allowedRoles.includes('admin') && !allowedRoles.includes('vet');
      const vetWriteBlocked =
        isUserOrAdminWriteRoute && userRoles.includes('vet') && !userRoles.includes('admin');

      if (!hasPermission || vetWriteBlocked) {
        const error = new Error('Forbidden: Insufficient permissions to access this resource.') as CustomError;
        error.statusCode = httpStatus.FORBIDDEN;
        throw error;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
