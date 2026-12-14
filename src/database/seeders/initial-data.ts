import type { Transaction } from 'sequelize';
import { sequelizeInstance } from '../connect.js';
import { Roles } from '../models-ts/roles.js';
import { Colony_health_statuses } from '../models-ts/colony-health-statuses.js';
import { Queen_statuses } from '../models-ts/queen-statuses.js';
import { Queen_cell_statuses } from '../models-ts/queen-cell-statuses.js';
import { Varroa_treatments } from '../models-ts/varroa-treatments.js';

type LookupDefinition = { status_name: string; is_active: boolean };
type TreatmentDefinition = { treatment_name: string; is_active: boolean };

export async function seedRolesData(transaction?: Transaction): Promise<void> {
  const roleDefinitions = [
    { role_name: 'admin', description: 'System Administrator with full access', is_active: true },
    { role_name: 'user', description: 'Standard user managing their own apiary resources', is_active: true },
    {
      role_name: 'spectator',
      description: 'Read-only access to public location summaries and active hive counts',
      is_active: true,
    },
    { role_name: 'vet', description: 'Veterinarian with global read-only access', is_active: true },
  ] as const;

  for (const role of roleDefinitions) {
    await Roles.findOrCreate({
      where: { role_name: role.role_name },
      defaults: { ...role },
      transaction,
    });
  }
}

async function seedStatuses(
  model: typeof Colony_health_statuses | typeof Queen_statuses | typeof Queen_cell_statuses,
  definitions: LookupDefinition[],
  transaction: Transaction,
): Promise<void> {
  for (const definition of definitions) {
    await model.findOrCreate({
      where: { status_name: definition.status_name },
      defaults: definition,
      transaction,
    });
  }
}

async function seedTreatments(
  definitions: TreatmentDefinition[],
  transaction: Transaction,
): Promise<void> {
  for (const definition of definitions) {
    await Varroa_treatments.findOrCreate({
      where: { treatment_name: definition.treatment_name },
      defaults: definition,
      transaction,
    });
  }
}

/**
 * Idempotently seeds only canonical roles and lookup values.
 * It never creates sample users, apiary locations, hives or inspections.
 */
export async function seedInitialData(): Promise<void> {
  await sequelizeInstance.transaction(async (transaction) => {
    await seedRolesData(transaction);

    await seedStatuses(Colony_health_statuses, [
      { status_name: 'Thriving', is_active: true },
      { status_name: 'Weak', is_active: true },
      { status_name: 'Failing', is_active: true },
      { status_name: 'Unchanged', is_active: true },
      { status_name: 'Unknown', is_active: true },
    ], transaction);

    await seedStatuses(Queen_statuses, [
      { status_name: 'Seen', is_active: true },
      { status_name: 'Not Seen', is_active: true },
      { status_name: 'Laying Well', is_active: true },
      { status_name: 'Queen Cells Present', is_active: true },
      { status_name: 'Superseded', is_active: true },
      { status_name: 'Absent', is_active: true },
      { status_name: 'Virgin', is_active: true },
      { status_name: 'Unknown', is_active: true },
    ], transaction);

    await seedStatuses(Queen_cell_statuses, [
      { status_name: 'Open', is_active: true },
      { status_name: 'Closed', is_active: true },
      { status_name: 'Hatched', is_active: true },
      { status_name: 'Destroyed', is_active: true },
      { status_name: 'Emerging', is_active: true },
      { status_name: 'Unknown', is_active: true },
    ], transaction);

    await seedTreatments([
      { treatment_name: 'Formic Acid', is_active: true },
      { treatment_name: 'Oxalic Acid', is_active: true },
      { treatment_name: 'Apivar', is_active: true },
      { treatment_name: 'Api Life Var', is_active: true },
      { treatment_name: 'Mite Away Quick Strips', is_active: true },
      { treatment_name: 'None', is_active: true },
      { treatment_name: 'Other', is_active: true },
    ], transaction);
  });

  console.log('✓ Canonical roles and lookup values are ready.');
}
