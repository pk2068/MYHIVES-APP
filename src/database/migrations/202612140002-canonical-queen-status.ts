import { Sequelize, Transaction } from 'sequelize';

interface MigrationContext {
  sequelize: Sequelize;
  transaction: Transaction;
}

/**
 * Normalize the temporary legacy queen status without losing inspection links.
 * If both names exist, inspection references are reassigned before the old
 * lookup row is deleted. If only the temporary value exists, rename it in place.
 */
export async function up({ sequelize, transaction }: MigrationContext): Promise<void> {
  await sequelize.query(
    `DO $$
    DECLARE
      legacy_id INTEGER;
      canonical_id INTEGER;
    BEGIN
      SELECT status_id INTO legacy_id
      FROM queen_statuses
      WHERE status_name = 'Queen Cells Present 2';

      IF legacy_id IS NULL THEN
        RETURN;
      END IF;

      SELECT status_id INTO canonical_id
      FROM queen_statuses
      WHERE status_name = 'Queen Cells Present';

      IF canonical_id IS NULL THEN
        UPDATE queen_statuses
        SET status_name = 'Queen Cells Present'
        WHERE status_id = legacy_id;
      ELSE
        UPDATE hive_inspections
        SET queen_status_id = canonical_id
        WHERE queen_status_id = legacy_id;

        DELETE FROM queen_statuses
        WHERE status_id = legacy_id;
      END IF;
    END $$;`,
    { transaction },
  );
}

/**
 * Deliberately irreversible: when duplicate lookup rows are merged, original
 * references cannot be reconstructed reliably during rollback.
 */
export async function down(): Promise<void> {
  throw new Error(
    'Migration 202612140002 is irreversible: legacy queen status references were normalized.',
  );
}
