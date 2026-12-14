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
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { generateToken } from '#utils/jwt.js';

type TestPrincipal = {
  userId: string;
  username: string;
  token: string;
};

const principals: Record<'owner' | 'other' | 'admin' | 'vet' | 'spectator', TestPrincipal> = {
  owner: { userId: '', username: 'inspection_owner', token: '' },
  other: { userId: '', username: 'inspection_other', token: '' },
  admin: { userId: '', username: 'inspection_admin', token: '' },
  vet: { userId: '', username: 'inspection_vet', token: '' },
  spectator: { userId: '', username: 'inspection_spectator', token: '' },
};

let ownerLocationId = '';
let otherLocationId = '';
let ownerHiveId = '';
let ownerSecondHiveId = '';
let otherHiveId = '';
let ownerMajorInspectionId = '';
let ownerSecondMajorInspectionId = '';
let otherMajorInspectionId = '';
let ownerHiveInspectionId = '';
let otherHiveInspectionId = '';
let colonyHealthStatusId = 0;
let queenStatusId = 0;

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

const createHive = async (locationId: string, name: string): Promise<string> => {
  const hive = await Hives.create({
    location_id: locationId,
    hive_name: name,
    description: `${name} integration-test hive`,
    is_active: true,
  });
  return hive.hive_id!;
};

const createMajorInspection = async (locationId: string, inspectionDate: string): Promise<string> => {
  const majorInspection = await Major_inspections.create({
    location_id: locationId,
    inspection_date: inspectionDate,
    general_notes: 'Integration test major inspection',
  });
  return majorInspection.major_inspection_id!;
};

const createHiveInspection = async (
  majorInspectionId: string,
  hiveId: string,
  inspectionTime: string,
): Promise<string> => {
  const inspection = await Hive_inspections.create({
    major_inspection_id: majorInspectionId,
    hive_id: hiveId,
    inspection_time: inspectionTime,
    colony_health_status_id: colonyHealthStatusId,
    queen_status_id: queenStatusId,
    num_chambers: 2,
    brood_chambers_count: 1,
    supers_count: 1,
    other_notes: 'Seeded integration-test inspection',
  });
  return inspection.hive_inspection_id!;
};

const hiveInspectionsUrl = (locationId: string, majorInspectionId: string): string =>
  `/api/v1/locations/${locationId}/major-inspections/${majorInspectionId}/hive-inspections`;

beforeAll(async () => {
  await resetDatabase();
  await seedInitialData();

  await createPrincipal('owner', 'user');
  await createPrincipal('other', 'user');
  await createPrincipal('admin', 'admin');
  await createPrincipal('vet', 'vet');
  await createPrincipal('spectator', 'spectator');

  const healthStatus = await Colony_health_statuses.findOne();
  const queenStatus = await Queen_statuses.findOne();
  if (!healthStatus?.status_id || !queenStatus?.status_id) {
    throw new Error('Required inspection lookup records were not seeded.');
  }
  colonyHealthStatusId = healthStatus.status_id;
  queenStatusId = queenStatus.status_id;

  ownerLocationId = await createLocation(principals.owner.userId, 'Inspection owner apiary');
  otherLocationId = await createLocation(principals.other.userId, 'Inspection other apiary');

  ownerHiveId = await createHive(ownerLocationId, 'OWNER-01');
  ownerSecondHiveId = await createHive(ownerLocationId, 'OWNER-02');
  otherHiveId = await createHive(otherLocationId, 'OTHER-01');

  ownerMajorInspectionId = await createMajorInspection(ownerLocationId, '2026-04-01');
  ownerSecondMajorInspectionId = await createMajorInspection(ownerLocationId, '2026-05-01');
  otherMajorInspectionId = await createMajorInspection(otherLocationId, '2026-04-15');

  ownerHiveInspectionId = await createHiveInspection(ownerMajorInspectionId, ownerHiveId, '09:00');
  otherHiveInspectionId = await createHiveInspection(otherMajorInspectionId, otherHiveId, '11:00');
});

describe('Hive inspection routes – CRUD, role access and IDOR protection', () => {
  it('allows an owner to list hive inspections under their own major inspection', async () => {
    const response = await request(app)
      .get(hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId))
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.hive_inspections).toHaveLength(1);
    expect(response.body.hive_inspections[0].hive_inspection_id).toBe(ownerHiveInspectionId);
  });

  it('prevents an owner from listing hive inspections under another beekeeper major inspection', async () => {
    const response = await request(app)
      .get(hiveInspectionsUrl(otherLocationId, otherMajorInspectionId))
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('allows a veterinarian to list hive inspections for another beekeeper', async () => {
    const response = await request(app)
      .get(hiveInspectionsUrl(otherLocationId, otherMajorInspectionId))
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(200);
    expect(response.body.hive_inspections).toHaveLength(1);
    expect(response.body.hive_inspections[0].hive_inspection_id).toBe(otherHiveInspectionId);
  });

  it('prevents a spectator from accessing hive inspection routes', async () => {
    const response = await request(app)
      .get(hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId))
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(403);
  });

  it('allows an owner to retrieve one of their hive inspections by ID', async () => {
    const response = await request(app)
      .get(`${hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId)}/${ownerHiveInspectionId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.hive_inspection_id).toBe(ownerHiveInspectionId);
  });

  it('allows a veterinarian to retrieve another beekeeper hive inspection by ID', async () => {
    const response = await request(app)
      .get(`${hiveInspectionsUrl(otherLocationId, otherMajorInspectionId)}/${otherHiveInspectionId}`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(200);
    expect(response.body.hive_inspection_id).toBe(otherHiveInspectionId);
  });

  it('blocks an owner from retrieving an inspection through a different major inspection ID', async () => {
    const response = await request(app)
      .get(`${hiveInspectionsUrl(ownerLocationId, ownerSecondMajorInspectionId)}/${ownerHiveInspectionId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('returns 404 when an administrator uses a mismatched major inspection ID in the URL', async () => {
    const response = await request(app)
      .get(`${hiveInspectionsUrl(ownerLocationId, ownerSecondMajorInspectionId)}/${ownerHiveInspectionId}`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(404);
  });

  it('allows an owner to create an inspection for another one of their hives', async () => {
    const response = await request(app)
      .post(hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId))
      .set(authorization(principals.owner.token))
      .send({
        hive_id: ownerSecondHiveId,
        inspection_time: '13:30',
        colony_health_status_id: colonyHealthStatusId,
        queen_status_id: queenStatusId,
        num_chambers: 2,
        brood_chambers_count: 1,
        supers_count: 1,
      });

    expect(response.status).toBe(201);
    expect(response.body.major_inspection_id).toBe(ownerMajorInspectionId);
    expect(response.body.hive_id).toBe(ownerSecondHiveId);
    expect(await Hive_inspections.findOne({
      where: { major_inspection_id: ownerMajorInspectionId, hive_id: ownerSecondHiveId },
    })).not.toBeNull();
  });

  it('prevents an owner from attaching another beekeeper hive to their major inspection', async () => {
    const response = await request(app)
      .post(hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId))
      .set(authorization(principals.owner.token))
      .send({
        hive_id: otherHiveId,
        inspection_time: '14:00',
        colony_health_status_id: colonyHealthStatusId,
        queen_status_id: queenStatusId,
        num_chambers: 2,
        brood_chambers_count: 1,
        supers_count: 1,
      });

    expect(response.status).toBe(404);
    expect(await Hive_inspections.count({
      where: { major_inspection_id: ownerMajorInspectionId, hive_id: otherHiveId },
    })).toBe(0);
  });

  it('prevents a veterinarian from creating a hive inspection', async () => {
    const response = await request(app)
      .post(hiveInspectionsUrl(otherLocationId, otherMajorInspectionId))
      .set(authorization(principals.vet.token))
      .send({
        hive_id: otherHiveId,
        inspection_time: '14:30',
        colony_health_status_id: colonyHealthStatusId,
        queen_status_id: queenStatusId,
        num_chambers: 2,
        brood_chambers_count: 1,
        supers_count: 1,
      });

    expect(response.status).toBe(403);
  });

  it('allows an owner to update their own hive inspection', async () => {
    const response = await request(app)
      .put(`${hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId)}/${ownerHiveInspectionId}`)
      .set(authorization(principals.owner.token))
      .send({ other_notes: 'Updated by owner through API' });

    expect(response.status).toBe(200);
    expect(response.body.other_notes).toBe('Updated by owner through API');
  });

  it('prevents an owner from updating another beekeeper hive inspection', async () => {
    const response = await request(app)
      .put(`${hiveInspectionsUrl(otherLocationId, otherMajorInspectionId)}/${otherHiveInspectionId}`)
      .set(authorization(principals.owner.token))
      .send({ other_notes: 'Unauthorized update' });

    expect(response.status).toBe(403);
  });

  it('prevents a veterinarian from updating a hive inspection', async () => {
    const response = await request(app)
      .put(`${hiveInspectionsUrl(otherLocationId, otherMajorInspectionId)}/${otherHiveInspectionId}`)
      .set(authorization(principals.vet.token))
      .send({ other_notes: 'Vet must be read-only' });

    expect(response.status).toBe(403);
  });

  it('returns 404 when an owner tries to delete an inspection using a different hive ID', async () => {
    const response = await request(app)
      .delete(`${hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId)}/${ownerHiveInspectionId}`)
      .query({ hiveId: ownerSecondHiveId })
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(404);
    expect(await Hive_inspections.findByPk(ownerHiveInspectionId)).not.toBeNull();
  });

  it('allows an owner to delete their own hive inspection', async () => {
    const response = await request(app)
      .delete(`${hiveInspectionsUrl(ownerLocationId, ownerMajorInspectionId)}/${ownerHiveInspectionId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(204);
    expect(await Hive_inspections.findByPk(ownerHiveInspectionId)).toBeNull();
  });

  it('prevents a veterinarian from deleting a hive inspection', async () => {
    const response = await request(app)
      .delete(`${hiveInspectionsUrl(otherLocationId, otherMajorInspectionId)}/${otherHiveInspectionId}`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(403);
    expect(await Hive_inspections.findByPk(otherHiveInspectionId)).not.toBeNull();
  });

  it('allows an administrator to delete another beekeeper hive inspection', async () => {
    const response = await request(app)
      .delete(`${hiveInspectionsUrl(otherLocationId, otherMajorInspectionId)}/${otherHiveInspectionId}`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(204);
    expect(await Hive_inspections.findByPk(otherHiveInspectionId)).toBeNull();
  });
});
