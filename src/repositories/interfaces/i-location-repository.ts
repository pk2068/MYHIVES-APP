import {
  LocationServiceCreateDTO,
  LocationServiceUpdateDTO,
  LocationServiceRetrievedDTO,
  LocationServiceWithSummaryDTO,
} from '../../services/dto/location-service.dto.js';

export interface ILocationRepository {
  create(location: LocationServiceCreateDTO): Promise<LocationServiceRetrievedDTO>;
  findById(id: string): Promise<LocationServiceRetrievedDTO | null>;
  findAllByUserId(userId: string): Promise<LocationServiceRetrievedDTO[]>;
  findAllWithSummary(): Promise<LocationServiceWithSummaryDTO[]>;
  findByIdWithSummary(id: string): Promise<LocationServiceWithSummaryDTO | null>;
  update(id: string, location: LocationServiceUpdateDTO): Promise<[number, LocationServiceRetrievedDTO[]]>;
  delete(id: string): Promise<number>;
}
