import { Request, Response, NextFunction } from 'express';
import { LocationService } from '../services/location-service.js';
import { MajorInspectionService } from '../services/major-inspection-service.js';
import { HiveInspectionService } from '../services/hive-inspection-service.js';
import httpStatus from 'http-status';
import { CustomError } from '../middleware/errorHandler.js';
import { getCurrentUserRoles } from './permission.js';

const hasGlobalReadAccess = (req: Request): boolean => {
  const roles = getCurrentUserRoles(req);
  return roles.includes('admin') || roles.includes('vet');
};

/**
 * Checks location ownership for beekeeper operations.
 * Admin and vet can pass the location boundary; route-level role authorization
 * must still prevent vets from performing write operations.
 */
const checkLocationOwnership = (locationService: LocationService) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required for ownership check.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      if (hasGlobalReadAccess(req)) {
        return next();
      }

      const locationId = req.params.locationId;
      if (typeof locationId !== 'string') {
        const error = new Error('Invalid or missing location ID.') as CustomError;
        error.statusCode = httpStatus.BAD_REQUEST;
        throw error;
      }

      const isOwner = await locationService.checkLocationOwnership(locationId, req.currentUser.id);
      if (!isOwner) {
        const error = new Error('Forbidden. You do not own this location.') as CustomError;
        error.statusCode = httpStatus.FORBIDDEN;
        throw error;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Checks ownership of a major inspection through Location → MajorInspection.
 * Admin and vet may read across owners. Write routes must independently restrict
 * allowed roles (vet is read-only).
 */
export const checkMajorInspectionOwnership = (majorInspectionService: MajorInspectionService) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required for ownership check.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      if (hasGlobalReadAccess(req)) {
        return next();
      }

      const locationId = req.params.locationId;
      const majorInspectionId = req.params.majorInspectionId;
      if (typeof locationId !== 'string' || typeof majorInspectionId !== 'string') {
        const error = new Error('Missing or invalid resource IDs.') as CustomError;
        error.statusCode = httpStatus.BAD_REQUEST;
        throw error;
      }

      const isOwner = await majorInspectionService.checkMajorInspectionOwnership(
        majorInspectionId,
        locationId,
        req.currentUser.id
      );

      if (!isOwner) {
        const error = new Error('Forbidden. You do not own this Major Inspection or it does not exist.') as CustomError;
        error.statusCode = httpStatus.FORBIDDEN;
        throw error;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Checks ownership of a hive inspection through its major inspection and location.
 * Admin and vet may read across owners. Route-level authorization keeps vet read-only.
 */
export const checkHiveInspectionOwnership = (hiveInspectionService: HiveInspectionService) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required for ownership check.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      if (hasGlobalReadAccess(req)) {
        return next();
      }

      const { locationId, majorInspectionId, hiveInspectionId } = req.params;
      if (
        typeof locationId !== 'string' ||
        typeof majorInspectionId !== 'string' ||
        typeof hiveInspectionId !== 'string'
      ) {
        const error = new Error('Missing or invalid resource IDs.') as CustomError;
        error.statusCode = httpStatus.BAD_REQUEST;
        throw error;
      }

      const isOwner = await hiveInspectionService.checkHiveInspectionOwnership(
        hiveInspectionId,
        majorInspectionId,
        locationId,
        req.currentUser.id
      );

      if (!isOwner) {
        const error = new Error('Forbidden. You do not own this Hive Inspection or it does not exist.') as CustomError;
        error.statusCode = httpStatus.FORBIDDEN;
        throw error;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export { checkLocationOwnership };
