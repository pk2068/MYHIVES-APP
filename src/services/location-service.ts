import { ILocationRepository } from '../repositories/interfaces/i-location-repository.js';
import {
  LocationServiceRetrievedDTO,
  LocationServiceCreateDTO,
  LocationServiceUpdateDTO,
  LocationServiceWithSummaryDTO,
} from './dto/location-service.dto.js';
import { CustomError } from '../middleware/errorHandler.js';
import httpStatus from 'http-status';

export class LocationService {
  private readonly locationRepository: ILocationRepository;

  constructor(locationRepository: ILocationRepository) {
    this.locationRepository = locationRepository;
  }

  public async createLocation(locationData: LocationServiceCreateDTO): Promise<LocationServiceRetrievedDTO> {
    return this.locationRepository.create(locationData);
  }

  public async getAllLocationsByUserId(userId: string): Promise<LocationServiceRetrievedDTO[]> {
    return this.locationRepository.findAllByUserId(userId);
  }

  /** Returns all apiary locations with owner identity and active-hive aggregate. */
  public async getAllLocationsWithSummary(): Promise<LocationServiceWithSummaryDTO[]> {
    return this.locationRepository.findAllWithSummary();
  }

  public async getLocationById(locationId: string): Promise<LocationServiceRetrievedDTO | null> {
    return this.locationRepository.findById(locationId);
  }

  public async getLocationByIdWithSummary(locationId: string): Promise<LocationServiceWithSummaryDTO | null> {
    return this.locationRepository.findByIdWithSummary(locationId);
  }

  public async updateLocation(locationId: string, updateData: LocationServiceUpdateDTO): Promise<LocationServiceRetrievedDTO> {
    const existingLocation = await this.locationRepository.findById(locationId);
    if (!existingLocation) {
      const error = new Error('Location not found.') as CustomError;
      error.statusCode = httpStatus.NOT_FOUND;
      throw error;
    }

    const [updatedCount, updatedLocations] = await this.locationRepository.update(locationId, updateData);
    if (updatedCount > 1) {
      const error = new Error(`Failed to update location with ID ${locationId}. Concurrency issue suspected.`) as CustomError;
      error.statusCode = httpStatus.INTERNAL_SERVER_ERROR;
      throw error;
    }
    if (updatedCount === 0) {
      const error = new Error(`Location with ID ${locationId} not found during update.`) as CustomError;
      error.statusCode = httpStatus.NOT_FOUND;
      throw error;
    }
    return updatedLocations[0];
  }

  public async deleteLocation(locationId: string): Promise<number> {
    return this.locationRepository.delete(locationId);
  }

  public async checkLocationOwnership(locationId: string, userId: string): Promise<boolean> {
    const location = await this.locationRepository.findById(locationId);
    return location ? location.user_id === userId : false;
  }
}
