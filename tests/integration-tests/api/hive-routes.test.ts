import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../../src/appExpressInstance.js';
import { sequelizeInstance } from '#database/connect.js';
import { resetDatabase } from '../reset-database.js';
import { seedInitialData } from '#database/seeders/initial-data.js';
import { Users } from '#database/models-ts/users.js';
import { Roles } from '#database/models-ts/roles.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hives } from '#database/models-ts/hives.js';
import { generateToken } from '#utils/jwt.js';

type TestPrincipal = {
  userId: string;
  username: string;
  token: string;
};

const principals: Record<'owner' | 'other' | 'admin' | 'vet' | 'spectator', TestPrincipal> = {
  owner: { userId: '', username: 'hive_owner', token: '' },
  other: { userId: '', username: 'hive_other', token: '' },
  admin: { userId: '', username: 'hive_admin', token: '' },
  vet: { userId: '', username: 'hive_vet', token: '' },
  spectator: { userId: '', username: 'hive_spectator', token: '' },
};

let ownerLocationId = '';
let otherLocationId = '';
let ownerHiveId = '';
let otherHiveId = '';

const authorization = (token: string) => ({ Authorization: `Bearer ${token}` });

const createPrincipal = async (key: keyof typeof principals, roleName: string): Promise<void> => {
  const principal = principals[key];
  const user = await Users.create({
    username: principal.username,
    email: `${principal.username}@myhives.test`,
    password_hash: 'not-used-by-route-integration-tests',
    is_active: true,
  });
  const roleNames = roleName === 'vet' ? ['user', 'vet'] : [roleName];
  const roles = await Roles.findAll({ where: { role_name: roleNames } });

  if (!user.user_id || roles.length !== roleNames.length) {
    throw new Error(`Could not create test principal for role set "${roleNames.join(',')}".`);
  }

  await UserRoles.bulkCreate(
    roles.map((role) => ({ user_id: user.user_id!, role_id: role.role_id! }))
  );
  principal.userId = user.user_id;
  principal.token = generateToken({
    userId: user.user_id,
    username: user.username,
    roles: roleNames.join(','),
  });
};

const createLocation = async (userId: string, name: string): Promise<string> => {
  const location = await Locations.create({
    user_id: userId,
    name,
    address: `${name} Road 1`,
    latitude: '46.100000',
    longitude: '15.100000',
    country: 'Slovenia',
    is_active: true,
  });
  return location.location_id!;
};

const createHive = async (locationId: string, hiveName: string): Promise<string> => {
  const hive = await Hives.create({
    location_id: locationId,
    hive_name: hiveName,
    description: `${hiveName} integration-test hive`,
    is_active: true,
  });
  return hive.hive_id!;
};

const hivesUrl = (locationId: string): string => `/api/v1/locations/${locationId}/hives`;

beforeAll(async () => {
  await resetDatabase();
  await seedInitialData();

  await createPrincipal('owner', 'user');
  await createPrincipal('other', 'user');
  await createPrincipal('admin', 'admin');
  await createPrincipal('vet', 'vet');
  await createPrincipal('spectator', 'spectator');

  ownerLocationId = await createLocation(principals.owner.userId, 'Hive owner apiary');
  otherLocationId = await createLocation(principals.other.userId, 'Hive other apiary');

  ownerHiveId = await createHive(ownerLocationId, 'OWNER-01');
  otherHiveId = await createHive(otherLocationId, 'OTHER-01');
});

describe('Hive routes – CRUD and ownership integration', () => {
  it('allows an owner to list their own hives', async () => {
    const response = await request(app)
      .get(hivesUrl(ownerLocationId))
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.data.map((hive: { hive_id: string }) => hive.hive_id)).toContain(ownerHiveId);
  });

  it('prevents an owner from listing another beekeeper hives', async () => {
    const response = await request(app)
      .get(hivesUrl(otherLocationId))
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('allows a veterinarian to list hives across beekeeper locations', async () => {
    const response = await request(app)
      .get(hivesUrl(otherLocationId))
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(200);
    expect(response.body.data.map((hive: { hive_id: string }) => hive.hive_id)).toContain(otherHiveId);
  });

  it('prevents a spectator from accessing individual hives', async () => {
    const response = await request(app)
      .get(hivesUrl(ownerLocationId))
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(403);
  });

  it('allows an owner to retrieve one of their hives by ID', async () => {
    const response = await request(app)
      .get(`${hivesUrl(ownerLocationId)}/${ownerHiveId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.data.hive_id).toBe(ownerHiveId);
  });

  it('returns 404 when a hive ID does not belong to the location in the URL', async () => {
    const response = await request(app)
      .get(`${hivesUrl(ownerLocationId)}/${otherHiveId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(404);
  });

  it('allows an owner to create a hive in their own location', async () => {
    const response = await request(app)
      .post(hivesUrl(ownerLocationId))
      .set(authorization(principals.owner.token))
      .send({ hive_name: 'OWNER-02', description: 'Created through integration test', is_active: true });

    expect(response.status).toBe(201);
    expect(response.body.location_id).toBe(ownerLocationId);
    expect(await Hives.count({ where: { location_id: ownerLocationId, hive_name: 'OWNER-02' } })).toBe(1);
  });

  it('prevents an owner from creating a hive in another beekeeper location', async () => {
    const response = await request(app)
      .post(hivesUrl(otherLocationId))
      .set(authorization(principals.owner.token))
      .send({ hive_name: 'FOREIGN-01', description: 'Must not be created', is_active: true });

    expect(response.status).toBe(403);
    expect(await Hives.count({ where: { location_id: otherLocationId, hive_name: 'FOREIGN-01' } })).toBe(0);
  });

  it('prevents a veterinarian from creating a hive', async () => {
    const response = await request(app)
      .post(hivesUrl(ownerLocationId))
      .set(authorization(principals.vet.token))
      .send({ hive_name: 'VET-CREATED', description: 'Vet must be read-only', is_active: true });

    expect(response.status).toBe(403);
  });

  it('allows an owner to update their own hive', async () => {
    const response = await request(app)
      .put(`${hivesUrl(ownerLocationId)}/${ownerHiveId}`)
      .set(authorization(principals.owner.token))
      .send({ description: 'Updated by owner' });

    expect(response.status).toBe(200);
    expect(response.body.data.description).toBe('Updated by owner');
  });

  it('prevents an owner from updating a hive in another beekeeper location', async () => {
    const response = await request(app)
      .put(`${hivesUrl(otherLocationId)}/${otherHiveId}`)
      .set(authorization(principals.owner.token))
      .send({ description: 'Unauthorized update' });

    expect(response.status).toBe(403);
  });

  it('prevents a veterinarian from updating a hive', async () => {
    const response = await request(app)
      .put(`${hivesUrl(otherLocationId)}/${otherHiveId}`)
      .set(authorization(principals.vet.token))
      .send({ description: 'Vet must be read-only' });

    expect(response.status).toBe(403);
  });

  it('allows an owner to delete their own hive', async () => {
    const disposableHiveId = await createHive(ownerLocationId, 'OWNER-DELETE-ME');
    const response = await request(app)
      .delete(`${hivesUrl(ownerLocationId)}/${disposableHiveId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(await Hives.findByPk(disposableHiveId)).toBeNull();
  });

  it('prevents an owner from deleting another beekeeper hive', async () => {
    const response = await request(app)
      .delete(`${hivesUrl(otherLocationId)}/${otherHiveId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
    expect(await Hives.findByPk(otherHiveId)).not.toBeNull();
  });

  it('prevents a veterinarian from deleting a hive', async () => {
    const response = await request(app)
      .delete(`${hivesUrl(otherLocationId)}/${otherHiveId}`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(403);
    expect(await Hives.findByPk(otherHiveId)).not.toBeNull();
  });

  it('allows an administrator to update a hive owned by another beekeeper', async () => {
    const response = await request(app)
      .put(`${hivesUrl(otherLocationId)}/${otherHiveId}`)
      .set(authorization(principals.admin.token))
      .send({ description: 'Updated by administrator' });

    expect(response.status).toBe(200);
    expect(response.body.data.description).toBe('Updated by administrator');
  });
});
