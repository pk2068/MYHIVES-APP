import { QueryTypes } from 'sequelize';
import { describe, expect, it } from 'vitest';
import { sequelizeInstance } from '#database/connect.js';
import { runMigrations } from '#database/migrate.js';
import { seedInitialData } from '#database/seeders/initial-data.js';
import { up as normalizeQueenStatus } from '#database/migrations/202612140002-canonical-queen-status.js';
import { Users } from '#database/models-ts/users.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hives } from '#database/models-ts/hives.js';
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { Roles } from '#database/models-ts/roles.js';
import { Queen_cell_statuses } from '#database/models-ts/queen-cell-statuses.js';
import { Varroa_treatments } from '#database/models-ts/varroa-treatments.js';
import { seedAdminUser } from '#database/seeders/admin-data.js';

interface MigrationRow {
  name: string;
}

interface ColumnRow {
  table_name: string;
  column_name: string;
  data_type: string;
  character_maximum_length: number | null;
}

describe('database migrations and lookup bootstrap', () => {
  it('records both schema and queen-status migrations and can be safely rerun', async () => {
    await runMigrations();
    await runMigrations();
    const rows = await sequelizeInstance.query<MigrationRow>(
      'SELECT name FROM "SequelizeMeta" ORDER BY name',
      { type: QueryTypes.SELECT },
    );

    expect(rows.map(({ name }) => name)).toEqual([
      '202612140001-initial-schema',
      '202612140002-canonical-queen-status',
      '202612140003-align-legacy-schema',
    ]);
  });

  it('creates columns with types matching the Sequelize models', async () => {
    const rows = await sequelizeInstance.query<ColumnRow>(
      `SELECT table_name, column_name, data_type, character_maximum_length
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ( (table_name = 'hive_inspections' AND column_name IN ('inspection_time', 'brood_percentage', 'drone_comb_percentage', 'other_notes'))
            OR (table_name = 'major_inspections' AND column_name IN ('inspection_date', 'general_notes'))
            OR (table_name = 'locations' AND column_name = 'notes')
            OR (table_name = 'hives' AND column_name = 'description') )`,
      { type: QueryTypes.SELECT },
    );

    const columns = new Map(
      rows.map((row) => [
        `${row.table_name}.${row.column_name}`,
        { type: row.data_type, length: row.character_maximum_length },
      ]),
    );

    expect(columns.get('major_inspections.inspection_date')).toEqual({ type: 'date', length: null });
    expect(columns.get('hive_inspections.inspection_time')).toEqual({
      type: 'character varying',
      length: 5,
    });
    expect(columns.get('hive_inspections.brood_percentage')).toEqual({
      type: 'integer',
      length: null,
    });
    expect(columns.get('hive_inspections.drone_comb_percentage')).toEqual({
      type: 'numeric',
      length: null,
    });
    expect(columns.get('hive_inspections.other_notes')).toEqual({
      type: 'text',
      length: null,
    });
    expect(columns.get('major_inspections.general_notes')).toEqual({
      type: 'text',
      length: null,
    });
    expect(columns.get('locations.notes')).toEqual({
      type: 'text',
      length: null,
    });
    expect(columns.get('hives.description')).toEqual({
      type: 'character varying',
      length: 255,
    });
  });


  it('enforces required model columns and unique natural keys', async () => {
    const rows = await sequelizeInstance.query<{
      table_name: string;
      column_name: string;
      is_nullable: string;
    }>(
      `SELECT table_name, column_name, is_nullable
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ( (table_name = 'users' AND column_name IN ('username', 'email'))
            OR (table_name = 'locations' AND column_name IN ('user_id', 'name'))
            OR (table_name = 'hives' AND column_name IN ('location_id', 'hive_name'))
            OR (table_name = 'major_inspections' AND column_name IN ('location_id', 'inspection_date'))
            OR (table_name = 'hive_inspections' AND column_name IN
              ('major_inspection_id', 'hive_id', 'inspection_time', 'colony_health_status_id',
               'num_chambers', 'queen_status_id', 'brood_chambers_count', 'supers_count')) )`,
      { type: QueryTypes.SELECT },
    );

    expect(rows.length).toBe(16);
    expect(rows.every(({ is_nullable }) => is_nullable === 'NO')).toBe(true);

    const uniqueConstraints = await sequelizeInstance.query<{ constraint_name: string }>(
      `SELECT constraint_name FROM information_schema.table_constraints
       WHERE table_schema = 'public' AND constraint_type = 'UNIQUE'`,
      { type: QueryTypes.SELECT },
    );
    const names = new Set(uniqueConstraints.map(({ constraint_name }) => constraint_name));
    expect(names).toContain('uq_users_username');
    expect(names).toContain('uq_users_email');
    expect(names).toContain('roles_role_name_key');
    expect(names).toContain('uq_locations_user_name');
    expect(names).toContain('uq_hives_location_name');
    expect(names).toContain('uq_major_inspections_location_date');
    expect(names).toContain('uq_hive_inspections_major_hive');

    const inspectionTimeChecks = await sequelizeInstance.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM pg_constraint
       WHERE contype = 'c'
         AND conrelid = 'public.hive_inspections'::regclass
         AND pg_get_constraintdef(oid) LIKE '%inspection_time%'`,
      { type: QueryTypes.SELECT },
    );
    expect(inspectionTimeChecks[0]?.count).toBe('1');
  });

  it('seeds the canonical queen status and never seeds the temporary name', async () => {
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

    const rows = await sequelizeInstance.query<{ status_name: string; count: string }>(
      `SELECT status_name, COUNT(*)::text AS count
       FROM queen_statuses
       WHERE status_name IN ('Queen Cells Present', 'Queen Cells Present 2')
       GROUP BY status_name`,
      { type: QueryTypes.SELECT },
    );

    expect(rows).toEqual([{ status_name: 'Queen Cells Present', count: '1' }]);
  });

  it('moves inspection references before deleting the temporary queen status', async () => {
    const canonicalStatus = await Queen_statuses.findOne({
      where: { status_name: 'Queen Cells Present' },
    });
    const colonyHealth = await Colony_health_statuses.findOne({
      where: { status_name: 'Thriving' },
    });

    expect(canonicalStatus?.status_id).toBeDefined();
    expect(colonyHealth?.status_id).toBeDefined();

    let createdUserId: string | undefined;
    let legacyStatusId: number | undefined;

    try {
      const user = await Users.create({
        username: `migration-test-${Date.now()}`,
        email: `migration-test-${Date.now()}@example.test`,
        is_active: true,
      });
      createdUserId = user.user_id!;

      const location = await Locations.create({
        user_id: createdUserId,
        name: 'Migration test apiary',
        is_active: true,
      });
      const hive = await Hives.create({
        location_id: location.location_id!,
        hive_name: 'Migration test hive',
        is_active: true,
      });
      const majorInspection = await Major_inspections.create({
        location_id: location.location_id!,
        inspection_date: '2026-12-14',
      });
      const [legacyStatus] = await Queen_statuses.findOrCreate({
        where: { status_name: 'Queen Cells Present 2' },
        defaults: { status_name: 'Queen Cells Present 2', is_active: true },
      });
      legacyStatusId = legacyStatus.status_id!;

      const hiveInspection = await Hive_inspections.create({
        major_inspection_id: majorInspection.major_inspection_id!,
        hive_id: hive.hive_id!,
        inspection_time: '09:30',
        colony_health_status_id: colonyHealth!.status_id!,
        num_chambers: 1,
        queen_status_id: legacyStatusId,
        brood_chambers_count: 1,
        supers_count: 0,
      });

      await sequelizeInstance.transaction(async (transaction) => {
        await normalizeQueenStatus({
          sequelize: sequelizeInstance,
          transaction,
        });
      });

      await hiveInspection.reload();
      expect(hiveInspection.queen_status_id).toBe(canonicalStatus!.status_id);
      expect(await Queen_statuses.findByPk(legacyStatusId)).toBeNull();
    } finally {
      if (createdUserId) {
        await Users.destroy({ where: { user_id: createdUserId } });
      }
      if (legacyStatusId) {
        await Queen_statuses.destroy({ where: { status_id: legacyStatusId } });
      }
    }
  });
  it('refuses to bootstrap an administrator when explicit credentials are missing', async () => {
    const keys = [
      'INITIAL_ADMIN_EMAIL',
      'INITIAL_ADMIN_USERNAME',
      'INITIAL_ADMIN_PASSWORD',
    ] as const;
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
