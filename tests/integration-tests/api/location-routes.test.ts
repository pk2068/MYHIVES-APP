import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../../../src/appExpressInstance.js';
import { sequelizeInstance } from '#database/connect.js';
import { resetDatabase } from '../reset-database.js';
import { seedInitialData, seedRolesData } from '#database/seeders/initial-data.js';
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
  owner: { userId: '', username: 'location_owner', token: '' },
  other: { userId: '', username: 'location_other', token: '' },
  admin: { userId: '', username: 'location_admin', token: '' },
  vet: { userId: '', username: 'location_vet', token: '' },
  spectator: { userId: '', username: 'location_spectator', token: '' },
};

let ownerLocationId = '';
let otherLocationId = '';
let vetRoleBackfilledForExistingRoleTable = false;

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
    notes: `${name} private notes`,
    is_active: true,
  });
  return location.location_id!;
};

beforeAll(async () => {
  await resetDatabase();
  await seedInitialData();

  // Simulate an existing database whose roles table is already populated but
  // lacks the canonical vet role. The seeder must backfill it independently.
  await Roles.destroy({ where: { role_name: 'vet' } });
  await seedRolesData();
  vetRoleBackfilledForExistingRoleTable = Boolean(await Roles.findOne({ where: { role_name: 'vet' } }));

  await createPrincipal('owner', 'user');
  await createPrincipal('other', 'user');
  await createPrincipal('admin', 'admin');
  await createPrincipal('vet', 'vet');
  await createPrincipal('spectator', 'spectator');

  ownerLocationId = await createLocation(principals.owner.userId, 'Owner apiary');
  otherLocationId = await createLocation(principals.other.userId, 'Other apiary');
});

describe('Location routes – public summaries, ownership and CRUD integration', () => {
  it('backfills the canonical vet role when the roles table is not empty', async () => {
    expect(vetRoleBackfilledForExistingRoleTable).toBe(true);
    expect(await Roles.findOne({ where: { role_name: 'vets' } })).toBeNull();
  });

  it('returns 401 when an unauthenticated request tries to list locations', async () => {
    const response = await request(app).get('/api/v1/locations');
    expect(response.status).toBe(401);
  });

  it('allows a beekeeper to see details of all locations, not only their own', async () => {
    const response = await request(app)
      .get('/api/v1/locations')
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.locations).toHaveLength(2);

    const otherLocation = response.body.locations.find((item: { id: string }) => item.id === otherLocationId);
    expect(otherLocation).toMatchObject({
      name: 'Other apiary',
      address: 'Other apiary Road 1',
      country: 'Slovenia',
      ownerUsername: principals.other.username,
    });
  });

  it('allows a beekeeper to retrieve another beekeeper location details by ID', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.location).toMatchObject({
      id: otherLocationId,
      name: 'Other apiary',
      address: 'Other apiary Road 1',
      latitude: 46.1,
      longitude: 15.1,
      ownerUsername: principals.other.username,
    });
  });

  it('returns only the restricted location projection to a spectator', async () => {
    const response = await request(app)
      .get('/api/v1/locations')
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(200);
    expect(response.body.locations).toHaveLength(2);
    expect(Object.keys(response.body.locations[0]).sort()).toEqual(
      ['activeHiveCount', 'id', 'ownerUsername', 'userId'].sort()
    );
  });

  it('returns only the restricted location projection to a spectator by ID', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.location).sort()).toEqual(
      ['activeHiveCount', 'id', 'ownerUsername', 'userId'].sort()
    );
  });

  it('allows a spectator to use the map endpoint and blocks a beekeeper role from it', async () => {
    const spectatorResponse = await request(app)
      .get('/api/v1/locations/map')
      .set(authorization(principals.spectator.token));

    expect(spectatorResponse.status).toBe(200);
    expect(spectatorResponse.body.success).toBe(true);
    expect(Array.isArray(spectatorResponse.body.data)).toBe(true);

    const userResponse = await request(app)
      .get('/api/v1/locations/map')
      .set(authorization(principals.owner.token));

    expect(userResponse.status).toBe(403);
  });

  it('allows a beekeeper to create a location that is assigned to their user ID', async () => {
    const response = await request(app)
      .post('/api/v1/locations')
      .set(authorization(principals.owner.token))
      .send({
        name: 'Created apiary',
        address: 'Created Road 5',
        latitude: 46.25,
        longitude: 15.25,
        country: 'Slovenia',
        notes: 'Created through integration test',
      });

    expect(response.status).toBe(201);
    expect(response.body.location.userId).toBe(principals.owner.userId);
    expect(await Locations.findByPk(response.body.location.id)).not.toBeNull();
  });

  it('allows a beekeeper to update their own location', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${ownerLocationId}`)
      .set(authorization(principals.owner.token))
      .send({ name: 'Owner apiary updated' });

    expect(response.status).toBe(200);
    expect(response.body.location.name).toBe('Owner apiary updated');
  });


  it('deactivates and reactivates the location hives through the location endpoint', async () => {
    const hive = await Hives.create({
      location_id: ownerLocationId,
      hive_name: 'Location status integration hive',
      is_active: true,
    });

    const deactivateResponse = await request(app)
      .put(`/api/v1/locations/${ownerLocationId}`)
      .set(authorization(principals.owner.token))
      .send({ is_active: false });

    expect(deactivateResponse.status).toBe(200);
    await hive.reload();
    expect(hive.is_active).toBe(false);
    expect(hive.deactivated_by_location).toBe(true);

    const reactivateResponse = await request(app)
      .put(`/api/v1/locations/${ownerLocationId}`)
      .set(authorization(principals.owner.token))
      .send({ is_active: true });

    expect(reactivateResponse.status).toBe(200);
    await hive.reload();
    expect(hive.is_active).toBe(true);
    expect(hive.deactivated_by_location).toBe(false);
  });

  it('prevents a beekeeper from updating another beekeeper location', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.owner.token))
      .send({ name: 'Unauthorized location update' });

    expect(response.status).toBe(403);
    const location = await Locations.findByPk(otherLocationId);
    expect(location?.name).toBe('Other apiary');
  });

  it('prevents a veterinarian from updating a location', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.vet.token))
      .send({ name: 'Vet must be read-only' });

    expect(response.status).toBe(403);
  });

  it('allows an administrator to update another beekeeper location', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.admin.token))
      .send({ name: 'Updated by administrator' });

    expect(response.status).toBe(200);
    expect(response.body.location.name).toBe('Updated by administrator');
  });

  it('prevents a regular user from deleting a location', async () => {
    const response = await request(app)
      .delete(`/api/v1/locations/${ownerLocationId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
    expect(await Locations.findByPk(ownerLocationId)).not.toBeNull();
  });

  it('allows an administrator to delete a location owned by another beekeeper', async () => {
    const response = await request(app)
      .delete(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(200);
    expect(await Locations.findByPk(otherLocationId)).toBeNull();
  });
});
