import { describe, expect, it } from 'vitest';
import { sequelizeInstance } from '#database/connect.js';
import { runMigrations } from '#database/migrate.js';
import { seedInitialData } from '#database/seeders/initial-data.js';
import { Roles } from '#database/models-ts/roles.js';
import { Queen_statuses } from '#database/models-ts/queen-statuses.js';
import { Queen_cell_statuses } from '#database/models-ts/queen-cell-statuses.js';
import { Colony_health_statuses } from '#database/models-ts/colony-health-statuses.js';
import { Varroa_treatments } from '#database/models-ts/varroa-treatments.js';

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
});
