import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sequelizeInstance } from '#database/connect.js';
import { resetDatabase } from '../reset-database.js';
import app from '../../../src/appExpressInstance.js';
import { seedInitialData } from '#database/seeders/initial-data.js';
import { Users } from '#database/models-ts/users.js';
import { Roles } from '#database/models-ts/roles.js';
import { UserRoles } from '#database/models-ts/user-roles.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hives } from '#database/models-ts/hives.js';
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { generateToken } from '#utils/jwt.js';

type Principal = {
  id: string;
  username: string;
  token: string;
};

const principals: Record<'owner' | 'other' | 'admin' | 'vet' | 'spectator', Principal> = {
  owner: { id: '', username: 'resource_owner', token: '' },
  other: { id: '', username: 'resource_other', token: '' },
  admin: { id: '', username: 'resource_admin', token: '' },
  vet: { id: '', username: 'resource_vet', token: '' },
  spectator: { id: '', username: 'resource_spectator', token: '' },
};

let seededVetRoleExists = false;
let ownerLocationId = '';
let otherLocationId = '';
let ownerHiveId = '';
let ownerSecondHiveId = '';
let otherHiveId = '';
let ownerMajorInspectionId = '';
let ownerSecondMajorInspectionId = '';
let otherMajorInspectionId = '';
let ownerHiveInspectionId = '';
let ownerSecondHiveInspectionId = '';
let otherHiveInspectionId = '';

const authorization = (token: string) => ({ Authorization: `Bearer ${token}` });

const createPrincipal = async (key: keyof typeof principals, roleName: string): Promise<void> => {
  const principal = principals[key];
  const user = await Users.create({
    username: principal.username,
    email: `${principal.username}@myhives.test`,
    password_hash: 'not-used-by-these-route-tests',
    is_active: true,
  });

  const roleNames = roleName === 'vet' ? ['user', 'vet'] : [roleName];
  const roles = await Roles.findAll({ where: { role_name: roleNames } });
  if (!user.user_id || roles.length !== roleNames.length) {
    throw new Error(`Missing test roles or user ID for role set "${roleNames.join(',')}".`);
  }

  await UserRoles.bulkCreate(
    roles.map((role) => ({ user_id: user.user_id!, role_id: role.role_id! }))
  );
  principal.id = user.user_id;
  principal.token = generateToken({
    userId: user.user_id,
    username: user.username,
    roles: roleNames.join(','),
  });
};

const createInspection = async (majorInspectionId: string, hiveId: string, inspectionTime: string) => {
  const healthStatus = await Colony_health_statuses.findOne();
  const queenStatus = await Queen_statuses.findOne();
  if (!healthStatus?.status_id || !queenStatus?.status_id) {
    throw new Error('Required inspection lookup records were not seeded.');
  }

  const inspection = await Hive_inspections.create({
    major_inspection_id: majorInspectionId,
    hive_id: hiveId,
    inspection_time: inspectionTime,
    colony_health_status_id: healthStatus.status_id,
    queen_status_id: queenStatus.status_id,
    num_chambers: 2,
    brood_chambers_count: 1,
    supers_count: 1,
  });
  return inspection.hive_inspection_id!;
};

beforeAll(async () => {
  // Each test file receives a deterministic, isolated relational fixture.
  await resetDatabase();
  await seedInitialData();

  seededVetRoleExists = Boolean(await Roles.findOne({ where: { role_name: 'vet' } }));

  // The route tests need a canonical "vet" JWT role. Keep the seeder assertion
  // separate so a role-name mismatch in production seed data is still visible.
  await Roles.findOrCreate({
    where: { role_name: 'vet' },
    defaults: { role_name: 'vet', description: 'Veterinarian with read-only access', is_active: true },
  });

  await createPrincipal('owner', 'user');
  await createPrincipal('other', 'user');
  await createPrincipal('admin', 'admin');
  await createPrincipal('vet', 'vet');
  await createPrincipal('spectator', 'spectator');

  const ownerLocation = await Locations.create({
    user_id: principals.owner.id,
    name: 'Owner apiary',
    address: 'Owner Road 10',
    latitude: '46.100000',
    longitude: '15.100000',
    country: 'Slovenia',
    notes: 'Private owner location details',
    is_active: true,
  });
  ownerLocationId = ownerLocation.location_id!;

  const otherLocation = await Locations.create({
    user_id: principals.other.id,
    name: 'Other apiary',
    address: 'Other Road 20',
    latitude: '46.200000',
    longitude: '15.200000',
    country: 'Austria',
    notes: 'Other beekeeper location details',
    is_active: true,
  });
  otherLocationId = otherLocation.location_id!;

  const ownerHive = await Hives.create({
    location_id: ownerLocationId,
    hive_name: 'OWNER-01',
    description: 'Owner active hive',
    is_active: true,
  });
  ownerHiveId = ownerHive.hive_id!;

  const ownerSecondHive = await Hives.create({
    location_id: ownerLocationId,
    hive_name: 'OWNER-02',
    description: 'Owner second hive',
    is_active: true,
  });
  ownerSecondHiveId = ownerSecondHive.hive_id!;

  const otherHive = await Hives.create({
    location_id: otherLocationId,
    hive_name: 'OTHER-01',
    description: 'Other beekeeper hive',
    is_active: true,
  });
  otherHiveId = otherHive.hive_id!;

  const ownerMajorInspection = await Major_inspections.create({
    location_id: ownerLocationId,
    inspection_date: '2026-04-01',
    general_notes: 'Owner April inspection',
  });
  ownerMajorInspectionId = ownerMajorInspection.major_inspection_id!;

  const ownerSecondMajorInspection = await Major_inspections.create({
    location_id: ownerLocationId,
    inspection_date: '2026-05-01',
    general_notes: 'Owner May inspection',
  });
  ownerSecondMajorInspectionId = ownerSecondMajorInspection.major_inspection_id!;

  const otherMajorInspection = await Major_inspections.create({
    location_id: otherLocationId,
    inspection_date: '2026-04-15',
    general_notes: 'Other beekeeper inspection',
  });
  otherMajorInspectionId = otherMajorInspection.major_inspection_id!;

  ownerHiveInspectionId = await createInspection(ownerMajorInspectionId, ownerHiveId, '09:00');
  ownerSecondHiveInspectionId = await createInspection(ownerSecondMajorInspectionId, ownerHiveId, '10:00');
  otherHiveInspectionId = await createInspection(otherMajorInspectionId, otherHiveId, '11:00');
});

describe('Location routes – integration and role projections', () => {
  it('documents whether the initial seeder creates the canonical vet role', () => {
    expect(seededVetRoleExists).toBe(true);
  });

  it('allows a beekeeper to see all location details, including another beekeeper location', async () => {
    const response = await request(app)
      .get('/api/v1/locations')
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.locations).toHaveLength(2);

    const otherLocation = response.body.locations.find((item: { id: string }) => item.id === otherLocationId);
    expect(otherLocation).toMatchObject({
      name: 'Other apiary',
      address: 'Other Road 20',
      country: 'Austria',
      ownerUsername: principals.other.username,
      activeHiveCount: 1,
    });
    expect(otherLocation).not.toHaveProperty('hives');
    expect(otherLocation).not.toHaveProperty('inspections');
  });

  it('allows a beekeeper to read another beekeeper location details by ID', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.location).toMatchObject({
      id: otherLocationId,
      name: 'Other apiary',
      address: 'Other Road 20',
      latitude: 46.2,
      longitude: 15.2,
      ownerUsername: principals.other.username,
      activeHiveCount: 1,
    });
  });

  it('returns only the restricted location summary to a spectator', async () => {
    const response = await request(app)
      .get('/api/v1/locations')
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(200);
    const otherLocation = response.body.locations.find((item: { id: string }) => item.id === otherLocationId);
    expect(Object.keys(otherLocation).sort()).toEqual(
      ['activeHiveCount', 'id', 'ownerUsername', 'userId'].sort()
    );
  });

  it('returns only the restricted location summary by ID to a spectator', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.location).sort()).toEqual(
      ['activeHiveCount', 'id', 'ownerUsername', 'userId'].sort()
    );
  });

  it('prevents a beekeeper from reading another beekeeper individual hives', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/hives`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('allows a beekeeper to read their own hives', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/hives`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.data.map((hive: { hive_id: string }) => hive.hive_id)).toContain(ownerHiveId);
  });

  it('allows a vet to read hives across owners but blocks hive creation', async () => {
    const readResponse = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/hives`)
      .set(authorization(principals.vet.token));

    expect(readResponse.status).toBe(200);
    expect(readResponse.body.data.map((hive: { hive_id: string }) => hive.hive_id)).toContain(otherHiveId);

    const writeResponse = await request(app)
      .post(`/api/v1/locations/${otherLocationId}/hives`)
      .set(authorization(principals.vet.token))
      .send({ hive_name: 'VET-CREATED', description: 'Should not be created', is_active: true });

    expect(writeResponse.status).toBe(403);
  });

  it('prevents a spectator from entering nested hive routes', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/hives`)
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(403);
  });

  it('prevents a beekeeper from updating another beekeeper location', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.owner.token))
      .send({ name: 'Unauthorized update' });

    expect(response.status).toBe(403);
  });

  it('allows an admin to update another beekeeper location', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}`)
      .set(authorization(principals.admin.token))
      .send({ name: 'Admin updated apiary' });

    expect(response.status).toBe(200);
    expect(response.body.location.name).toBe('Admin updated apiary');
  });
});

describe('Hive routes – integration and ownership boundaries', () => {
  it('allows a beekeeper to create a hive in their own location', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${ownerLocationId}/hives`)
      .set(authorization(principals.owner.token))
      .send({ hive_name: 'OWNER-03', description: 'Created through API', is_active: true });

    expect(response.status).toBe(201);
    expect(response.body.hive_name).toBe('OWNER-03');
    expect(response.body.location_id).toBe(ownerLocationId);
  });

  it('prevents a beekeeper from creating a hive in another beekeeper location', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${otherLocationId}/hives`)
      .set(authorization(principals.owner.token))
      .send({ hive_name: 'FOREIGN-01', description: 'Must not be created', is_active: true });

    expect(response.status).toBe(403);
  });

  it('allows an admin to delete all hives in the requested location only', async () => {
    const disposableLocation = await Locations.create({
      user_id: principals.owner.id,
      name: 'Disposable apiary',
      address: 'Disposable Road 30',
      latitude: '46.300000',
      longitude: '15.300000',
      is_active: true,
    });
    await Hives.create({
      location_id: disposableLocation.location_id!,
      hive_name: 'DISPOSABLE-01',
      description: 'Hive used only for the delete-all route test',
      is_active: true,
    });

    // Capture the other locations' existing hives so this test remains
    // independent of hives created by earlier tests in this suite.
    const ownerHiveIdsBeforeDelete = (await Hives.findAll({
      where: { location_id: ownerLocationId },
      attributes: ['hive_id'],
    })).map((hive) => hive.hive_id).sort();

    const otherHiveIdsBeforeDelete = (await Hives.findAll({
      where: { location_id: otherLocationId },
      attributes: ['hive_id'],
    })).map((hive) => hive.hive_id).sort();

    const response = await request(app)
      .delete(`/api/v1/locations/${disposableLocation.location_id}/hives`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(200);
    expect(await Hives.count({ where: { location_id: disposableLocation.location_id } })).toBe(0);

    const ownerHiveIdsAfterDelete = (await Hives.findAll({
      where: { location_id: ownerLocationId },
      attributes: ['hive_id'],
    })).map((hive) => hive.hive_id).sort();

    const otherHiveIdsAfterDelete = (await Hives.findAll({
      where: { location_id: otherLocationId },
      attributes: ['hive_id'],
    })).map((hive) => hive.hive_id).sort();

    expect(ownerHiveIdsAfterDelete).toEqual(ownerHiveIdsBeforeDelete);
    expect(otherHiveIdsAfterDelete).toEqual(otherHiveIdsBeforeDelete);
  });
});

describe('Major inspection and hive inspection routes – access and IDOR protection', () => {
  it('allows a beekeeper to list major inspections for their own location', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/major-inspections`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.data.map((item: { major_inspection_id: string }) => item.major_inspection_id)).toContain(ownerMajorInspectionId);
  });

  it('prevents a beekeeper from listing major inspections in another location', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('allows a vet to read major inspections across owners but blocks creating them', async () => {
    const readResponse = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections`)
      .set(authorization(principals.vet.token));

    expect(readResponse.status).toBe(200);
    expect(readResponse.body.data.map((item: { major_inspection_id: string }) => item.major_inspection_id)).toContain(otherMajorInspectionId);

    const writeResponse = await request(app)
      .post(`/api/v1/locations/${otherLocationId}/major-inspections`)
      .set(authorization(principals.vet.token))
      .send({ inspection_date: '2026-06-01', general_notes: 'Vet must not create this' });

    expect(writeResponse.status).toBe(403);
  });

  it('allows a beekeeper to create a major inspection for their own location', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${ownerLocationId}/major-inspections`)
      .set(authorization(principals.owner.token))
      .send({ inspection_date: '2026-06-01', general_notes: 'Created through API' });

    expect(response.status).toBe(201);
    expect(response.body.data.location_id).toBe(ownerLocationId);
  });

  it('returns full hive inspection history and applies inclusive date filters', async () => {
    const fullHistory = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/hives/${ownerHiveId}/inspections`)
      .set(authorization(principals.owner.token));

    expect(fullHistory.status).toBe(200);
    expect(fullHistory.body.data).toHaveLength(2);
    expect(fullHistory.body.data.map((item: { hive_inspection_id: string }) => item.hive_inspection_id))
      .toContain(ownerSecondHiveInspectionId);

    const filteredHistory = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/hives/${ownerHiveId}/inspections`)
      .query({ startDate: '2026-04-01', endDate: '2026-04-30' })
      .set(authorization(principals.owner.token));

    expect(filteredHistory.status).toBe(200);
    expect(filteredHistory.body.data).toHaveLength(1);
    expect(filteredHistory.body.data[0].hive_inspection_id).toBe(ownerHiveInspectionId);
  });

  it('rejects invalid calendar dates in hive inspection history filters', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/hives/${ownerHiveId}/inspections`)
      .query({ startDate: '2026-02-30' })
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(400);
  });

  it('prevents a beekeeper from reading another beekeeper hive inspection history', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/hives/${otherHiveId}/inspections`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('prevents an admin from reading hive history through a location that does not contain the hive', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/hives/${ownerHiveId}/inspections`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(404);
  });

  it('prevents a beekeeper from attaching another beekeeper hive to their major inspection', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${ownerLocationId}/major-inspections/${ownerMajorInspectionId}/hive-inspections`)
      .set(authorization(principals.owner.token))
      .send({
        hive_id: otherHiveId,
        inspection_time: '14:00',
        colony_health_status_id: 1,
        queen_status_id: 1,
        num_chambers: 2,
        brood_chambers_count: 1,
        supers_count: 1,
      });

    expect(response.status).toBe(404);
  });
  it('allows a vet to read another beekeeper hive inspection history', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/hives/${otherHiveId}/inspections`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].hive_inspection_id).toBe(otherHiveInspectionId);
  });

  it('allows a vet to read hive inspections under a major inspection but blocks updates', async () => {
    const readResponse = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}/hive-inspections`)
      .set(authorization(principals.vet.token));

    expect(readResponse.status).toBe(200);
    expect(readResponse.body.hive_inspections).toHaveLength(1);

    const updateResponse = await request(app)
      .put(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}/hive-inspections/${otherHiveInspectionId}`)
      .set(authorization(principals.vet.token))
      .send({ other_notes: 'Vet must not update this inspection' });

    expect(updateResponse.status).toBe(403);
  });

  it('prevents a beekeeper from reading another beekeeper hive inspection by ID', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}/hive-inspections/${otherHiveInspectionId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('prevents an admin from reading an inspection through a mismatched location/major-inspection URL', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections/${ownerMajorInspectionId}/hive-inspections`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(404);
  });

  it('allows a beekeeper to add a hive inspection to their own major inspection and hive', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${ownerLocationId}/major-inspections/${ownerMajorInspectionId}/hive-inspections`)
      .set(authorization(principals.owner.token))
      .send({
        hive_id: ownerSecondHiveId,
        inspection_time: '13:30',
        colony_health_status_id: 1,
        queen_status_id: 1,
        num_chambers: 2,
        brood_chambers_count: 1,
        supers_count: 1,
      });

    expect(response.status).toBe(201);
    expect(response.body.major_inspection_id).toBe(ownerMajorInspectionId);
    expect(response.body.hive_id).toBe(ownerSecondHiveId);
  });
});
