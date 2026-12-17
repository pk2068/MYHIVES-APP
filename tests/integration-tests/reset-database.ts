import { sequelizeInstance } from '#database/connect.js';

/**
 * Clears integration-test data while preserving the schema created from myhives_db_schema.sql.
 * This must only be used with the isolated integration-test database.
 */
export async function resetDatabase(): Promise<void> {
  await sequelizeInstance.query(`
    TRUNCATE TABLE
      user_roles,
      hive_inspections,
      major_inspections,
      hives,
      locations,
      users,
      roles,
      varroa_treatments,
      queen_cell_statuses,
      queen_statuses,
      colony_health_statuses
    RESTART IDENTITY CASCADE
  `);
}
