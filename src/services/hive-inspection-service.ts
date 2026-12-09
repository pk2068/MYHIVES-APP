import { IHiveInspectionRepository } from '#repositories/interfaces/i-hive-inspection-repository.js';
import { MajorInspectionService } from './major-inspection-service.js';
import { HiveInspectionServiceCreateDTO, HiveInspectionServiceRetrievedDTO, HiveInspectionServiceUpdateDTO } from './dto/hive-inspection-service.dto.js';

export class HiveInspectionService {
  private _hiveInspectionRepository: IHiveInspectionRepository;
  private _majorInspectionService: MajorInspectionService;

  public constructor(hiveInspectionRepository: IHiveInspectionRepository, majorInspectionService: MajorInspectionService) {
    this._hiveInspectionRepository = hiveInspectionRepository;
    this._majorInspectionService = majorInspectionService;
  }

  public async createHiveInspection(inspectionData: HiveInspectionServiceCreateDTO): Promise<HiveInspectionServiceRetrievedDTO> {
    return this._hiveInspectionRepository.create(inspectionData);
  }

  public async getHiveInspectionsByHiveId(hiveId: string): Promise<HiveInspectionServiceRetrievedDTO[]> {
    return this._hiveInspectionRepository.findAllByHiveId(hiveId);
  }

  public async getHiveInspectionById(inspectionId: string, majorInspection?: string): Promise<HiveInspectionServiceRetrievedDTO | null> {
    return this._hiveInspectionRepository.findById(inspectionId);
  }

  public async updateHiveInspection(inspectionId: string, updateData: HiveInspectionServiceUpdateDTO): Promise<HiveInspectionServiceRetrievedDTO | null> {
    const [numberOfAffectedRows, affectedRows] = await this._hiveInspectionRepository.update(inspectionId, updateData);
    return numberOfAffectedRows === 0 ? null : affectedRows[0];
  }

  /**
   * Deletes a hive inspection after verifying its ownership chain.
   */
  public async deleteHiveInspection(inspectionId: string, majorInspectionId: string, locationId: string, userId: string, hiveId?: string): Promise<boolean> {
    const inspection = await this._hiveInspectionRepository.findHiveInspectionByMajorInspectionLocationAndUser(inspectionId, majorInspectionId, locationId, userId);
    if (!inspection) return false;
    if (hiveId && inspection.hive_id !== hiveId) return false;

    const deletedRows = await this._hiveInspectionRepository.delete(inspectionId);
    return deletedRows > 0;
  }

  public async getHiveInspectionsByMajorInspectionId(majorInspectionId: string, locationId: string, userId: string): Promise<HiveInspectionServiceRetrievedDTO[] | null> {
    const isOwned = await this._majorInspectionService.checkMajorInspectionOwnership(majorInspectionId, locationId, userId);
    if (!isOwned) return null;

    return this._hiveInspectionRepository.findAllByMajorInspectionId(majorInspectionId);
  }

  /**
   * Checks ownership through Location → MajorInspection → HiveInspection.
   */
  public async checkHiveInspectionOwnership(hiveInspectionId: string, majorInspectionId: string, locationId: string, userId: string): Promise<boolean> {
    const inspection = await this._hiveInspectionRepository.findHiveInspectionByMajorInspectionLocationAndUser(hiveInspectionId, majorInspectionId, locationId, userId);
    return inspection !== null;
  }

  /**
   * Checks ownership through Location → Hive → HiveInspection.
   */
  public async checkHiveInspectionOwnershipInHive(inspectionId: string, hiveId: string, locationId: string, userId: string): Promise<boolean> {
    const inspection = await this._hiveInspectionRepository.findHiveInspectionByHiveLocationAndUser(inspectionId, hiveId, locationId, userId);
    return inspection !== null;
  }

  /**
   * Retrieves the complete history for one hive, optionally constrained by
   * inclusive ISO date boundaries. Ownership is checked independently of
   * inspection records so a hive with no history is still secured correctly.
   *
   * Returns null when the hive does not belong to the requested location/user.
   */
  public async getHiveInspectionHistory(
    hiveId: string,
    locationId: string,
    userId: string,
    startDate?: string,
    endDate?: string
  ): Promise<HiveInspectionServiceRetrievedDTO[] | null> {
    const ownsHive = await this._hiveInspectionRepository.findHiveByLocationAndUser(hiveId, locationId, userId);
    if (!ownsHive) return null;

    return this._hiveInspectionRepository.findAllByHiveId(hiveId, startDate, endDate);
  }
}
