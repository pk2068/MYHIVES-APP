import { Model, Table, Column, DataType, Index, Sequelize, ForeignKey } from 'sequelize-typescript';

import { Hives } from './hives.js'; // Import hives model
import { Major_inspections } from './major-inspections.js'; // Import major_inspections model

export interface hive_inspectionsAttributes {
  hive_inspection_id?: string;
  major_inspection_id: string;
  hive_id: string;
  inspection_time: string;
  colony_health_status_id: number;
  num_chambers: number;
  brood_frames_count?: number;
  brood_percentage?: number; // no longer string
  queen_status_id: number;
  approx_honey_weight_kg?: number;
  drone_comb_frames_count?: number;
  drone_comb_percentage?: number; // no longer string
  sugar_feed_added?: boolean;
  sugar_feed_quantity_kg?: number;
  brood_chambers_count: number;
  supers_count: number;
  queen_excluder_present?: boolean;
  num_varroa_mites_found?: number;
  varroa_treatment_id?: number;
  varroa_treatment_dosage?: string;
  raising_new_queen?: boolean;
  queen_cell_age_days?: number;
  queen_cell_status_id?: number;
  other_notes?: string;
  created_at?: Date;
  updated_at?: Date;
}

@Table({
  tableName: 'hive_inspections',
  schema: 'public',
  timestamps: false,
})
export class Hive_inspections extends Model<hive_inspectionsAttributes, hive_inspectionsAttributes> implements hive_inspectionsAttributes {
  @Column({
    primaryKey: true,
    type: DataType.UUID,
    defaultValue: Sequelize.literal('gen_random_uuid()'),
  })
  declare public hive_inspection_id?: string;

  @Index({ name: 'uq_hive_inspections_major_hive', unique: true })
  @ForeignKey(() => Major_inspections)
  @Column({ type: DataType.UUID, allowNull: false })
  declare public major_inspection_id: string;

  @Index({ name: 'uq_hive_inspections_major_hive', unique: true })
  @ForeignKey(() => Hives)
  @Column({ type: DataType.UUID, allowNull: false })
  declare public hive_id: string;

  //   @BelongsTo(() => hives, {
  //     foreignKey: 'hive_id',
  //     as: 'hive', // Alias for when you include the hive with a hive inspection
  //   })
  //   hive?: hives; // Property to hold the associated hive

  @Column({ type: DataType.STRING(5), allowNull: false })
  declare public inspection_time: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare public colony_health_status_id: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare public num_chambers: number;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public brood_frames_count?: number;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public brood_percentage?: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare public queen_status_id: number;

  @Column({
    allowNull: true,
    type: DataType.DECIMAL(8, 2),
  })
  declare public approx_honey_weight_kg?: number;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public drone_comb_frames_count?: number;

  @Column({
    allowNull: true,
    type: DataType.DECIMAL(3, 0),
  })
  declare public drone_comb_percentage?: number;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: Sequelize.literal('false') })
  declare public sugar_feed_added?: boolean;

  @Column({
    allowNull: true,
    type: DataType.DECIMAL(8, 2),
  })
  declare public sugar_feed_quantity_kg?: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare public brood_chambers_count: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare public supers_count: number;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: Sequelize.literal('false') })
  declare public queen_excluder_present?: boolean;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public num_varroa_mites_found?: number;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public varroa_treatment_id?: number;

  @Column({
    allowNull: true,
    type: DataType.STRING(255),
  })
  declare public varroa_treatment_dosage?: string;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: Sequelize.literal('false') })
  declare public raising_new_queen?: boolean;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public queen_cell_age_days?: number;

  @Column({
    allowNull: true,
    type: DataType.INTEGER,
  })
  declare public queen_cell_status_id?: number;

  @Column({
    allowNull: true,
    type: DataType.STRING,
  })
  declare public other_notes?: string;

  @Column({
    allowNull: true,
    type: DataType.DATE,
    defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
  })
  declare public created_at?: Date;

  @Column({
    allowNull: true,
    type: DataType.DATE,
    defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
  })
  declare public updated_at?: Date;

  // @BelongsTo(() => major_inspections, {
  //   foreignKey: 'major_inspection_id',
  //   as: 'majorInspection', // This alias is consistent with what you used in HiveInspectionService
  // })
  // majorInspection?: major_inspections; // Property to hold the associated major inspection
}
