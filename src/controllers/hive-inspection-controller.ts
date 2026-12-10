import { Response, NextFunction } from 'express';
import { CustomRequest } from '../types/DTO/per-controller/custom-request.js';
import { HiveInspectionService } from '../services/hive-inspection-service.js';
import { HiveInspectionServiceCreateDTO, HiveInspectionServiceRetrievedDTO, HiveInspectionServiceUpdateDTO } from '../services/dto/hive-inspection-service.dto.js';
import { CustomError } from '../middleware/errorHandler.js';
import httpStatus from 'http-status';
import { UniqueConstraintError } from 'sequelize';
import { getCurrentUserRoles } from '../middleware/permission.js';

export class HiveInspectionController {
  private _hiveInspectionService: HiveInspectionService;

  constructor(hiveInspectionService: HiveInspectionService) {
    this._hiveInspectionService = hiveInspectionService;
  }

  /**
   * Express 5 types route parameters as string | string[].
   * Our routes define one parameter per name, so reject unexpected arrays
   * instead of using an unsafe type assertion.
   */
  private getSingleRouteParam(req: CustomRequest, name: string): string {
    const value = req.params[name];

    if (typeof value !== 'string') {
      const error = new Error(`Invalid route parameter: ${name}`) as CustomError;
      error.statusCode = httpStatus.BAD_REQUEST;
      throw error;
    }

    return value;
  }

  public createHiveInspection = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const locationId = this.getSingleRouteParam(req, 'locationId');
      const majorInspectionId = this.getSingleRouteParam(req, 'majorInspectionId');
      const hiveData: HiveInspectionServiceCreateDTO = { ...req.body, major_inspection_id: majorInspectionId };
      const newHiveInspection = await this._hiveInspectionService.createHiveInspection(
        hiveData,
        locationId,
        req.currentUser!.id,
        getCurrentUserRoles(req).includes('admin')
      );
      if (!newHiveInspection) {
        const error = new Error('Hive or major inspection not found in the requested location.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }
      res.status(httpStatus.CREATED).json(newHiveInspection);
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        const conflict = new Error('A hive inspection for this hive already exists in this major inspection.') as CustomError;
        conflict.statusCode = httpStatus.CONFLICT;
        next(conflict);
      } else {
        next(error);
      }
    }
  };

  public getHiveInspectionsByMajorInspectionId = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const locationId = this.getSingleRouteParam(req, 'locationId');
      const majorInspectionId = this.getSingleRouteParam(req, 'majorInspectionId');
      const userId = req.currentUser!.id;
      const inspections = await this._hiveInspectionService.getHiveInspectionsByMajorInspectionId(
        majorInspectionId, locationId, userId,
        getCurrentUserRoles(req).some((role) => role === 'admin' || role === 'vet')
      );
      if (!inspections) {
        res.status(httpStatus.NOT_FOUND).json({ message: 'Major inspection not found or access denied.' });
        return;
      }
      res.status(httpStatus.OK).json({ message: 'Hive inspections retrieved successfully.', hive_inspections: inspections });
    } catch (error) {
      next(error);
    }
  };

  public getHiveInspectionById = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const hiveInspectionId = this.getSingleRouteParam(req, 'hiveInspectionId');
      const majorInspectionId = this.getSingleRouteParam(req, 'majorInspectionId');
      const locationId = this.getSingleRouteParam(req, 'locationId');
      const canReadAll = getCurrentUserRoles(req).some((role) => role === 'admin' || role === 'vet');
      const hiveInspection = await this._hiveInspectionService.getHiveInspectionById(
        hiveInspectionId, majorInspectionId, locationId, canReadAll
      );
      if (!hiveInspection) {
        const error = new Error('Hive inspection not found.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }
      res.status(httpStatus.OK).send(hiveInspection);
    } catch (error) {
      next(error);
    }
  };

  public updateHiveInspection = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const hiveInspectionId = this.getSingleRouteParam(req, 'hiveInspectionId');
      const majorInspectionId = this.getSingleRouteParam(req, 'majorInspectionId');
      const locationId = this.getSingleRouteParam(req, 'locationId');
      const canManageAll = getCurrentUserRoles(req).includes('admin');
      const updated = await this._hiveInspectionService.updateHiveInspection(
        hiveInspectionId, req.body as HiveInspectionServiceUpdateDTO, majorInspectionId, locationId, canManageAll
      );
      if (!updated) {
        const error = new Error('Hive inspection not found or could not be updated.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }
      res.status(httpStatus.OK).send(updated);
    } catch (error) {
      next(error);
    }
  };

  public deleteHiveInspection = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const locationId = this.getSingleRouteParam(req, 'locationId');
      const majorInspectionId = this.getSingleRouteParam(req, 'majorInspectionId');
      const hiveInspectionId = this.getSingleRouteParam(req, 'hiveInspectionId');
      const userId = req.currentUser!.id;
      const hiveIdValue = req.query.hiveId;
      const hiveId = typeof hiveIdValue === 'string' ? hiveIdValue : undefined;
      const deleted = await this._hiveInspectionService.deleteHiveInspection(
        hiveInspectionId, majorInspectionId, locationId, userId, hiveId,
        getCurrentUserRoles(req).includes('admin')
      );
      if (!deleted) {
        const error = new Error('Hive inspection not found or could not be deleted.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }
      res.status(httpStatus.NO_CONTENT).send();
    } catch (error) {
      next(error);
    }
  };

  /**
   * GET /api/v1/locations/:locationId/hives/:hive_id/inspections
   * Optional inclusive query filters: startDate and endDate (YYYY-MM-DD).
   */
  public getHiveInspectionHistory = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const locationId = this.getSingleRouteParam(req, 'locationId');
      const hiveId = this.getSingleRouteParam(req, 'hive_id');
      const startDateValue = req.query.startDate;
      const endDateValue = req.query.endDate;
      const startDate = typeof startDateValue === 'string' ? startDateValue : undefined;
      const endDate = typeof endDateValue === 'string' ? endDateValue : undefined;
      const userId = req.currentUser!.id;

      const history: HiveInspectionServiceRetrievedDTO[] | null =
        await this._hiveInspectionService.getHiveInspectionHistory(
          hiveId, locationId, userId, startDate, endDate,
          getCurrentUserRoles(req).some((role) => role === 'admin' || role === 'vet')
        );

      if (!history) {
        const error = new Error('Hive not found or access denied.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }

      res.status(httpStatus.OK).json({ message: 'Hive inspection history retrieved successfully.', data: history });
    } catch (error) {
      next(error);
    }
  };
}
