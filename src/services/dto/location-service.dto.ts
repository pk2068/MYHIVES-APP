import { locationsAttributes } from '../../database/models-ts/locations.js';

// Location domain types - for creating, updating, and retrieving location data.
export type LocationServiceCreateDTO = Omit<locationsAttributes, 'location_id' | 'created_at' | 'updated_at'>;
export type LocationServiceUpdateDTO = Partial<Omit<LocationServiceCreateDTO, 'user_id'>>;
export type LocationServiceRetrievedDTO = locationsAttributes;

/** A location enriched with public summary data, never individual hive records. */
export type LocationServiceWithSummaryDTO = LocationServiceRetrievedDTO & {
  owner_username: string | null;
  active_hive_count: number;
};
