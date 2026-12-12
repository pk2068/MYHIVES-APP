// filepath: tests/integration/admin-routes.test.ts
import request from 'supertest';
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import app from '../../../src/appExpressInstance.js';
import { sequelizeInstance } from '#database/connect.js';
import { Users } from '#database/models-ts/users.js';
import { Roles } from '#database/models-ts/roles.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { generateToken } from '#utils/jwt.js';
import config from '#config/index.js';

// 1. Get credentials from environment variables (with fallback defaults)
const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'admin@beehive.com';
const rawPassword = process.env.INITIAL_ADMIN_PASSWORD || 'AdminPassword123!';
const adminUsername = process.env.INITIAL_ADMIN_USERNAME || 'SystemAdmin';

describe('Admin Routes Integration Tests (/api/v1/admin)', () => {
  let adminToken: string;
  let regularToken: string;
  let adminUserId: string;
  let regularUserId: string;
  let targetUserId: string;
  let testRoleId: number;

  beforeAll(async () => {
    // 1. Ensure test database models are ready
    await sequelizeInstance.sync({ force: true });

    await UserRoles.destroy({ truncate: true, cascade: true });
    await Users.destroy({ truncate: true, cascade: true });
    await Roles.destroy({ truncate: true, cascade: true });

    // 2. Fetch or create roles
    const [adminRole, adminCreated] = await Roles.findOrCreate({
      where: { role_name: 'admin' },
      defaults: { role_name: 'admin', is_active: true, description: 'Administrator test role' }, // only used when creating
    });

    const [userRole, userCreated] = await Roles.findOrCreate({
      where: { role_name: 'user' },
      defaults: { role_name: 'user', is_active: true, description: 'Regular user test role' }, // only used when creating
    });

    testRoleId = userRole.role_id!;

    // 3. Create an Admin User and its role association
    const [adminUser, adminUserCreated] = await Users.findOrCreate({
      where: { email: adminEmail },
      defaults: { username: adminUsername, email: adminEmail, password_hash: 'hashedpassword', is_active: true },
    });
    adminUserId = adminUser.user_id!;

    const [adminUserRole, adminUserRoleCreated] = await UserRoles.findOrCreate({
      where: { user_id: adminUserId, role_id: adminRole.role_id! },
      defaults: { user_id: adminUserId, role_id: adminRole.role_id! },
    });

    // 4. Create a Regular (Non-Admin) User
    const [regularUser, regularUserCreated] = await Users.findOrCreate({
      where: { email: 'regular@test.com' },
      defaults: {
        username: 'regular_test',
        email: 'regular@test.com',
        password_hash: 'hashedpassword',
        is_active: true,
      },
    });
    regularUserId = regularUser.user_id!;
    await UserRoles.findOrCreate({
      where: { user_id: regularUserId, role_id: userRole.role_id! },
      defaults: { user_id: regularUserId, role_id: userRole.role_id! },
    });

    // 5. Create a Target User for assigning/removing roles
    const [targetUser, targetUserCreated] = await Users.findOrCreate({
      where: { email: 'target@test.com' },
      defaults: {
        username: 'target_test',
        email: 'target@test.com',
        password_hash: 'hashedpassword',
        is_active: true,
      },
    });
    targetUserId = targetUser.user_id!;

    // 6. Generate access tokens
    adminToken = generateToken({
      userId: adminUserId,
      username: adminUser.username,
      roles: 'admin',
    });

    regularToken = generateToken({
      userId: regularUserId,
      username: regularUser.username,
      roles: 'user',
    });
  });

  afterAll(async () => {
    // Users.destroy();
    // Roles.destroy();
    // UserRoles.destroy();
    await sequelizeInstance.close();
  });

  describe('POST /api/v1/admin/user-roles', () => {
    it('T1 : should return 401 Unauthorized if no token is provided', async () => {
      const res = await request(app).post('/api/v1/admin/user-roles').send({ user_id: targetUserId, role_id: testRoleId });

      expect(res.status).toBe(401);
    });

    it('T2 : should return 403 Forbidden if a non-admin user attempts to assign a role', async () => {
      const res = await request(app).post('/api/v1/admin/user-roles').set('Authorization', `Bearer ${regularToken}`).send({ user_id: targetUserId, role_id: testRoleId });

      expect(res.status).toBe(403);
    });

    it('rejects a role assignment when role_id is missing', async () => {
      const res = await request(app).post('/api/v1/admin/user-roles')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ user_id: targetUserId });

      expect(res.status).toBe(400);
    });

    it('T3 : should allow an admin to successfully post/link a user to a role', async () => {
      const res = await request(app).post('/api/v1/admin/user-roles').set('Authorization', `Bearer ${adminToken}`).send({ user_id: targetUserId, role_id: testRoleId });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      // Database verification
      const record = await UserRoles.findOne({
        where: { user_id: targetUserId, role_id: testRoleId },
      });
      expect(record).not.toBeNull();
    });
  });

  describe('DELETE /api/v1/admin/user-roles', () => {
    it('T4 : should return 403 Forbidden if a non-admin user attempts to delete a role assignment', async () => {
      const res = await request(app).delete('/api/v1/admin/user-roles').set('Authorization', `Bearer ${regularToken}`).send({ user_id: targetUserId, role_id: testRoleId });

      expect(res.status).toBe(403);
    });

    it('T5 : should allow an admin to successfully remove/delete a user-role record', async () => {
      const res = await request(app).delete('/api/v1/admin/user-roles').set('Authorization', `Bearer ${adminToken}`).send({ user_id: targetUserId, role_id: testRoleId });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Database verification
      const record = await UserRoles.findOne({
        where: { user_id: targetUserId, role_id: testRoleId },
      });
      expect(record).toBeNull();
    });
  });

  describe('GET /api/v1/admin/users/:user_id', () => {
    it('returns the requested user details without exposing the password hash', async () => {
      const res = await request(app).get(`/api/v1/admin/users/${targetUserId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user_id).toBe(targetUserId);
      expect(res.body.data).not.toHaveProperty('password_hash');
    });
  });

  describe('CORS preflight', () => {
    it('allows PATCH for the metadata status endpoint', async () => {
      const res = await request(app).options('/api/v1/metadata/queen_statuses/1/status')
        .set('Origin', config.frontendUrl)
        .set('Access-Control-Request-Method', 'PATCH');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe(config.frontendUrl);
      expect(res.headers['access-control-allow-methods']).toContain('PATCH');
    });
  });
});
