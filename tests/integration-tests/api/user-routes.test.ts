// filepath: tests/integration-tests/api/user-routes.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import request from 'supertest';
import app from '../../../src/appExpressInstance.js';
import { sequelizeInstance } from '#database/connect.js';
import { Users } from '#database/models-ts/users.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { Roles } from '#database/models-ts/roles.js';
import { seedRolesData } from '#database/seeders/initial-data.js';
import redisClient from '#utils/redis.js';


/**
 * Supertest's response header typings can expose Set-Cookie as a string,
 * while Node may return multiple Set-Cookie header values as an array.
 * Normalize both forms without an unsafe type assertion.
 */
const findSetCookie = (headers: unknown, cookieName: string): string | undefined => {
  if (typeof headers !== 'object' || headers === null) {
    return undefined;
  }

  const setCookieHeader = (headers as Record<string, unknown>)['set-cookie'];
  const cookieHeaders = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : typeof setCookieHeader === 'string'
      ? [setCookieHeader]
      : [];

  return cookieHeaders.find(
    (value): value is string =>
      typeof value === 'string' && value.startsWith(`${cookieName}=`),
  );
};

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
    expect(loginResponse.body).toHaveProperty('accessToken');
    expect(loginResponse.body.user.email).toBe(testUserPayload.email);
    const refreshCookie = findSetCookie(loginResponse.headers, 'refreshToken');
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('SameSite=Strict');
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
    const token = loginRes.body.accessToken;
    const profileRes = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

    expect(profileRes.status).toBe(200);
    expect(profileRes.body.success).toBe(true);
    expect(profileRes.body.user.email).toBe(mePayload.email);
    expect(profileRes.body.user).not.toHaveProperty('password_hash');
  });

  it('U5 : should return 401 Unauthorized when accessing /api/v1/auth/me without token', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
  });

  it('U6 : should rotate a refresh token issued during login and reject replay', async () => {
    const payload = {
      username: 'refresh_rotation_user',
      email: 'refresh-rotation@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(payload);
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: payload.email,
      password: payload.password,
    });

    expect(loginResponse.status).toBe(200);
    const initialCookie = findSetCookie(loginResponse.headers, 'refreshToken');
    expect(initialCookie).toBeDefined();
    const initialRefreshCookie = initialCookie!.split(';')[0];

    const refreshResponse = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', initialRefreshCookie);

    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.body).toHaveProperty('accessToken');
    const rotatedCookie = findSetCookie(refreshResponse.headers, 'refreshToken');
    expect(rotatedCookie).toBeDefined();
    expect(rotatedCookie!.split(';')[0]).not.toBe(initialRefreshCookie);

    const replayResponse = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', initialRefreshCookie);

    expect(replayResponse.status).toBe(401);
  });

  it('should allow only one concurrent refresh and must not clear the winning rotated cookie', async () => {
    const payload = {
      username: 'concurrent_refresh_user',
      email: 'concurrent-refresh@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(payload);
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: payload.email,
      password: payload.password,
    });
    const initialCookie = findSetCookie(loginResponse.headers, 'refreshToken')!.split(';')[0];

    const [firstResponse, secondResponse] = await Promise.all([
      request(app).post('/api/v1/auth/refresh-token').set('Cookie', initialCookie),
      request(app).post('/api/v1/auth/refresh-token').set('Cookie', initialCookie),
    ]);

    expect([firstResponse.status, secondResponse.status].sort()).toEqual([200, 401]);
    const rejectedResponse = firstResponse.status === 401 ? firstResponse : secondResponse;
    const rejectedSetCookie = findSetCookie(rejectedResponse.headers, 'refreshToken');
    expect(rejectedSetCookie).toBeUndefined();

    const successfulResponse = firstResponse.status === 200 ? firstResponse : secondResponse;
    expect(findSetCookie(successfulResponse.headers, 'refreshToken')).toBeDefined();
  });

  it('U7 : should revoke the refresh session on logout', async () => {
    const payload = {
      username: 'logout_test_user',
      email: 'logout-test@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(payload);
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: payload.email,
      password: payload.password,
    });

    const accessToken = loginResponse.body.accessToken as string;
    const refreshCookie = findSetCookie(loginResponse.headers, 'refreshToken')!.split(';')[0];

    const logoutResponse = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Cookie', refreshCookie);

    expect(logoutResponse.status).toBe(200);

    const profileAfterLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(profileAfterLogout.status).toBe(401);

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', refreshCookie);

    expect(refreshAfterLogout.status).toBe(401);
  });

  it('U8 : should reject login for a deactivated user', async () => {
    const payload = {
      username: 'inactive_login_user',
      email: 'inactive-login@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(payload);
    await Users.update({ is_active: false }, { where: { email: payload.email } });

    const response = await request(app).post('/api/v1/auth/login').send({
      email: payload.email,
      password: payload.password,
    });

    expect(response.status).toBe(401);
  });

  it('U9 : should reject an access token after the account is deactivated', async () => {
    const payload = {
      username: 'inactive_session_user',
      email: 'inactive-session@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(payload);
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: payload.email,
      password: payload.password,
    });
    const accessToken = loginResponse.body.accessToken as string;

    await Users.update({ is_active: false }, { where: { email: payload.email } });

    const profileResponse = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(profileResponse.status).toBe(401);
  });

  it('U10 : should reject refresh requests from an untrusted browser origin', async () => {
    const payload = {
      username: 'origin_check_user',
      email: 'origin-check@myhives.com',
      password: 'SecurePassword123!',
    };

    await request(app).post('/api/v1/auth/register').send(payload);
    const loginResponse = await request(app).post('/api/v1/auth/login').send({
      email: payload.email,
      password: payload.password,
    });
    const refreshCookie = findSetCookie(loginResponse.headers, 'refreshToken')!.split(';')[0];

    const response = await request(app)
      .post('/api/v1/auth/refresh-token')
      .set('Origin', 'https://untrusted.example')
      .set('Cookie', refreshCookie);

    expect(response.status).toBe(403);
  });

  it('U11 : should reject a Google OAuth callback without a matching state cookie', async () => {
    const response = await request(app)
      .get('/api/v1/auth/google-login/callback')
      .query({ state: 'untrusted-state-value' });

    expect(response.status).toBe(401);
  });

  it('U12 : should exchange a one-time Google OAuth code cookie and reject replay', async () => {
    const payload = {
      username: 'google_exchange_user',
      email: 'google-exchange@myhives.com',
      password: 'SecurePassword123!',
    };

    const registration = await request(app).post('/api/v1/auth/register').send(payload);
    const userId = registration.body.user.id as string;
    const code = 'test-google-oauth-code-once';
    const codeHash = createHash('sha256').update(code).digest('hex');

    await redisClient.set(`google_oauth_code:${codeHash}`, userId, { EX: 60 });

    const exchangeResponse = await request(app)
      .post('/api/v1/auth/oauth/exchange')
      .set('Cookie', `googleOAuthCode=${code}`);

    expect(exchangeResponse.status).toBe(200);
    expect(exchangeResponse.body).toHaveProperty('accessToken');
    const refreshCookie = findSetCookie(exchangeResponse.headers, 'refreshToken');
    expect(refreshCookie).toBeDefined();

    const replayResponse = await request(app)
      .post('/api/v1/auth/oauth/exchange')
      .set('Cookie', `googleOAuthCode=${code}`);

    expect(replayResponse.status).toBe(401);
  });
});
