// src/routes/locationRoutes.ts

import { Router } from 'express';
import Joi from 'joi';
import { isAuthenticated } from '#middleware/auth.js';
import { authorizeRole } from '#middleware/permission.js';
import { checkLocationOwnership } from '#middleware/ownership.js';
import { validate } from '#middleware/validation.js';
import { LocationController } from '#controllers/location-controller.js';
import { LocationService } from '#services/location-service.js';
import { LocationRepository } from '#repositories/implementations/location-repository.js';
import { sequelizeInstance as database } from '#database/connect.js';
import { LocationControllerUpdateInputDTO, LocationControllerCreateInputDTO } from '#controllers/dto/location-controller.dto.js';

import majorInspectionRouter from './major-inspection-routes.js';
import hiveRouter from './hive-routes.js';

const locationRouter = Router();

const locationRepository = new LocationRepository(database);
const locationService = new LocationService(locationRepository);
const locationController = new LocationController(locationService);

const createLocationSchema = Joi.object<LocationControllerCreateInputDTO>({
  name: Joi.string().trim().min(3).max(100).required(),
  address: Joi.string().trim().min(5).max(255).required(),
  latitude: Joi.number().min(-90).max(90).required(),
  longitude: Joi.number().min(-180).max(180).required(),
  notes: Joi.string().trim().max(500).allow(null, ''),
  country: Joi.string().trim().max(100).allow(null, ''),
});

const updateLocationSchema = Joi.object<LocationControllerUpdateInputDTO>({
  name: Joi.string().trim().min(3).max(100).optional(),
  address: Joi.string().trim().min(5).max(255).optional(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  notes: Joi.string().trim().max(500).allow(null, '').optional(),
  country: Joi.string().trim().max(100).allow(null, '').optional(),
  is_active: Joi.boolean().optional(),
});

const locationIdParamSchema = Joi.object({
  locationId: Joi.string().guid({ version: ['uuidv4'] }).required(),
});

const ownershipLocationMiddleware = checkLocationOwnership(locationService);

// Only beekeeper users and privileged staff may enter nested hive/inspection APIs.
// Ownership is required for regular users; admin and vet are handled by the middleware.
locationRouter.use(
  '/:locationId/major-inspections',
  isAuthenticated,
  authorizeRole(['user', 'admin', 'vet']),
  ownershipLocationMiddleware,
  majorInspectionRouter
);
locationRouter.use(
  '/:locationId/hives',
  isAuthenticated,
  authorizeRole(['user', 'admin', 'vet']),
  ownershipLocationMiddleware,
  hiveRouter
);

locationRouter.post(
  '/',
  isAuthenticated,
  authorizeRole(['user', 'admin']),
  validate({ body: createLocationSchema }),
  locationController.createLocation
);

locationRouter.get(
  '/map',
  isAuthenticated,
  authorizeRole(['spectator', 'admin', 'vet']),
  locationController.getMapData
);

locationRouter.get(
  '/',
  isAuthenticated,
  authorizeRole(['spectator', 'admin', 'vet', 'user']),
  locationController.getAllLocations
);

// A location is readable by all authenticated roles. The controller must return
// a role-appropriate projection; read access does not grant hive/inspection access.
locationRouter.get(
  '/:locationId',
  isAuthenticated,
  authorizeRole(['admin', 'vet', 'user', 'spectator']),
  validate({ params: locationIdParamSchema }),
  locationController.getLocationById
);

locationRouter.put(
  '/:locationId',
  isAuthenticated,
  authorizeRole(['admin', 'user']),
  validate({ params: locationIdParamSchema, body: updateLocationSchema }),
  ownershipLocationMiddleware,
  locationController.updateLocation
);

locationRouter.delete(
  '/:locationId',
  isAuthenticated,
  authorizeRole(['admin']),
  validate({ params: locationIdParamSchema }),
  ownershipLocationMiddleware,
  locationController.deleteLocation
);

export default locationRouter;
