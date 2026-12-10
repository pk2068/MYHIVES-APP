import { QueryTypes, Sequelize } from 'sequelize';
import { ILocationRepository } from '../interfaces/i-location-repository.js';
import { Locations } from '../../database/models-ts/locations.js';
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

  async update(id: string, location: LocationServiceUpdateDTO): Promise<[number, LocationServiceRetrievedDTO[]]> {
    return this.db.transaction(async (t) => {
      const [updatedCount, updatedLocations] = await Locations.update(location, {
        where: { location_id: id },
        returning: true,
        transaction: t,
      });

      if (updatedCount > 1) {
        throw new Error('Concurrency failure: More than one location record updated.');
      }

      return [updatedCount, updatedLocations.map((loc) => loc.toJSON() as LocationServiceRetrievedDTO)];
    });
  }

  async delete(id: string): Promise<number> {
    return Locations.destroy({ where: { location_id: id } });
  }
}
