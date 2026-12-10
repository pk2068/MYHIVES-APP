/* Routes for hives and hive inspection history. */
import { Router } from 'express';
import Joi from 'joi';
import { HiveController } from '#controllers/hive-controller.js';
import { HiveRepository } from '#repositories/implementations/hive-repository.js';
import { HiveService } from '#services/hive-service.js';
import { authorizeRole } from '#middleware/permission.js';
import { sequelizeInstance as database } from '#database/connect.js';
import { validate } from '#middleware/validation.js';
import { HiveControllerCreateStrongDTO, HiveControllerUpdateDTO } from '#controllers/dto/hive-controller.dto.js';
import { HiveInspectionService } from '#services/hive-inspection-service.js';
import { MajorInspectionService } from '#services/major-inspection-service.js';
import { HiveInspectionController } from '#controllers/hive-inspection-controller.js';
import { HiveInspectionRepository } from '#repositories/implementations/hive-inspection-repository.js';
import { MajorInspectionRepository } from '#repositories/implementations/major-inspection-repository.js';

const hiveRouter = Router({ mergeParams: true });

const hiveRepository = new HiveRepository(database);
const hiveService = new HiveService(hiveRepository);
const hiveController = new HiveController(hiveService);

// History endpoint has its own controller/service instance. The CRUD router
// remains mounted under major-inspections and is deliberately not reused here.
const hiveInspectionRepository = new HiveInspectionRepository(database);
const majorInspectionRepository = new MajorInspectionRepository(database);
const majorInspectionService = new MajorInspectionService(majorInspectionRepository);
const hiveInspectionService = new HiveInspectionService(hiveInspectionRepository, majorInspectionService);
const hiveInspectionController = new HiveInspectionController(hiveInspectionService);

const createHivesBodySchema = Joi.object<HiveControllerCreateStrongDTO>({
  hive_name: Joi.string().min(2).max(50).required(),
  description: Joi.string().min(2).max(200).required(),
  is_active: Joi.boolean().required(),
});

const updateHivesBodySchema = Joi.object<HiveControllerUpdateDTO>({
  hive_name: Joi.string().min(2).max(50).optional(),
  description: Joi.string().min(2).max(200).optional(),
  is_active: Joi.boolean().optional(),
});

const createHiveParamSchema = Joi.object({
  locationId: Joi.string().guid({ version: ['uuidv4'] }).required(),
});

const updateHiveParamSchema = Joi.object({
  locationId: Joi.string().guid({ version: ['uuidv4'] }).required(),
  hive_id: Joi.string().guid({ version: ['uuidv4'] }).required(),
});

const hiveHistoryParamsSchema = updateHiveParamSchema;

const isValidCalendarDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

const hiveHistoryQuerySchema = Joi.object({
  startDate: Joi.string().custom((value, helpers) => isValidCalendarDate(value) ? value : helpers.error('any.invalid')).optional()
    .messages({ 'any.invalid': 'startDate must be a valid date in YYYY-MM-DD format.' }),
  endDate: Joi.string().custom((value, helpers) => isValidCalendarDate(value) ? value : helpers.error('any.invalid')).optional()
    .messages({ 'any.invalid': 'endDate must be a valid date in YYYY-MM-DD format.' }),
}).custom((value, helpers) => {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    return helpers.error('any.invalid');
  }
  return value;
}).messages({ 'any.invalid': 'endDate must be on or after startDate.' });

hiveRouter.get(
  '/:hive_id/inspections',
  authorizeRole(['admin', 'vet', 'user']),
  validate({ params: hiveHistoryParamsSchema, query: hiveHistoryQuerySchema }),
  hiveInspectionController.getHiveInspectionHistory
);

// GET /api/v1/locations/:locationId/hives
hiveRouter.get('/', authorizeRole(['admin', 'vet', 'user']), validate({ params: createHiveParamSchema }), hiveController.getAllHives);
hiveRouter.post('/', authorizeRole(['user', 'admin']), validate({ params: createHiveParamSchema, body: createHivesBodySchema }), hiveController.createHive);
hiveRouter.get('/:hive_id', authorizeRole(['admin', 'vet', 'user']), validate({ params: updateHiveParamSchema }), hiveController.getHiveById);
hiveRouter.put('/:hive_id', authorizeRole(['user', 'admin']), validate({ params: updateHiveParamSchema, body: updateHivesBodySchema }), hiveController.updateHive);
hiveRouter.delete('/:hive_id', authorizeRole(['user', 'admin']), validate({ params: updateHiveParamSchema }), hiveController.deleteHive);
hiveRouter.delete('/', authorizeRole(['user', 'admin']), validate({ params: createHiveParamSchema }), hiveController.deleteAllHives);

export default hiveRouter;
