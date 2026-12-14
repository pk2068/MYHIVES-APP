import { describe, expect, it } from 'vitest';
import { sequelizeInstance } from '#database/connect.js';
import { runMigrations } from '#database/migrate.js';
import { seedInitialData } from '#database/seeders/initial-data.js';
import { Roles } from '#database/models-ts/roles.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { Queen_cell_statuses } from '#database/models-ts/queen-cell-statuses.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Varroa_treatments } from '#database/models-ts/varroa-treatments.js';
import { Users } from '#database/models-ts/users.js';
import { Locations } from '#database/models-ts/locations.js';
import { Hives } from '#database/models-ts/hives.js';
import { Major_inspections } from '#database/models-ts/major-inspections.js';
import { Hive_inspections } from '#database/models-ts/hive-inspections.js';
import { up as normalizeQueenStatus } from '#database/migrations/202612140002-canonical-queen-status.js';

describe('database migrations and lookup seeding', () => {
  it('keeps migrations and lookup seeds repeatable', async () => {
    await runMigrations('up');
    await seedInitialData();
    await seedInitialData();

    expect(await Roles.count()).toBe(4);
    expect(await Colony_health_statuses.count()).toBe(5);
    expect(await Queen_statuses.count()).toBe(8);
    expect(await Queen_cell_statuses.count()).toBe(6);
    expect(await Varroa_treatments.count()).toBe(7);

    expect(await Queen_statuses.count({ where: { status_name: 'Queen Cells Present' } })).toBe(1);
    expect(await Queen_statuses.count({ where: { status_name: 'Queen Cells Present 2' } })).toBe(0);

    const [migrationRows] = await sequelizeInstance.query<{ name: string }>(
      'SELECT name FROM "SequelizeMeta"',
    );
    expect(migrationRows).toHaveLength(2);
  });
  it('merges the temporary queen status without losing inspection references', async () => {
    const canonical = await Queen_statuses.findOne({ where: { status_name: 'Queen Cells Present' } });
    const health = await Colony_health_statuses.findOne();
    expect(canonical?.status_id).toBeDefined();
    expect(health?.status_id).toBeDefined();

    const legacy = await Queen_statuses.create({
      status_name: 'Queen Cells Present 2',
      is_active: true,
    });
    const user = await Users.create({
      username: 'legacy_status_migration_user',
      email: 'legacy-status-migration@myhives.test',
      password_hash: 'test-only',
      is_active: true,
    });
    const location = await Locations.create({
      user_id: user.user_id!,
      name: 'Legacy status migration apiary',
    });
    const hive = await Hives.create({
      location_id: location.location_id!,
      hive_name: 'LEGACY-01',
      is_active: true,
    });
    const majorInspection = await Major_inspections.create({
      location_id: location.location_id!,
      inspection_date: '2026-12-14',
    });
    const inspection = await Hive_inspections.create({
      major_inspection_id: majorInspection.major_inspection_id!,
      hive_id: hive.hive_id!,
      inspection_time: '10:30',
      colony_health_status_id: health!.status_id!,
      queen_status_id: legacy.status_id!,
      num_chambers: 2,
      brood_chambers_count: 1,
      supers_count: 1,
    });

    await sequelizeInstance.transaction(async (transaction) => {
      await normalizeQueenStatus({ sequelize: sequelizeInstance, transaction });
    });

    const refreshedInspection = await Hive_inspections.findByPk(inspection.hive_inspection_id);
    expect(refreshedInspection?.queen_status_id).toBe(canonical!.status_id);
    expect(await Queen_statuses.count({ where: { status_name: 'Queen Cells Present 2' } })).toBe(0);
    expect(await Queen_statuses.count({ where: { status_name: 'Queen Cells Present' } })).toBe(1);
  });

});
