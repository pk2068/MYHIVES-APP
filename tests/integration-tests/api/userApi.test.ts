// filepath: tests/integration-tests/api/userApi.test.ts
import { describe, it, expect } from '@jest/globals';
import request from 'supertest';
import app from '../../../src/appExpressInstance.js';

describe('POST & GET /api/v1/auth Integration Tests (db_test)', () => {
  const testUserPayload = {
    username: 'api_beekeeper',
    email: 'api@myhives.com',
    password: 'SecurePassword123!',
  };

  it('should register a new user and return HTTP 201 Created', async () => {
    const response = await request(app).post('/api/v1/auth/register').send(testUserPayload).set('Accept', 'application/json');

    // Assertions matching AuthController.register response output
    expect(response.status).toBe(201);
    expect(response.body).toHaveProperty('success', true);
    expect(response.body.user).toHaveProperty('id');
    expect(response.body.user.email).toBe(testUserPayload.email);
    expect(response.body.user.username).toBe(testUserPayload.username);
  });

  // it('should return 400 Bad Request if mandatory fields are missing', async () => {
  //   // Missing email & password
  //   const response = await request(app).post('/api/v1/auth/register').send({ username: 'invalid_user' });

  //   expect(response.status).toBe(400);
  // });

  // it('should return 409 Conflict when registering an existing user email', async () => {
  //   // First registration
  //   await request(app).post('/api/v1/auth/register').send(testUserPayload);

  //   // Duplicate registration attempt
  //   const duplicateResponse = await request(app).post('/api/v1/auth/register').send(testUserPayload);

  //   expect(duplicateResponse.status).toBe(409);
  // });

  it('should login an existing user and return a JWT token', async () => {
    // 1. Register user
    await request(app).post('/api/v1/auth/register').send(testUserPayload);

    // 2. Login
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: testUserPayload.email,
      password: testUserPayload.password,
    });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body).toHaveProperty('token');
    expect(loginResponse.body.user.email).toBe(testUserPayload.email);
  });

  // it('should fetch the current user profile via GET /api/v1/auth/me when authenticated', async () => {
  //   // 1. Register
  //   await request(app).post('/api/v1/auth/register').send(testUserPayload);

  //   // 2. Login to extract JWT
  //   const loginRes = await request(app).post('/api/v1/auth/login').send({
  //     email: testUserPayload.email,
  //     password: testUserPayload.password,
  //   });

  //   const token = loginRes.body.token;

  //   // 3. Get profile using Bearer Authorization token header
  //   const profileRes = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

  //   expect(profileRes.status).toBe(200);
  //   expect(profileRes.body.success).toBe(true);
  //   expect(profileRes.body.user.email).toBe(testUserPayload.email);
  //   expect(profileRes.body.user).not.toHaveProperty('password_hash');
  // });

  // it('should return 401 Unauthorized when accessing /api/v1/auth/me without token', async () => {
  //   const response = await request(app).get('/api/v1/auth/me');

  //   expect(response.status).toBe(401);
  // });
});
