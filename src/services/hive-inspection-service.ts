import { IHiveInspectionRepository } from '#repositories/interfaces/i-hive-inspection-repository.js';
import { MajorInspectionService } from './major-inspection-service.js';
import {
  HiveInspectionServiceCreateDTO,
  HiveInspectionServiceRetrievedDTO,
  HiveInspectionServiceUpdateDTO,
} from './dto/hive-inspection-service.dto.js';

export class HiveInspectionService {
  private _hiveInspectionRepository: IHiveInspectionRepository;
  private _majorInspectionService: MajorInspectionService;

  public constructor(hiveInspectionRepository: IHiveInspectionRepository, majorInspectionService: MajorInspectionService) {
    this._hiveInspectionRepository = hiveInspectionRepository;
    this._majorInspectionService = majorInspectionService;
  }

  public async createHiveInspection(
    inspectionData: HiveInspectionServiceCreateDTO,
    locationId: string,
    userId: string,
    canManageAll = false
  ): Promise<HiveInspectionServiceRetrievedDTO | null> {
    const majorInspectionExists = canManageAll
      ? await this._majorInspectionService.getMajorInspectionById(inspectionData.major_inspection_id, locationId)
      : await this._majorInspectionService.checkMajorInspectionOwnership(
          inspectionData.major_inspection_id, locationId, userId
        );
    if (!majorInspectionExists) return null;

    const hiveExistsInLocation = canManageAll
      ? await this._hiveInspectionRepository.findHiveByLocation(inspectionData.hive_id, locationId)
      : await this._hiveInspectionRepository.findHiveByLocationAndUser(inspectionData.hive_id, locationId, userId);
    if (!hiveExistsInLocation) return null;

    return this._hiveInspectionRepository.create(inspectionData);
  }

  public async getHiveInspectionsByHiveId(hiveId: string): Promise<HiveInspectionServiceRetrievedDTO[]> {
    return this._hiveInspectionRepository.findAllByHiveId(hiveId);
  }

  public async getHiveInspectionById(
    inspectionId: string,
    majorInspectionId?: string,
    locationId?: string,
    canReadAll = false
  ): Promise<HiveInspectionServiceRetrievedDTO | null> {
    if (!canReadAll) return this._hiveInspectionRepository.findById(inspectionId);
    if (!majorInspectionId || !locationId) return null;

    // Privileged read access still has to respect the resource hierarchy in the URL.
    const majorInspection = await this._majorInspectionService.getMajorInspectionById(majorInspectionId, locationId);
    if (!majorInspection) return null;
    return this._hiveInspectionRepository.findByIdInMajorInspection(inspectionId, majorInspectionId);
  }

  public async updateHiveInspection(
    inspectionId: string,
    updateData: HiveInspectionServiceUpdateDTO,
    majorInspectionId?: string,
    locationId?: string,
    canManageAll = false
  ): Promise<HiveInspectionServiceRetrievedDTO | null> {
    if (canManageAll) {
      if (!majorInspectionId || !locationId) return null;
      const majorInspection = await this._majorInspectionService.getMajorInspectionById(majorInspectionId, locationId);
      if (!majorInspection) return null;
    }
    const result = majorInspectionId
      ? await this._hiveInspectionRepository.updateInMajorInspection(inspectionId, majorInspectionId, updateData)
      : await this._hiveInspectionRepository.update(inspectionId, updateData);
    return result[0] === 0 ? null : result[1][0];
  }

  public async deleteHiveInspection(
    inspectionId: string,
    majorInspectionId: string,
    locationId: string,
    userId: string,
    hiveId?: string,
    canManageAll = false
  ): Promise<boolean> {
    if (canManageAll) {
      const majorInspection = await this._majorInspectionService.getMajorInspectionById(majorInspectionId, locationId);
      if (!majorInspection) return false;

      const inspection = await this._hiveInspectionRepository.findByIdInMajorInspection(inspectionId, majorInspectionId);
      if (!inspection || (hiveId && inspection.hive_id !== hiveId)) return false;

      return (await this._hiveInspectionRepository.deleteInMajorInspection(inspectionId, majorInspectionId)) > 0;
    }

    const inspection = await this._hiveInspectionRepository.findHiveInspectionByMajorInspectionLocationAndUser(
      inspectionId,
      majorInspectionId,
      locationId,
      userId
    );
    if (!inspection || (hiveId && inspection.hive_id !== hiveId)) return false;

    return (await this._hiveInspectionRepository.deleteInMajorInspection(inspectionId, majorInspectionId)) > 0;
  }

  public async getHiveInspectionsByMajorInspectionId(
    majorInspectionId: string,
    locationId: string,
    userId: string,
    canReadAll = false
  ): Promise<HiveInspectionServiceRetrievedDTO[] | null> {
    if (canReadAll) {
      const majorInspection = await this._majorInspectionService.getMajorInspectionById(majorInspectionId, locationId);
      if (!majorInspection) return null;
    } else {
      const isOwned = await this._majorInspectionService.checkMajorInspectionOwnership(majorInspectionId, locationId, userId);
      if (!isOwned) return null;
    }
    return this._hiveInspectionRepository.findAllByMajorInspectionId(majorInspectionId);
  }

  public async checkHiveInspectionOwnership(
    hiveInspectionId: string,
    majorInspectionId: string,
    locationId: string,
    userId: string
  ): Promise<boolean> {
    const inspection = await this._hiveInspectionRepository.findHiveInspectionByMajorInspectionLocationAndUser(
      hiveInspectionId,
      majorInspectionId,
      locationId,
      userId
    );
    return inspection !== null;
  }

  public async checkHiveInspectionOwnershipInHive(
    inspectionId: string,
    hiveId: string,
    locationId: string,
    userId: string
  ): Promise<boolean> {
    const inspection = await this._hiveInspectionRepository.findHiveInspectionByHiveLocationAndUser(
      inspectionId,
      hiveId,
      locationId,
      userId
    );
    return inspection !== null;
  }

  /**
   * Returns full history for a hive. User access is owner-scoped; admin/vet
   * access is global but still validates that the hive belongs to the URL location.
   */
  public async getHiveInspectionHistory(
    hiveId: string,
    locationId: string,
    userId: string,
    startDate?: string,
    endDate?: string,
    canReadAll = false
  ): Promise<HiveInspectionServiceRetrievedDTO[] | null> {
    const hiveExistsInLocation = canReadAll
      ? await this._hiveInspectionRepository.findHiveByLocation(hiveId, locationId)
      : await this._hiveInspectionRepository.findHiveByLocationAndUser(hiveId, locationId, userId);

    if (!hiveExistsInLocation) return null;
    return this._hiveInspectionRepository.findAllByHiveId(hiveId, startDate, endDate);
  }
}
