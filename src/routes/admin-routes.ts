// filepath: src/routes/adminRoutes.ts
import { Router } from 'express';
import { AdminController } from '#controllers/admin-controller.js';
import { AdminService } from '#services/admin-service.js';
import { AdminRepository } from '#repositories/implementations/admin-repository.js';
import { isAuthenticated } from '#middleware/auth.js';
import { authorizeRole } from '#middleware/permission.js';
import { validate } from '#middleware/validation.js';
import Joi from 'joi';

const adminRouter = Router();

// Initialize the layers (Dependency Injection)
const adminService = new AdminService(new AdminRepository());
const adminController = new AdminController(adminService);

/** definitions of input schemas for validation */

export const roleIdParamSchema = Joi.object({
  role_id: Joi.number().integer().positive().required().messages({
    'number.base': 'Role ID must be a number',
    'any.required': 'Role ID path parameter is required',
  }),
});
export const userIdParamSchema = Joi.object({
  user_id: Joi.string().uuid().required().messages({
    'string.guid': 'User ID must be a valid UUID',
    'any.required': 'User ID is required',
  }),
});

// Schema for assign/update user-role request body
export const assignUserRoleSchema = Joi.object({
  user_id: Joi.string().uuid().required().messages({
    'string.guid': 'User ID must be a valid UUID',
    'any.required': 'User ID is required',
  }),
  role_id: Joi.number().integer().positive().required().messages({
    'any.required': 'Role ID is required',
  }),
});

/**
 * BIG PICTURE: All routes in this file are protected.
 * 1. User must be logged in (isAuthenticated) [cite: 2411]
 * 2. User must have 'admin' role (authorizeRole) [cite: 2412]
 */
adminRouter.use(isAuthenticated, authorizeRole(['admin']));

// --- Role Management ---
// GET /api/v1/admin/roles - View all roles
adminRouter.get('/roles', adminController.getAllRoles);

// --- User & User-Role Management ---
// GET /api/v1/admin/users - View all users with their roles
adminRouter.get('/users', adminController.getAllUsersWithRoles);

// GET /api/v1/admin/users/:user_id - View specific user details
adminRouter.get('/users/:user_id', validate({ params: userIdParamSchema }), adminController.getUserById);

adminRouter.get('/user-roles/:role_id', validate({ params: roleIdParamSchema }), adminController.getAllUsersWithThatRole);

// POST /api/v1/admin/user-roles - Assign a role to a user
adminRouter.post('/user-roles', validate({ body: assignUserRoleSchema }), adminController.assignRoleToUser);

// // PUT /api/v1/admin/user-roles/:id - Update a user-role relation (e.g., changing level)
// adminRouter.put('/user-roles', validate({ body: assignUserRoleSchema }), adminController.updateUserRole); // is basically the same as POST

// DELETE /api/v1/admin/user-roles/:role_id - Remove a role from a user
adminRouter.delete('/user-roles', validate({ body: assignUserRoleSchema }), adminController.removeRoleFromUser);

export default adminRouter;
