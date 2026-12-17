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
      ['hive_inspections', 'queen_status_id'],
    ];

    const rows = await sequelizeInstance.query<{ table_name: string; column_name: string; is_nullable: string }>(
      `SELECT table_name, column_name, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND (table_name, column_name) IN (:pairs)`,
      {
        // Use explicit predicates rather than relying on PostgreSQL tuple-array coercion.
        replacements: {},
        type: QueryTypes.SELECT,
      },
    ).catch(async () => sequelizeInstance.query<{ table_name: string; column_name: string; is_nullable: string }>(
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
             ('major_inspection_id', 'hive_id', 'inspection_time', 'colony_health_status_id', 'queen_status_id'))
         )`,
      { type: QueryTypes.SELECT },
    ));

    expect(rows).toHaveLength(requiredColumns.length);
    expect(rows.every(({ is_nullable }) => is_nullable === 'NO')).toBe(true);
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
