// DTOs for the Controller Layer (API input/output).
export interface LocationControllerCreateInputDTO {
  name: string;
  address?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  notes?: string;
}

export type LocationControllerUpdateInputDTO = Partial<LocationControllerCreateInputDTO & { is_active?: boolean }>;

export interface LocationControllerLocationDTO {
  id: string;
  userId: string;
  name?: string;
  address?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  ownerUsername?: string | null;
  activeHiveCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LocationControllerOutputDTO {
  success: boolean;
  message: string;
  location: LocationControllerLocationDTO;
}

export interface LocationControllerListOutputDTO {
  success: boolean;
  message: string;
  locations: LocationControllerLocationDTO[];
}
