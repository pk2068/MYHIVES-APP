import { QueryTypes, Sequelize } from 'sequelize';
import { ILocationRepository } from '../interfaces/i-location-repository.js';
import { Locations } from '../../database/models-ts/locations.js';
import { Hives } from '../../database/models-ts/hives.js';
import {
  LocationServiceCreateDTO,
  LocationServiceUpdateDTO,
  LocationServiceRetrievedDTO,
  LocationServiceWithSummaryDTO,
} from '../../services/dto/location-service.dto.js';

export class LocationRepository implements ILocationRepository {
  private readonly db: Sequelize;

  constructor(db: Sequelize) {
    this.db = db;
  }

  async create(location: LocationServiceCreateDTO): Promise<LocationServiceRetrievedDTO> {
    const newLocation = await Locations.create(location);
    return newLocation.toJSON() as LocationServiceRetrievedDTO;
  }

  async findById(id: string): Promise<LocationServiceRetrievedDTO | null> {
    const location = await Locations.findByPk(id);
    return location ? (location.toJSON() as LocationServiceRetrievedDTO) : null;
  }

  async findAllByUserId(userId: string): Promise<LocationServiceRetrievedDTO[]> {
    const allLocations = await Locations.findAll({ where: { user_id: userId } });
    return allLocations.map((location) => location.toJSON() as LocationServiceRetrievedDTO);
  }

  /**
   * Returns location metadata plus an aggregate count of active hives.
   * The correlated subquery prevents row multiplication and does not expose hive records.
   */
  async findAllWithSummary(): Promise<LocationServiceWithSummaryDTO[]> {
    return this.db.query<LocationServiceWithSummaryDTO>(
      `SELECT
         l.*,
         u.username AS owner_username,
         (
           SELECT COUNT(*)::int
           FROM public.hives h
           WHERE h.location_id = l.location_id AND h.is_active = TRUE
         ) AS active_hive_count
       FROM public.locations l
       LEFT JOIN public.users u ON u.user_id = l.user_id
       ORDER BY l.name ASC`,
      { type: QueryTypes.SELECT }
    );
  }

  async findByIdWithSummary(id: string): Promise<LocationServiceWithSummaryDTO | null> {
    const rows = await this.db.query<LocationServiceWithSummaryDTO>(
      `SELECT
         l.*,
         u.username AS owner_username,
         (
           SELECT COUNT(*)::int
           FROM public.hives h
           WHERE h.location_id = l.location_id AND h.is_active = TRUE
         ) AS active_hive_count
       FROM public.locations l
       LEFT JOIN public.users u ON u.user_id = l.user_id
       WHERE l.location_id = :locationId
       LIMIT 1`,
      { replacements: { locationId: id }, type: QueryTypes.SELECT }
    );
    return rows[0] ?? null;
  }

  async update(id: string, locationData: LocationServiceUpdateDTO): Promise<[number, LocationServiceRetrievedDTO[]]> {
    return this.db.transaction(async (transaction) => {
      // Lock the location row so simultaneous updates cannot apply conflicting
      // hive activation/deactivation transitions.
      const currentLocation = await Locations.findByPk(id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!currentLocation) return [0, []] as [number, LocationServiceRetrievedDTO[]];

      const wasActive = currentLocation.is_active !== false;
      const willBeActive = locationData.is_active ?? wasActive;

      await currentLocation.update(locationData, { transaction });

      if (wasActive && !willBeActive) {
        // Only currently active hives are marked. Hives already inactive for
        // their own reasons must remain inactive after location reactivation.
        await Hives.update(
          { is_active: false, deactivated_by_location: true },
          {
            where: { location_id: id, is_active: true },
            transaction,
          },
        );
      } else if (!wasActive && willBeActive) {
        // Restore only hives deactivated by the previous location transition.
        await Hives.update(
          { is_active: true, deactivated_by_location: false },
          {
            where: { location_id: id, deactivated_by_location: true },
            transaction,
          },
        );
      }

      return [1, [currentLocation.toJSON() as LocationServiceRetrievedDTO]] as [number, LocationServiceRetrievedDTO[]];
    });
  }

  async delete(id: string): Promise<number> {
    return Locations.destroy({ where: { location_id: id } });
  }
}
