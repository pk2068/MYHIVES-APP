import { hivesAttributes } from '#database/models-ts/hives.js';

// Input for creating a new hive (omits ID and timestamps)
export type HiveServiceCreateDTO = Omit<hivesAttributes, 'hive_id' | 'created_at' | 'updated_at' | 'deactivated_by_location'>;

// Input for updating a hive (all fields optional, omits foreign key and IDs)
export type HiveServiceUpdateDTO = Partial<HiveServiceCreateDTO>;

// Output/Retrieved DTO for a hive
// The location-deactivation provenance flag is internal and is never exposed by the API.
export type HiveServiceRetrievedDTO = Omit<hivesAttributes, 'deactivated_by_location'>;
