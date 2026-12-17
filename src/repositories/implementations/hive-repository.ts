import { Sequelize } from 'sequelize';
import { IHiveRepository } from '../interfaces/i-hive-repository.js';
import { Hives } from '../../database/models-ts/hives.js';
import type { hivesAttributes } from '../../database/models-ts/hives.js';
import { HiveServiceCreateDTO, HiveServiceUpdateDTO, HiveServiceRetrievedDTO } from '../../services/dto/hive-service.dto.js';

/**
 * Concrete Hive repository.
 *
 * Note: This file provides a pragmatic implementation using Prisma.
 * The exported instance is asserted to IHiveRepository to match your interface
 * even if the exact method signatures differ from this example.
 */
function toHiveServiceDTO(hive: Hives): HiveServiceRetrievedDTO {
  const result = hive.toJSON() as hivesAttributes;
  delete result.deactivated_by_location;
  return result;
}

export class HiveRepository implements IHiveRepository {
  private readonly db: Sequelize; // Dependency for Sequelize instance (for transactions)

  constructor(db: Sequelize) {
    this.db = db;
  }

  async create(hiveData: HiveServiceCreateDTO): Promise<HiveServiceRetrievedDTO> {
    // Never accept the internal provenance marker from an API payload.
    const newHive = await Hives.create({ ...hiveData, deactivated_by_location: false });
    return toHiveServiceDTO(newHive);
  }

  async update(id: string, hiveData: HiveServiceUpdateDTO, locationId?: string): Promise<[number, HiveServiceRetrievedDTO[]]> {
    return this.db.transaction(async (t) => {
      // Any direct activation/deactivation is an independent hive decision,
      // not a location-driven transition.
      // Ignore the internal marker even if an untyped request body contains it.
      const safeHiveData = {
        ...hiveData,
      } as HiveServiceUpdateDTO & { deactivated_by_location?: boolean };
      delete safeHiveData.deactivated_by_location;
      const updateData = {
        ...safeHiveData,
        ...(hiveData.is_active !== undefined ? { deactivated_by_location: false } : {}),
      };
      const [updatedCount, [updatedHive]] = await Hives.update(updateData, {
        where: locationId ? { hive_id: id, location_id: locationId } : { hive_id: id },
        returning: true,
        transaction: t,
      });
      return [updatedCount, updatedCount > 0 ? [toHiveServiceDTO(updatedHive)] : []];
    });
  }

  async findById(hiveId: string, locationId?: string): Promise<HiveServiceRetrievedDTO | null> {
    if (locationId) {
      const hiveWithLocation = await Hives.findOne({
        where: {
          hive_id: hiveId,
          location_id: locationId,
        },
      });
      return hiveWithLocation ? toHiveServiceDTO(hiveWithLocation) : null;
    } else {
      const hive = await Hives.findByPk(hiveId);
      return hive ? toHiveServiceDTO(hive) : null;
    }
  }

  async findAllByLocationId(locationId: string): Promise<HiveServiceRetrievedDTO[]> {
    const allHives = await Hives.findAll({ where: { location_id: locationId } });
    return allHives.map(toHiveServiceDTO);
  }

  async delete(id: string, locationId?: string): Promise<number> {
    const whereCondition = locationId ? { hive_id: id, location_id: locationId } : { hive_id: id };

    const deletedCount: number = await Hives.destroy({ where: whereCondition });
    return deletedCount;
  }

  async deleteAll(locationId: string): Promise<number> {
    const deletedCount: number = await Hives.destroy({ where: { location_id: locationId } });
    return deletedCount;
  }
}
