import type { Sequelize, Transaction } from 'sequelize';

interface MigrationContext {
  sequelize: Sequelize;
  transaction: Transaction;
}

/**
 * Brings the original MyHives schema in line with the current Sequelize models.
 * Existing rows are preserved. PostgreSQL will abort this migration atomically
 * if a conversion, NOT NULL constraint, or unique constraint cannot be applied.
 */
export async function up({ sequelize, transaction }: MigrationContext): Promise<void> {
  const statements = [
    // Widen free-form notes and narrow the inspection time to the model contract.
    'ALTER TABLE locations ALTER COLUMN notes TYPE TEXT',
    'ALTER TABLE major_inspections ALTER COLUMN general_notes TYPE TEXT',
    'ALTER TABLE hive_inspections ALTER COLUMN other_notes TYPE TEXT',
    'ALTER TABLE hive_inspections ALTER COLUMN inspection_time TYPE VARCHAR(5)',

    // Convert the legacy string date to the DATEONLY type used by the model.
    'ALTER TABLE major_inspections ALTER COLUMN inspection_date TYPE DATE USING inspection_date::date',

    // Required user identity fields.
    'ALTER TABLE users ALTER COLUMN username SET NOT NULL',
    'ALTER TABLE users ALTER COLUMN email SET NOT NULL',

    // Required location and hive identity fields.
    'ALTER TABLE locations ALTER COLUMN user_id SET NOT NULL',
    'ALTER TABLE locations ALTER COLUMN name SET NOT NULL',
    'ALTER TABLE locations ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE hives ALTER COLUMN location_id SET NOT NULL',
    'ALTER TABLE hives ALTER COLUMN hive_name SET NOT NULL',
    'ALTER TABLE hives ALTER COLUMN is_active SET NOT NULL',

    // Required major inspection fields.
    'ALTER TABLE major_inspections ALTER COLUMN location_id SET NOT NULL',
    'ALTER TABLE major_inspections ALTER COLUMN inspection_date SET NOT NULL',

    // Legacy boolean flags were nullable despite model defaults of false. Normalize
    // NULL to the model default before enforcing NOT NULL; do not invent FK/identity data.
    `UPDATE hive_inspections SET
       sugar_feed_added = COALESCE(sugar_feed_added, FALSE),
       queen_excluder_present = COALESCE(queen_excluder_present, FALSE),
       raising_new_queen = COALESCE(raising_new_queen, FALSE)
     WHERE sugar_feed_added IS NULL
        OR queen_excluder_present IS NULL
        OR raising_new_queen IS NULL`,

    // Required hive inspection fields. Treatment and queen-cell status remain optional.
    'ALTER TABLE hive_inspections ALTER COLUMN major_inspection_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN hive_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN inspection_time SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN colony_health_status_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN num_chambers SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN queen_status_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN brood_chambers_count SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN supers_count SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN sugar_feed_added SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN queen_excluder_present SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN raising_new_queen SET NOT NULL',

    // Lookup and role names are mandatory in the models.
    'ALTER TABLE roles ALTER COLUMN role_name SET NOT NULL',
    'ALTER TABLE roles ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE colony_health_statuses ALTER COLUMN status_name SET NOT NULL',
    'ALTER TABLE colony_health_statuses ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE queen_statuses ALTER COLUMN status_name SET NOT NULL',
    'ALTER TABLE queen_statuses ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE queen_cell_statuses ALTER COLUMN status_name SET NOT NULL',
    'ALTER TABLE queen_cell_statuses ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE varroa_treatments ALTER COLUMN treatment_name SET NOT NULL',
    'ALTER TABLE varroa_treatments ALTER COLUMN is_active SET NOT NULL',

    // Add each natural-key constraint only when an equivalent UNIQUE constraint is absent.
    ...[
      ['users', 'uq_users_username', 'username'],
      ['users', 'uq_users_email', 'email'],
      ['users', 'uq_users_google_id', 'google_id'],
      ['users', 'uq_users_linkedin_id', 'linkedin_id'],
      ['roles', 'uq_roles_role_name', 'role_name'],
      ['locations', 'uq_locations_user_name', 'user_id, name'],
      ['hives', 'uq_hives_location_name', 'location_id, hive_name'],
      ['major_inspections', 'uq_major_inspections_location_date', 'location_id, inspection_date'],
      ['hive_inspections', 'uq_hive_inspections_major_hive', 'major_inspection_id, hive_id'],
      ['colony_health_statuses', 'uq_colony_health_statuses_name', 'status_name'],
      ['queen_statuses', 'uq_queen_statuses_name', 'status_name'],
      ['queen_cell_statuses', 'uq_queen_cell_statuses_name', 'status_name'],
      ['varroa_treatments', 'uq_varroa_treatments_name', 'treatment_name'],
    ].map(([table, constraint, columns]) => `DO $mig$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE contype = 'u'
            AND conrelid = format('public.%I', '${table}')::regclass
            AND pg_get_constraintdef(oid) = 'UNIQUE (' || '${columns}' || ')'
        ) THEN
          EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I UNIQUE (${columns})', '${table}', '${constraint}');
        END IF;
      END $mig$`),

    // The fresh-schema migration already creates this CHECK constraint. Add it
    // only when no equivalent check exists, so both migration paths converge.
    `DO $mig$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE contype = 'c'
            AND conrelid = 'public.hive_inspections'::regclass
            AND pg_get_constraintdef(oid) LIKE '%inspection_time%'
        ) THEN
          ALTER TABLE public.hive_inspections
            ADD CONSTRAINT chk_hive_inspections_inspection_time
            CHECK (inspection_time ~ '^([0-9]|[01][0-9]|2[0-3]):[0-5][0-9]
    'CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles(role_id)',
    'CREATE INDEX IF NOT EXISTS idx_locations_lat_lon ON locations(latitude, longitude)',
    'CREATE INDEX IF NOT EXISTS idx_hive_inspections_hive_id ON hive_inspections(hive_id)',

    `CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`,
    ...['users', 'locations', 'hives', 'major_inspections', 'hive_inspections'].flatMap(
      (table) => [
        `DROP TRIGGER IF EXISTS trg_${table}_updated_at ON ${table}`,
        `CREATE TRIGGER trg_${table}_updated_at
          BEFORE UPDATE ON ${table}
          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()`,
      ],
    ),
  ];

  for (const statement of statements) {
    await sequelize.query(statement, { transaction });
  }
}
);
        END IF;
      END $migimport type { Sequelize, Transaction } from 'sequelize';

interface MigrationContext {
  sequelize: Sequelize;
  transaction: Transaction;
}

/**
 * Brings the original MyHives schema in line with the current Sequelize models.
 * Existing rows are preserved. PostgreSQL will abort this migration atomically
 * if a conversion, NOT NULL constraint, or unique constraint cannot be applied.
 */
export async function up({ sequelize, transaction }: MigrationContext): Promise<void> {
  const statements = [
    // Widen free-form notes and narrow the inspection time to the model contract.
    'ALTER TABLE locations ALTER COLUMN notes TYPE TEXT',
    'ALTER TABLE major_inspections ALTER COLUMN general_notes TYPE TEXT',
    'ALTER TABLE hive_inspections ALTER COLUMN other_notes TYPE TEXT',
    'ALTER TABLE hive_inspections ALTER COLUMN inspection_time TYPE VARCHAR(5)',

    // Convert the legacy string date to the DATEONLY type used by the model.
    'ALTER TABLE major_inspections ALTER COLUMN inspection_date TYPE DATE USING inspection_date::date',

    // Required user identity fields.
    'ALTER TABLE users ALTER COLUMN username SET NOT NULL',
    'ALTER TABLE users ALTER COLUMN email SET NOT NULL',

    // Required location and hive identity fields.
    'ALTER TABLE locations ALTER COLUMN user_id SET NOT NULL',
    'ALTER TABLE locations ALTER COLUMN name SET NOT NULL',
    'ALTER TABLE locations ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE hives ALTER COLUMN location_id SET NOT NULL',
    'ALTER TABLE hives ALTER COLUMN hive_name SET NOT NULL',
    'ALTER TABLE hives ALTER COLUMN is_active SET NOT NULL',

    // Required major inspection fields.
    'ALTER TABLE major_inspections ALTER COLUMN location_id SET NOT NULL',
    'ALTER TABLE major_inspections ALTER COLUMN inspection_date SET NOT NULL',

    // Legacy boolean flags were nullable despite model defaults of false. Normalize
    // NULL to the model default before enforcing NOT NULL; do not invent FK/identity data.
    `UPDATE hive_inspections SET
       sugar_feed_added = COALESCE(sugar_feed_added, FALSE),
       queen_excluder_present = COALESCE(queen_excluder_present, FALSE),
       raising_new_queen = COALESCE(raising_new_queen, FALSE)
     WHERE sugar_feed_added IS NULL
        OR queen_excluder_present IS NULL
        OR raising_new_queen IS NULL`,

    // Required hive inspection fields. Treatment and queen-cell status remain optional.
    'ALTER TABLE hive_inspections ALTER COLUMN major_inspection_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN hive_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN inspection_time SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN colony_health_status_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN num_chambers SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN queen_status_id SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN brood_chambers_count SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN supers_count SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN sugar_feed_added SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN queen_excluder_present SET NOT NULL',
    'ALTER TABLE hive_inspections ALTER COLUMN raising_new_queen SET NOT NULL',

    // Lookup and role names are mandatory in the models.
    'ALTER TABLE roles ALTER COLUMN role_name SET NOT NULL',
    'ALTER TABLE roles ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE colony_health_statuses ALTER COLUMN status_name SET NOT NULL',
    'ALTER TABLE colony_health_statuses ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE queen_statuses ALTER COLUMN status_name SET NOT NULL',
    'ALTER TABLE queen_statuses ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE queen_cell_statuses ALTER COLUMN status_name SET NOT NULL',
    'ALTER TABLE queen_cell_statuses ALTER COLUMN is_active SET NOT NULL',
    'ALTER TABLE varroa_treatments ALTER COLUMN treatment_name SET NOT NULL',
    'ALTER TABLE varroa_treatments ALTER COLUMN is_active SET NOT NULL',

    // Add each natural-key constraint only when an equivalent UNIQUE constraint is absent.
    ...[
      ['users', 'uq_users_username', 'username'],
      ['users', 'uq_users_email', 'email'],
      ['users', 'uq_users_google_id', 'google_id'],
      ['users', 'uq_users_linkedin_id', 'linkedin_id'],
      ['roles', 'uq_roles_role_name', 'role_name'],
      ['locations', 'uq_locations_user_name', 'user_id, name'],
      ['hives', 'uq_hives_location_name', 'location_id, hive_name'],
      ['major_inspections', 'uq_major_inspections_location_date', 'location_id, inspection_date'],
      ['hive_inspections', 'uq_hive_inspections_major_hive', 'major_inspection_id, hive_id'],
      ['colony_health_statuses', 'uq_colony_health_statuses_name', 'status_name'],
      ['queen_statuses', 'uq_queen_statuses_name', 'status_name'],
      ['queen_cell_statuses', 'uq_queen_cell_statuses_name', 'status_name'],
      ['varroa_treatments', 'uq_varroa_treatments_name', 'treatment_name'],
    ].map(([table, constraint, columns]) => `DO $mig$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE contype = 'u'
            AND conrelid = format('public.%I', '${table}')::regclass
            AND pg_get_constraintdef(oid) = 'UNIQUE (' || '${columns}' || ')'
        ) THEN
          EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I UNIQUE (${columns})', '${table}', '${constraint}');
        END IF;
      END $mig$`),

,

    'CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles(role_id)',
    'CREATE INDEX IF NOT EXISTS idx_locations_lat_lon ON locations(latitude, longitude)',
    'CREATE INDEX IF NOT EXISTS idx_hive_inspections_hive_id ON hive_inspections(hive_id)',

    `CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = CURRENT_TIMESTAMP;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`,
    ...['users', 'locations', 'hives', 'major_inspections', 'hive_inspections'].flatMap(
      (table) => [
        `DROP TRIGGER IF EXISTS trg_${table}_updated_at ON ${table}`,
        `CREATE TRIGGER trg_${table}_updated_at
          BEFORE UPDATE ON ${table}
          FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()`,
      ],
    ),
  ];

  for (const statement of statements) {
    await sequelize.query(statement, { transaction });
  }
}
