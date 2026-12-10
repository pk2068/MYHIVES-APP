import { HiveInspectionServiceCreateDTO, HiveInspectionServiceRetrievedDTO, HiveInspectionServiceUpdateDTO } from '../../services/dto/hive-inspection-service.dto.js';

/**
 * Core CRUD operations for Hive Inspections.
 * Minimal interface for basic data persistence operations.
 */
export interface IHiveInspectionCRUD {
  create(inspection: HiveInspectionServiceCreateDTO): Promise<HiveInspectionServiceRetrievedDTO>;
  findById(inspectionId: string): Promise<HiveInspectionServiceRetrievedDTO | null>;
  update(inspectionId: string, inspection: HiveInspectionServiceUpdateDTO): Promise<[number, HiveInspectionServiceRetrievedDTO[]]>;
  delete(inspectionId: string): Promise<number>;
}

/**
 * Query operations scoped by Major Inspection context.
 */
export interface IHiveInspectionMajorInspectionQueries {
  findByIdInMajorInspection(inspectionId: string, majorInspectionId: string): Promise<HiveInspectionServiceRetrievedDTO | null>;
  findAllByMajorInspectionId(majorInspectionId: string): Promise<HiveInspectionServiceRetrievedDTO[]>;
  updateInMajorInspection(inspectionId: string, majorInspectionId: string, inspection: HiveInspectionServiceUpdateDTO): Promise<[number, HiveInspectionServiceRetrievedDTO[]]>;
  deleteInMajorInspection(inspectionId: string, majorInspectionId: string): Promise<number>;
}

/**
 * Query operations scoped by Hive context.
 * Inspection dates are stored as ISO date strings (YYYY-MM-DD), so optional
 * string boundaries can be compared consistently by PostgreSQL.
 */
export interface IHiveInspectionHiveHistoryQueries {
  findAllByHiveId(hiveId: string, startDate?: string, endDate?: string): Promise<HiveInspectionServiceRetrievedDTO[]>;
  findAllByHiveIdAndDateRange(hiveId: string, startDate: Date, endDate: Date): Promise<HiveInspectionServiceRetrievedDTO[]>;
  updateInHive(inspectionId: string, hiveId: string, inspection: HiveInspectionServiceUpdateDTO): Promise<[number, HiveInspectionServiceRetrievedDTO[]]>;
  deleteInHive(inspectionId: string, hiveId: string): Promise<number>;
}

/**
 * Security/ownership queries.
 */
export interface IHiveInspectionSecurityQueries {
  findHiveByLocationAndUser(hiveId: string, locationId: string, userId: string): Promise<boolean>;
  findHiveByLocation(hiveId: string, locationId: string): Promise<boolean>;
  findHiveInspectionByMajorInspectionLocationAndUser(
    hiveInspectionId: string,
    majorInspectionId: string,
    locationId: string,
    userId: string
  ): Promise<HiveInspectionServiceRetrievedDTO | null>;
  findHiveInspectionByHiveLocationAndUser(inspectionId: string, hiveId: string, locationId: string, userId: string): Promise<HiveInspectionServiceRetrievedDTO | null>;
}

export interface IHiveInspectionRepository
  extends IHiveInspectionCRUD,
    IHiveInspectionMajorInspectionQueries,
    IHiveInspectionHiveHistoryQueries,
    IHiveInspectionSecurityQueries {}
