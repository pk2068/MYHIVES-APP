import { QueryTypes } from 'sequelize';
import { describe, expect, it } from 'vitest';
import { sequelizeInstance } from '#database/connect.js';
import { seedInitialData } from '#database/seeders/initial-data.js';
import { seedAdminUser } from '#database/seeders/admin-data.js';
import { Roles } from '#database/models-ts/roles.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { Queen_cell_statuses } from '#database/models-ts/queen-cell-statuses.js';
import { Varroa_treatments } from '#database/models-ts/varroa-treatments.js';
import { Users } from '#database/models-ts/users.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hives } from '#database/models-ts/hives.js';
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';

describe('canonical database schema and lookup bootstrap', () => {
  it('contains every application table and the location-deactivation column', async () => {
    const expectedTables = [
      'users', 'roles', 'user_roles', 'locations', 'hives', 'major_inspections',
      'hive_inspections', 'colony_health_statuses', 'queen_statuses',
      'queen_cell_statuses', 'varroa_treatments',
    ];

    const rows = await sequelizeInstance.query<{ table_name: string; column_name: string; is_nullable: string; data_type: string }>(
      `SELECT table_name, column_name, is_nullable, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN (:tableNames)`,
      { replacements: { tableNames: expectedTables }, type: QueryTypes.SELECT },
    );

    const foundTables = new Set(rows.map(({ table_name }) => table_name));
    expect([...foundTables].sort()).toEqual([...expectedTables].sort());

    const locationDeactivation = rows.find(
      ({ table_name, column_name }) => table_name === 'hives' && column_name === 'deactivated_by_location',
    );
    expect(locationDeactivation).toMatchObject({
      is_nullable: 'NO',
      data_type: 'boolean',
    });
  });

  it('keeps required identity and relationship columns NOT NULL', async () => {
    const requiredColumns = [
      ['users', 'username'], ['users', 'email'],
      ['user_roles', 'user_id'], ['user_roles', 'role_id'],
      ['locations', 'user_id'], ['locations', 'name'],
      ['hives', 'location_id'], ['hives', 'hive_name'],
      ['major_inspections', 'location_id'], ['major_inspections', 'inspection_date'],
      ['hive_inspections', 'major_inspection_id'], ['hive_inspections', 'hive_id'],
      ['hive_inspections', 'inspection_time'], ['hive_inspections', 'colony_health_status_id'],
      ['hive_inspections', 'num_chambers'], ['hive_inspections', 'queen_status_id'],
      ['hive_inspections', 'brood_chambers_count'], ['hive_inspections', 'supers_count'],
    ];

    const rows = await sequelizeInstance.query<{ table_name: string; column_name: string; is_nullable: string }>(
      `SELECT table_name, column_name, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND (
           (table_name = 'users' AND column_name IN ('username', 'email'))
           OR (table_name = 'user_roles' AND column_name IN ('user_id', 'role_id'))
           OR (table_name = 'locations' AND column_name IN ('user_id', 'name'))
           OR (table_name = 'hives' AND column_name IN ('location_id', 'hive_name'))
           OR (table_name = 'major_inspections' AND column_name IN ('location_id', 'inspection_date'))
           OR (table_name = 'hive_inspections' AND column_name IN
             ('major_inspection_id', 'hive_id', 'inspection_time', 'colony_health_status_id', 'num_chambers', 'queen_status_id', 'brood_chambers_count', 'supers_count'))
         )`,
      { type: QueryTypes.SELECT },
    );

    expect(rows).toHaveLength(requiredColumns.length);
    expect(rows.every(({ is_nullable }) => is_nullable === 'NO')).toBe(true);
  });


  it('matches the critical PostgreSQL column types and unique/check constraints', async () => {
    const columns = await sequelizeInstance.query<{
      table_name: string;
      column_name: string;
      data_type: string;
      character_maximum_length: number | null;
      numeric_precision: number | null;
      numeric_scale: number | null;
    }>(
      `SELECT table_name, column_name, data_type, character_maximum_length,
              numeric_precision, numeric_scale
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND (
           (table_name = 'major_inspections' AND column_name = 'inspection_date')
           OR (table_name = 'hive_inspections' AND column_name IN
             ('inspection_time', 'brood_percentage', 'drone_comb_percentage', 'other_notes'))
           OR (table_name = 'locations' AND column_name = 'notes')
           OR (table_name = 'major_inspections' AND column_name = 'general_notes')
           OR (table_name = 'hives' AND column_name = 'description')
         )`,
      { type: QueryTypes.SELECT },
    );
    const byColumn = new Map<string, (typeof columns)[number]>(columns.map((column) => [
      `${column.table_name}.${column.column_name}`,
      column,
    ] as const));

    expect(byColumn.get('major_inspections.inspection_date')?.data_type).toBe('date');
    expect(byColumn.get('hive_inspections.inspection_time')).toMatchObject({
      data_type: 'character varying',
      character_maximum_length: 5,
    });
    expect(byColumn.get('hive_inspections.brood_percentage')?.data_type).toBe('integer');
    expect(byColumn.get('hive_inspections.drone_comb_percentage')).toMatchObject({
      data_type: 'numeric',
      numeric_precision: 3,
      numeric_scale: 0,
    });
    expect(byColumn.get('hive_inspections.other_notes')?.data_type).toBe('text');
    expect(byColumn.get('major_inspections.general_notes')?.data_type).toBe('text');
    expect(byColumn.get('locations.notes')?.data_type).toBe('text');
    expect(byColumn.get('hives.description')).toMatchObject({
      data_type: 'character varying',
      character_maximum_length: 255,
    });

    const constraints = await sequelizeInstance.query<{ constraint_name: string; constraint_type: string }>(
      `SELECT constraint_name, constraint_type
       FROM information_schema.table_constraints
       WHERE table_schema = 'public'
         AND constraint_type IN ('UNIQUE', 'CHECK')`,
      { type: QueryTypes.SELECT },
    );
    const names = new Set(constraints.map(({ constraint_name }) => constraint_name));
    expect(names).toContain('uq_users_username');
    expect(names).toContain('uq_users_email');
    expect(names).toContain('uq_roles_role_name');
    expect(names).toContain('uq_locations_user_name');
    expect(names).toContain('uq_hives_location_name');
    expect(names).toContain('uq_major_inspections_location_date');
    expect(names).toContain('uq_hive_inspections_major_hive');
    expect(names).toContain('chk_hive_inspections_inspection_time');
  });

  it('seeds only canonical roles and lookup values idempotently', async () => {
    await seedInitialData();
    await seedInitialData();

    expect(await Roles.count({ where: { role_name: ['admin', 'user', 'spectator', 'vet'] } })).toBe(4);
    expect(await Colony_health_statuses.count({
      where: { status_name: ['Thriving', 'Weak', 'Failing', 'Unchanged', 'Unknown'] },
    })).toBe(5);
    expect(await Queen_statuses.count({
      where: { status_name: ['Seen', 'Not Seen', 'Laying Well', 'Queen Cells Present', 'Superseded', 'Absent', 'Virgin', 'Unknown'] },
    })).toBe(8);
    expect(await Queen_cell_statuses.count({
      where: { status_name: ['Open', 'Closed', 'Hatched', 'Destroyed', 'Emerging', 'Unknown'] },
    })).toBe(6);
    expect(await Varroa_treatments.count({
      where: { treatment_name: ['Formic Acid', 'Oxalic Acid', 'Apivar', 'Api Life Var', 'Mite Away Quick Strips', 'None', 'Other'] },
    })).toBe(7);

    expect(await Queen_statuses.count({ where: { status_name: 'Queen Cells Present 2' } })).toBe(0);
  });


  it('cascades physical location deletion through hives and inspection history', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let userId: string | undefined;
    let hiveId: string | undefined;
    let majorInspectionId: string | undefined;
    let hiveInspectionId: string | undefined;

    try {
      const user = await Users.create({
        username: `cascade-test-${suffix}`,
        email: `cascade-test-${suffix}@example.test`,
        is_active: true,
      });
      userId = user.user_id!;

      const location = await Locations.create({
        user_id: userId,
        name: `Cascade test ${suffix}`,
        is_active: true,
      });
      const hive = await Hives.create({
        location_id: location.location_id!,
        hive_name: 'Cascade test hive',
        is_active: true,
      });
      hiveId = hive.hive_id!;

      const majorInspection = await Major_inspections.create({
        location_id: location.location_id!,
        inspection_date: '2026-12-17',
      });
      majorInspectionId = majorInspection.major_inspection_id!;

      const colonyHealth = await Colony_health_statuses.findOne({ where: { status_name: 'Thriving' } });
      const queenStatus = await Queen_statuses.findOne({ where: { status_name: 'Seen' } });
      expect(colonyHealth?.status_id).toBeDefined();
      expect(queenStatus?.status_id).toBeDefined();

      const hiveInspection = await Hive_inspections.create({
        major_inspection_id: majorInspectionId,
        hive_id: hiveId,
        inspection_time: '09:30',
        colony_health_status_id: colonyHealth!.status_id!,
        num_chambers: 1,
        queen_status_id: queenStatus!.status_id!,
        brood_chambers_count: 1,
        supers_count: 0,
      });
      hiveInspectionId = hiveInspection.hive_inspection_id!;

      await location.destroy();

      expect(await Hives.count({ where: { hive_id: hiveId } })).toBe(0);
      expect(await Major_inspections.count({ where: { major_inspection_id: majorInspectionId } })).toBe(0);
      expect(await Hive_inspections.count({ where: { hive_inspection_id: hiveInspectionId } })).toBe(0);
    } finally {
      if (userId) await Users.destroy({ where: { user_id: userId } });
    }
  });

  it('refuses to create an administrator when explicit credentials are missing', async () => {
    const keys = ['INITIAL_ADMIN_EMAIL', 'INITIAL_ADMIN_USERNAME', 'INITIAL_ADMIN_PASSWORD'] as const;
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

    try {
      for (const key of keys) delete process.env[key];
      await expect(seedAdminUser()).rejects.toThrow(
        'Admin bootstrap requires INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_USERNAME and INITIAL_ADMIN_PASSWORD.',
      );
    } finally {
      for (const key of keys) {
        const value = previous[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
