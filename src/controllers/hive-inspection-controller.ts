import { Response, NextFunction } from 'express';
import { CustomRequest } from '../types/DTO/per-controller/custom-request.js';
import { HiveInspectionService } from '../services/hive-inspection-service.js';
import { HiveInspectionServiceCreateDTO, HiveInspectionServiceRetrievedDTO, HiveInspectionServiceUpdateDTO } from '../services/dto/hive-inspection-service.dto.js';
import { CustomError } from '../middleware/errorHandler.js';
import httpStatus from 'http-status';
import { UniqueConstraintError } from 'sequelize';

export class HiveInspectionController {
  private _hiveInspectionService: HiveInspectionService;

  constructor(hiveInspectionService: HiveInspectionService) {
    this._hiveInspectionService = hiveInspectionService;
  }

  public createHiveInspection = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { majorInspectionId } = req.params;
      const hiveData: HiveInspectionServiceCreateDTO = { ...req.body, major_inspection_id: majorInspectionId };
      const newHiveInspection = await this._hiveInspectionService.createHiveInspection(hiveData);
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
      const { locationId, majorInspectionId } = req.params;
      const userId = req.currentUser!.id;
      const inspections = await this._hiveInspectionService.getHiveInspectionsByMajorInspectionId(majorInspectionId, locationId, userId);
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
      const { hiveInspectionId } = req.params;
      const hiveInspection = await this._hiveInspectionService.getHiveInspectionById(hiveInspectionId);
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
      const { hiveInspectionId } = req.params;
      const updated = await this._hiveInspectionService.updateHiveInspection(hiveInspectionId, req.body as HiveInspectionServiceUpdateDTO);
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
      const { locationId, majorInspectionId, hiveInspectionId } = req.params;
      const userId = req.currentUser!.id;
      const hiveId = req.query.hiveId as string | undefined;
      const deleted = await this._hiveInspectionService.deleteHiveInspection(hiveInspectionId, majorInspectionId, locationId, userId, hiveId);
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
      const { locationId, hive_id: hiveId } = req.params;
      const { startDate, endDate } = req.query as { startDate?: string; endDate?: string };
      const userId = req.currentUser!.id;

      const history: HiveInspectionServiceRetrievedDTO[] | null =
        await this._hiveInspectionService.getHiveInspectionHistory(hiveId, locationId, userId, startDate, endDate);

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
