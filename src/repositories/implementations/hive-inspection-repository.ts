import { Sequelize, Op } from 'sequelize';
import { IHiveInspectionRepository } from '../interfaces/i-hive-inspection-repository.js';
import { Hive_inspections } from '../../database/models-ts/hive-inspections.js';
import { Major_inspections } from '../../database/models-ts/major-inspections.js';
import { Hives } from '../../database/models-ts/hives.js';
import { Locations } from '../../database/models-ts/locations.js';
import { HiveInspectionServiceCreateDTO, HiveInspectionServiceRetrievedDTO, HiveInspectionServiceUpdateDTO } from '../../services/dto/hive-inspection-service.dto.js';

export class HiveInspectionRepository implements IHiveInspectionRepository {
  private readonly db: Sequelize;

  constructor(db: Sequelize) {
    this.db = db;
  }

  async create(inspection: HiveInspectionServiceCreateDTO): Promise<HiveInspectionServiceRetrievedDTO> {
    const newInspection = await Hive_inspections.create(inspection as any);
    return newInspection.toJSON() as HiveInspectionServiceRetrievedDTO;
  }

  async findById(inspectionId: string): Promise<HiveInspectionServiceRetrievedDTO | null> {
    const inspection = await Hive_inspections.findOne({ where: { hive_inspection_id: inspectionId } });
    return inspection ? (inspection.toJSON() as HiveInspectionServiceRetrievedDTO) : null;
  }

  async update(inspectionId: string, inspection: HiveInspectionServiceUpdateDTO): Promise<[number, HiveInspectionServiceRetrievedDTO[]]> {
    return this.db.transaction(async (t) => {
      const [updatedCount, updatedInspections] = await Hive_inspections.update(inspection, {
        where: { hive_inspection_id: inspectionId }, returning: true, transaction: t,
      });
      return [updatedCount, updatedInspections.map((insp) => insp.toJSON() as HiveInspectionServiceRetrievedDTO)];
    });
  }

  async delete(inspectionId: string): Promise<number> {
    return Hive_inspections.destroy({ where: { hive_inspection_id: inspectionId } });
  }

  async findByIdInMajorInspection(inspectionId: string, majorInspectionId: string): Promise<HiveInspectionServiceRetrievedDTO | null> {
    const inspection = await Hive_inspections.findOne({ where: { hive_inspection_id: inspectionId, major_inspection_id: majorInspectionId } });
    return inspection ? (inspection.toJSON() as HiveInspectionServiceRetrievedDTO) : null;
  }

  async findAllByMajorInspectionId(majorInspectionId: string): Promise<HiveInspectionServiceRetrievedDTO[]> {
    const inspections = await Hive_inspections.findAll({
      where: { major_inspection_id: majorInspectionId }, order: [['inspection_time', 'DESC']],
    });
    return inspections.map((inspection) => inspection.toJSON() as HiveInspectionServiceRetrievedDTO);
  }

  async updateInMajorInspection(
    inspectionId: string, majorInspectionId: string, inspection: HiveInspectionServiceUpdateDTO
  ): Promise<[number, HiveInspectionServiceRetrievedDTO[]]> {
    return this.db.transaction(async (t) => {
      const [updatedCount, updatedInspections] = await Hive_inspections.update(inspection, {
        where: { hive_inspection_id: inspectionId, major_inspection_id: majorInspectionId }, returning: true, transaction: t,
      });
      return [updatedCount, updatedInspections.map((item) => item.toJSON() as HiveInspectionServiceRetrievedDTO)];
    });
  }

  async deleteInMajorInspection(inspectionId: string, majorInspectionId: string): Promise<number> {
    return Hive_inspections.destroy({ where: { hive_inspection_id: inspectionId, major_inspection_id: majorInspectionId } });
  }

  /**
   * Returns a hive's inspections with optional inclusive date boundaries.
   * The DB column is a canonical YYYY-MM-DD string, therefore lexical
   * comparisons preserve chronological ordering.
   */
  async findAllByHiveId(hiveId: string, startDate?: string, endDate?: string): Promise<HiveInspectionServiceRetrievedDTO[]> {
    const inspectionDate: Record<symbol, string> = {};
    if (startDate) inspectionDate[Op.gte] = startDate;
    // inspection_date is PostgreSQL DATE / Sequelize DATEONLY, so compare
    // against the inclusive calendar date directly (not a timestamp string).
    if (endDate) inspectionDate[Op.lte] = endDate;

    // Op.gte / Op.lte are symbol keys, so Object.keys() would miss them.
    const majorInspectionWhere = startDate || endDate ? { inspection_date: inspectionDate } : undefined;
    const inspections = await Hive_inspections.findAll({
      where: { hive_id: hiveId },
      include: [{
        model: Major_inspections,
        as: 'hiveInspections_majorInspection',
        required: true,
        attributes: ['major_inspection_id', 'inspection_date', 'general_notes'],
        ...(majorInspectionWhere ? { where: majorInspectionWhere } : {}),
      }],
      order: [[{ model: Major_inspections, as: 'hiveInspections_majorInspection' }, 'inspection_date', 'DESC']],
    });
    return inspections.map((inspection) => inspection.toJSON() as HiveInspectionServiceRetrievedDTO);
  }

  async findAllByHiveIdAndDateRange(hiveId: string, startDate: Date, endDate: Date): Promise<HiveInspectionServiceRetrievedDTO[]> {
    return this.findAllByHiveId(hiveId, startDate.toISOString().slice(0, 10), endDate.toISOString().slice(0, 10));
  }

  async updateInHive(
    inspectionId: string, hiveId: string, inspection: HiveInspectionServiceUpdateDTO
  ): Promise<[number, HiveInspectionServiceRetrievedDTO[]]> {
    return this.db.transaction(async (t) => {
      const [updatedCount, updatedInspections] = await Hive_inspections.update(inspection, {
        where: { hive_inspection_id: inspectionId, hive_id: hiveId }, returning: true, transaction: t,
      });
      return [updatedCount, updatedInspections.map((item) => item.toJSON() as HiveInspectionServiceRetrievedDTO)];
    });
  }

  async deleteInHive(inspectionId: string, hiveId: string): Promise<number> {
    return Hive_inspections.destroy({ where: { hive_inspection_id: inspectionId, hive_id: hiveId } });
  }

  async findHiveByLocationAndUser(hiveId: string, locationId: string, userId: string): Promise<boolean> {
    const hive = await Hives.findOne({
      where: { hive_id: hiveId, location_id: locationId },
      include: [{
        model: Locations,
        as: 'hives_location',
        required: true,
        where: { location_id: locationId, user_id: userId },
        attributes: [],
      }],
      attributes: ['hive_id'],
    });
    return hive !== null;
  }

  async findHiveByLocation(hiveId: string, locationId: string): Promise<boolean> {
    const hive = await Hives.findOne({
      where: { hive_id: hiveId, location_id: locationId },
      attributes: ['hive_id'],
    });
    return hive !== null;
  }

  async findHiveInspectionByMajorInspectionLocationAndUser(
    hiveInspectionId: string, majorInspectionId: string, locationId: string, userId: string
  ): Promise<HiveInspectionServiceRetrievedDTO | null> {
    const inspection = await Hive_inspections.findOne({
      where: { hive_inspection_id: hiveInspectionId },
      include: [{
        model: Major_inspections,
        as: 'hiveInspections_majorInspection',
        required: true,
        where: { major_inspection_id: majorInspectionId },
        include: [{
          model: Locations, as: 'majorInspection_location', required: true,
          where: { location_id: locationId, user_id: userId }, attributes: [],
        }],
        attributes: [],
      }],
    });
    return inspection ? (inspection.toJSON() as HiveInspectionServiceRetrievedDTO) : null;
  }

  async findHiveInspectionByHiveLocationAndUser(
    inspectionId: string, hiveId: string, locationId: string, userId: string
  ): Promise<HiveInspectionServiceRetrievedDTO | null> {
    const inspection = await Hive_inspections.findOne({
      where: { hive_inspection_id: inspectionId, hive_id: hiveId },
      include: [{
        model: Hives, as: 'hiveInspections_hive', required: true, attributes: [],
        include: [{
          model: Locations, as: 'hives_location', required: true,
          where: { location_id: locationId, user_id: userId }, attributes: [],
        }],
      }],
    });
    return inspection ? (inspection.toJSON() as HiveInspectionServiceRetrievedDTO) : null;
  }
}
