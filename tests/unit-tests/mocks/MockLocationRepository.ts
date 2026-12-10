import { vi, MockedFunction } from 'vitest';
import { ILocationRepository } from '../../../src/repositories/interfaces/i-location-repository.js';
import {
  LocationServiceCreateDTO,
  LocationServiceUpdateDTO,
  LocationServiceRetrievedDTO,
  LocationServiceWithSummaryDTO,
} from '../../../src/services/dto/location-service.dto.js';

export const mockUserId = '123e4567-e89b-12d3-a456-426614174000';
export const mockLocationId = '987c6543-f21a-4d9e-b876-1937c48f2111';

export const mockLocation: LocationServiceRetrievedDTO = {
  location_id: mockLocationId,
  user_id: mockUserId,
  name: 'Backyard Apiary',
  address: '123 Bee Lane',
  latitude: '46.0',
  longitude: '14.5',
  created_at: new Date('2025-01-01T10:00:00Z'),
  updated_at: new Date('2025-01-01T10:00:00Z'),
};

export const mockLocationWithSummary: LocationServiceWithSummaryDTO = {
  ...mockLocation,
  owner_username: 'beekeeper',
  active_hive_count: 3,
};

export class MockLocationRepository implements ILocationRepository {
  static mockLocation = mockLocation;
  static mockUserId = mockUserId;
  static mockLocationId = mockLocationId;

  create: MockedFunction<(location: LocationServiceCreateDTO) => Promise<LocationServiceRetrievedDTO>> = vi.fn();
  findById: MockedFunction<(id: string) => Promise<LocationServiceRetrievedDTO | null>> = vi.fn();
  findAllByUserId: MockedFunction<(userId: string) => Promise<LocationServiceRetrievedDTO[]>> = vi.fn();
  findAllWithSummary: MockedFunction<() => Promise<LocationServiceWithSummaryDTO[]>> = vi.fn();
  findByIdWithSummary: MockedFunction<(id: string) => Promise<LocationServiceWithSummaryDTO | null>> = vi.fn();
  update: MockedFunction<(id: string, location: LocationServiceUpdateDTO) => Promise<[number, LocationServiceRetrievedDTO[]]>> = vi.fn();
  delete: MockedFunction<(id: string) => Promise<number>> = vi.fn();

  static createMockInstance(): MockLocationRepository {
    return new MockLocationRepository();
  }
}
