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
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { generateToken } from '#utils/jwt.js';

type TestPrincipal = {
  userId: string;
  username: string;
  token: string;
};

const principals: Record<'owner' | 'other' | 'admin' | 'vet' | 'spectator', TestPrincipal> = {
  owner: { userId: '', username: 'major_owner', token: '' },
  other: { userId: '', username: 'major_other', token: '' },
  admin: { userId: '', username: 'major_admin', token: '' },
  vet: { userId: '', username: 'major_vet', token: '' },
  spectator: { userId: '', username: 'major_spectator', token: '' },
};

let ownerLocationId = '';
let otherLocationId = '';
let ownerMajorInspectionId = '';
let ownerSecondMajorInspectionId = '';
let otherMajorInspectionId = '';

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

const createMajorInspection = async (locationId: string, inspectionDate: string, notes: string): Promise<string> => {
  const inspection = await Major_inspections.create({
    location_id: locationId,
    inspection_date: inspectionDate,
    general_notes: notes,
  });
  return inspection.major_inspection_id!;
};

beforeAll(async () => {
  await resetDatabase();
  await seedInitialData();

  await createPrincipal('owner', 'user');
  await createPrincipal('other', 'user');
  await createPrincipal('admin', 'admin');
  await createPrincipal('vet', 'vet');
  await createPrincipal('spectator', 'spectator');

  ownerLocationId = await createLocation(principals.owner.userId, 'Owner apiary');
  otherLocationId = await createLocation(principals.other.userId, 'Other apiary');

  ownerMajorInspectionId = await createMajorInspection(ownerLocationId, '2026-04-01', 'Owner April inspection');
  ownerSecondMajorInspectionId = await createMajorInspection(ownerLocationId, '2026-05-01', 'Owner May inspection');
  otherMajorInspectionId = await createMajorInspection(otherLocationId, '2026-04-15', 'Other beekeeper inspection');
});

describe('Major inspection routes – access control and CRUD integration', () => {
  it('allows the owner to list major inspections for their own location', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/major-inspections`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.data.map((item: { major_inspection_id: string }) => item.major_inspection_id))
      .toContain(ownerMajorInspectionId);
  });

  it('prevents a beekeeper from listing major inspections in another beekeeper location', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(403);
  });

  it('allows a veterinarian to list major inspections across beekeeper locations', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(200);
    expect(response.body.data.map((item: { major_inspection_id: string }) => item.major_inspection_id))
      .toContain(otherMajorInspectionId);
  });

  it('prevents a spectator from accessing major inspection routes', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/major-inspections`)
      .set(authorization(principals.spectator.token));

    expect(response.status).toBe(403);
  });

  it('allows the owner to retrieve one of their major inspections by ID', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${ownerLocationId}/major-inspections/${ownerMajorInspectionId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(response.body.data.major_inspection_id).toBe(ownerMajorInspectionId);
  });

  it('allows a veterinarian to retrieve another beekeeper major inspection by ID', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(200);
    expect(response.body.data.major_inspection_id).toBe(otherMajorInspectionId);
  });

  it('returns 404 when an administrator uses a location ID that does not contain the requested major inspection', async () => {
    const response = await request(app)
      .get(`/api/v1/locations/${otherLocationId}/major-inspections/${ownerMajorInspectionId}`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(404);
  });

  it('allows a beekeeper to create a major inspection for their own location', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${ownerLocationId}/major-inspections`)
      .set(authorization(principals.owner.token))
      .send({ inspection_date: '2026-06-01', general_notes: 'Created through integration test' });

    expect(response.status).toBe(201);
    expect(response.body.data.location_id).toBe(ownerLocationId);
    expect(await Major_inspections.count({
      where: { location_id: ownerLocationId, inspection_date: '2026-06-01' },
    })).toBe(1);
  });

  it('prevents a beekeeper from creating a major inspection for another beekeeper location', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${otherLocationId}/major-inspections`)
      .set(authorization(principals.owner.token))
      .send({ inspection_date: '2026-06-02', general_notes: 'Must not be created' });

    expect(response.status).toBe(403);
  });

  it('prevents a veterinarian from creating a major inspection', async () => {
    const response = await request(app)
      .post(`/api/v1/locations/${ownerLocationId}/major-inspections`)
      .set(authorization(principals.vet.token))
      .send({ inspection_date: '2026-06-03', general_notes: 'Vet must be read-only' });

    expect(response.status).toBe(403);
  });

  it('allows a beekeeper to update their own major inspection', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${ownerLocationId}/major-inspections/${ownerSecondMajorInspectionId}`)
      .set(authorization(principals.owner.token))
      .send({ general_notes: 'Updated by owner' });

    expect(response.status).toBe(200);
    expect(response.body.data.general_notes).toBe('Updated by owner');
  });

  it('prevents a beekeeper from updating another beekeeper major inspection', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}`)
      .set(authorization(principals.owner.token))
      .send({ general_notes: 'Unauthorized update' });

    expect(response.status).toBe(403);
  });

  it('prevents a veterinarian from updating a major inspection', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}`)
      .set(authorization(principals.vet.token))
      .send({ general_notes: 'Vet must not update' });

    expect(response.status).toBe(403);
  });

  it('allows an administrator to update another beekeeper major inspection', async () => {
    const response = await request(app)
      .put(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}`)
      .set(authorization(principals.admin.token))
      .send({ general_notes: 'Updated by administrator' });

    expect(response.status).toBe(200);
    expect(response.body.data.general_notes).toBe('Updated by administrator');
  });

  it('allows an owner to delete their own major inspection', async () => {
    const disposableId = await createMajorInspection(ownerLocationId, '2026-06-04', 'Inspection to delete');
    const response = await request(app)
      .delete(`/api/v1/locations/${ownerLocationId}/major-inspections/${disposableId}`)
      .set(authorization(principals.owner.token));

    expect(response.status).toBe(200);
    expect(await Major_inspections.findByPk(disposableId)).toBeNull();
  });

  it('allows an administrator to delete another beekeeper major inspection', async () => {
    const disposableId = await createMajorInspection(otherLocationId, '2026-06-05', 'Admin deletion target');
    const response = await request(app)
      .delete(`/api/v1/locations/${otherLocationId}/major-inspections/${disposableId}`)
      .set(authorization(principals.admin.token));

    expect(response.status).toBe(200);
    expect(await Major_inspections.findByPk(disposableId)).toBeNull();
  });

  it('prevents a veterinarian from deleting a major inspection', async () => {
    const response = await request(app)
      .delete(`/api/v1/locations/${otherLocationId}/major-inspections/${otherMajorInspectionId}`)
      .set(authorization(principals.vet.token));

    expect(response.status).toBe(403);
    expect(await Major_inspections.findByPk(otherMajorInspectionId)).not.toBeNull();
  });
});
