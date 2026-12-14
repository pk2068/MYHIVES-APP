import { QueryTypes } from 'sequelize';
import { describe, expect, it } from 'vitest';
import { sequelizeInstance } from '#database/connect.js';
import { seedInitialData } from '#database/seeders/initial-data.js';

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
  it('records both schema and queen-status migrations', async () => {
    const rows = await sequelizeInstance.query<MigrationRow>(
      'SELECT name FROM "SequelizeMeta" ORDER BY name',
      { type: QueryTypes.SELECT },
    );

    expect(rows.map(({ name }) => name)).toEqual([
      '202612140001-initial-schema',
      '202612140002-canonical-queen-status',
    ]);
  });

  it('creates columns with types matching the Sequelize models', async () => {
    const rows = await sequelizeInstance.query<ColumnRow>(
      `SELECT table_name, column_name, data_type, character_maximum_length
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND ( (table_name = 'hive_inspections' AND column_name IN ('inspection_time', 'brood_percentage', 'drone_comb_percentage', 'other_notes'))
            OR (table_name = 'major_inspections' AND column_name = 'general_notes')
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

    expect(columns.get('hive_inspections.inspection_time')).toEqual({
      type: 'time without time zone',
      length: null,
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
      type: 'character varying',
      length: 255,
    });
    expect(columns.get('major_inspections.general_notes')).toEqual({
      type: 'text',
      length: null,
    });
    expect(columns.get('locations.notes')).toEqual({
      type: 'character varying',
      length: 255,
    });
    expect(columns.get('hives.description')).toEqual({
      type: 'character varying',
      length: 255,
    });
  });

  it('seeds the canonical queen status and never seeds the temporary name', async () => {
    await seedInitialData();
    await seedInitialData();

    const rows = await sequelizeInstance.query<{ status_name: string; count: string }>(
      `SELECT status_name, COUNT(*)::text AS count
       FROM queen_statuses
       WHERE status_name IN ('Queen Cells Present', 'Queen Cells Present 2')
       GROUP BY status_name`,
      { type: QueryTypes.SELECT },
    );

    expect(rows).toEqual([{ status_name: 'Queen Cells Present', count: '1' }]);
  });
});
