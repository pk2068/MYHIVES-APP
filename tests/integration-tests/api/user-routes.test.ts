// filepath: tests/integration-tests/api/user-routes.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../../src/appExpressInstance.js';
import { sequelizeInstance } from '#database/connect.js';
import { Users } from '#database/models-ts/users.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { Roles } from '#database/models-ts/roles.js';
import { seedRolesData } from '#database/seeders/initial-data.js';
import { generateRefreshToken } from '#utils/jwt.js';

describe('POST & GET /api/v1/auth Integration Tests (db_test)', () => {
  const testUserPayload = {
    username: 'api_beekeeper',
    email: 'api@myhives.com',
    password: 'SecurePassword123!',
  };

  beforeEach(async () => {
    // Keep authentication and role state isolated between tests.
    await sequelizeInstance.sync({ force: false });
    await seedRolesData();
    // await Users.destroy({ truncate: true, cascade: true });
    // await UserRoles.destroy({ truncate: true, cascade: true });
    // await Roles.destroy({ truncate: true, cascade: true });
  });

  it('U1 : should register a new user and return HTTP 201 Created', async () => {
    const response = await request(app).post('/api/v1/auth/register').send(testUserPayload).set('Accept', 'application/json');

    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty('success', true);
    expect(response.body.user).toHaveProperty('id');
    expect(response.body.user.email).toBe(testUserPayload.email);
    expect(response.body.user.username).toBe(testUserPayload.username);
  });

  it('should return 400 Bad Request if mandatory fields are missing', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({ username: 'invalid_user' });

    expect(response.status).toBe(400);
  });

  it('U2 : should return 409 Conflict when registering an existing user email', async () => {
    await request(app).post('/api/v1/auth/register').send(testUserPayload);
    const duplicateResponse = await request(app).post('/api/v1/auth/register').send(testUserPayload);

    expect(duplicateResponse.status).toBe(409);
  });

  it('U3 : should login an existing user and return a JWT token', async () => {
    await request(app).post('/api/v1/auth/register').send(testUserPayload);
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: testUserPayload.email,
      password: testUserPayload.password,
    });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body).toHaveProperty('token');
    expect(loginResponse.body.user.email).toBe(testUserPayload.email);
  });

  it('U4 : should fetch the current user profile via GET /api/v1/auth/me when authenticated', async () => {
    const mePayload = {
      username: 'api_beekeeper_me',
      email: 'me@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(mePayload);
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: mePayload.email,
      password: mePayload.password,
    });
    const token = loginRes.body.token;
    const profileRes = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.success).toBe(true);
    expect(profileRes.body.user.email).toBe(mePayload.email);
    expect(profileRes.body.user).not.toHaveProperty('password_hash');
  });

  it('U5 : should return 401 Unauthorized when accessing /api/v1/auth/me without token', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
  it('U6 : should exchange a valid refresh token supplied in the x-refresh-token header', async () => {
    const refreshToken = generateRefreshToken({
      userId: '00000000-0000-4000-8000-000000000001',
      username: 'refresh_test_user',
      roles: 'user',
    });

    const response = await request(app).get('/api/v1/auth/refresh-token')
      .set('x-refresh-token', refreshToken);

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('accessToken');
  });

  });
});
