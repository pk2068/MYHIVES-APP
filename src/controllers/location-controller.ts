import { Request, Response, NextFunction } from 'express';
import { CustomError } from '../middleware/errorHandler.js';
import { LocationService } from '../services/location-service.js';
import { LocationControllerOutputDTO, LocationControllerListOutputDTO, LocationControllerCreateInputDTO, LocationControllerUpdateInputDTO } from './dto/location-controller.dto.js';
import { LocationServiceCreateDTO, LocationServiceRetrievedDTO, LocationServiceUpdateDTO } from '../services/dto/location-service.dto.js';
import { LocationServiceToControllerMapper } from '../utils/converters/location/service-to-controller.mapper.js';
import { LocationControllerToServiceMapper } from '../utils/converters/location/controller-to-service.mapper.js';
import { getCurrentUserRoles } from '../middleware/permission.js';
import httpStatus from 'http-status';

export class LocationController {
  private readonly _locationService: LocationService;

  constructor(locationService: LocationService) {
    this._locationService = locationService;
  }

  public createLocation = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }
      const incomingData: LocationControllerCreateInputDTO = req.body;
      const serviceData: LocationServiceCreateDTO =
        LocationControllerToServiceMapper.toServiceCreateDTO(incomingData, req.currentUser.id);
      const location: LocationServiceRetrievedDTO = await this._locationService.createLocation(serviceData);
      const responseData: LocationControllerOutputDTO =
        LocationServiceToControllerMapper.toControllerOutputDTO(location, 'Location created successfully!', true);
      res.status(httpStatus.CREATED).json(responseData);
    } catch (error) {
      next(error);
    }
  };

  public getAllLocations = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      // All roles receive a location summary. Only non-spectator roles receive
      // address, coordinates, notes and other full location details.
      const locations = await this._locationService.getAllLocationsWithSummary();
      const mapped = LocationServiceToControllerMapper.toControllerListOutputDTO(
        locations,
        'Locations retrieved successfully!',
        true
      );
      const roles = getCurrentUserRoles(req);
      const isSpectator = roles.includes('spectator') && !roles.some((role) => ['user', 'admin', 'vet'].includes(role));
      const responseData: LocationControllerListOutputDTO = isSpectator
        ? {
            ...mapped,
            locations: mapped.locations.map(({ id, userId, ownerUsername, activeHiveCount }) => ({
              id,
              userId,
              ownerUsername,
              activeHiveCount,
            })),
          }
        : mapped;

      res.status(httpStatus.OK).json(responseData);
    } catch (error) {
      next(error);
    }
  };

  public getLocationById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }
      const locationId = req.params.locationId;
      if (typeof locationId !== 'string') {
        const error = new Error('Invalid location ID.') as CustomError;
        error.statusCode = httpStatus.BAD_REQUEST;
        throw error;
      }

      const location = await this._locationService.getLocationByIdWithSummary(locationId);
      if (!location) {
        const error = new Error('Location not found.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }

      const mapped = LocationServiceToControllerMapper.toControllerOutputDTO(
        location,
        'Location retrieved successfully!',
        true
      );
      const roles = getCurrentUserRoles(req);
      const isSpectator = roles.includes('spectator') && !roles.some((role) => ['user', 'admin', 'vet'].includes(role));
      const responseData: LocationControllerOutputDTO = isSpectator
        ? {
            ...mapped,
            location: {
              id: mapped.location.id,
              userId: mapped.location.userId,
              ownerUsername: mapped.location.ownerUsername,
              activeHiveCount: mapped.location.activeHiveCount,
            },
          }
        : mapped;

      res.status(httpStatus.OK).json(responseData);
    } catch (error) {
      next(error);
    }
  };

  public updateLocation = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }
      const locationId = req.params.locationId;
      if (typeof locationId !== 'string') {
        const error = new Error('Invalid location ID.') as CustomError;
        error.statusCode = httpStatus.BAD_REQUEST;
        throw error;
      }

      const updateDataRaw: LocationControllerUpdateInputDTO = req.body;
      const updateData: LocationServiceUpdateDTO =
        LocationControllerToServiceMapper.toServiceUpdateDTO(updateDataRaw, req.currentUser.id);
      const updatedLocation = await this._locationService.updateLocation(locationId, updateData);
      const responseData = LocationServiceToControllerMapper.toControllerOutputDTO(
        updatedLocation,
        'Location updated successfully',
        true
      );
      res.status(httpStatus.OK).json(responseData);
    } catch (error) {
      next(error);
    }
  };

  public deleteLocation = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.currentUser?.id) {
        const error = new Error('Authentication required.') as CustomError;
        error.statusCode = httpStatus.UNAUTHORIZED;
        throw error;
      }

      const locationId = req.params.locationId;
      if (typeof locationId !== 'string') {
        const error = new Error('Invalid location ID.') as CustomError;
        error.statusCode = httpStatus.BAD_REQUEST;
        throw error;
      }
      const deleted = await this._locationService.deleteLocation(locationId);
      if (deleted === 0) {
        const error = new Error('Location not found.') as CustomError;
        error.statusCode = httpStatus.NOT_FOUND;
        throw error;
      }
      res.status(httpStatus.OK).json({ success: true, message: 'Location deleted successfully' });
    } catch (error) {
      next(error);
    }
  };

  public getMapData = async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Deliberately remains mock data; real map aggregation is a separate task.
      const mockMapData = [
        { id: 'loc1', latitude: 46.0569, longitude: 14.5058, hiveCount: 12, ownerUsername: 'SlovenianBeekeeper' },
        { id: 'loc2', latitude: 46.5547, longitude: 15.6459, hiveCount: 8, ownerUsername: 'ApiaryExplorer' },
      ];
      res.status(httpStatus.OK).json({ success: true, data: mockMapData });
    } catch (error) {
      next(error);
    }
  };
}
