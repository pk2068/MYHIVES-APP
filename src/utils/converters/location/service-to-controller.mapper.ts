import { LocationServiceRetrievedDTO, LocationServiceWithSummaryDTO } from '../../../services/dto/location-service.dto.js';
import { LocationControllerOutputDTO, LocationControllerListOutputDTO, LocationControllerLocationDTO } from '../../../controllers/dto/location-controller.dto.js';

export class LocationServiceToControllerMapper {
  private static parseNumber(value: string | number | undefined): number | undefined {
    if (value === undefined || value === null) return undefined;
    const n = typeof value === 'string' ? parseFloat(value) : value;
    return Number.isNaN(Number(n)) ? undefined : Number(n);
  }

  static toControllerOutputDTO(
    serviceDTO: LocationServiceRetrievedDTO | LocationServiceWithSummaryDTO,
    message: string,
    success = true
  ): LocationControllerOutputDTO {
    const summary = serviceDTO as LocationServiceWithSummaryDTO;
    const location: LocationControllerLocationDTO = {
      id: serviceDTO.location_id ?? '',
      userId: serviceDTO.user_id,
      name: serviceDTO.name,
      address: serviceDTO.address,
      country: serviceDTO.country,
      latitude: this.parseNumber(serviceDTO.latitude),
      longitude: this.parseNumber(serviceDTO.longitude),
      description: serviceDTO.notes,
      createdAt: serviceDTO.created_at ? String(serviceDTO.created_at) : undefined,
      updatedAt: serviceDTO.updated_at ? String(serviceDTO.updated_at) : undefined,
    };

    if ('owner_username' in summary) location.ownerUsername = summary.owner_username;
    if ('active_hive_count' in summary) location.activeHiveCount = Number(summary.active_hive_count ?? 0);

    return { success, message, location };
  }

  static toControllerListOutputDTO(
    serviceDTOs: Array<LocationServiceRetrievedDTO | LocationServiceWithSummaryDTO>,
    message: string,
    success = true
  ): LocationControllerListOutputDTO {
    return {
      success,
      message: message ?? 'Locations retrieved successfully!',
      locations: serviceDTOs.map((dto) => this.toControllerOutputDTO(dto, message, success).location),
    };
  }
}
