import { Model, Table, Column, DataType, Index, Sequelize, ForeignKey, BelongsTo, HasMany } from 'sequelize-typescript';

import { Locations } from './locations.js'; // Import locations model
import { Hive_inspections } from './hive-inspections.js'; // Import hive_inspections model

export interface major_inspectionsAttributes {
  major_inspection_id?: string;
  location_id: string;
  inspection_date: string;
  general_notes?: string;
  created_at?: Date;
  updated_at?: Date;
}

@Table({
  tableName: 'major_inspections',
  schema: 'public',
  timestamps: false,
})
export class Major_inspections extends Model<major_inspectionsAttributes, major_inspectionsAttributes> implements major_inspectionsAttributes {
  @Column({
    primaryKey: true,
    type: DataType.UUID,
    defaultValue: Sequelize.literal('gen_random_uuid()'),
  })
  declare public major_inspection_id?: string;

  @Index({ name: 'uq_major_inspections_location_date', unique: true })
  @ForeignKey(() => Locations)
  @Column({ type: DataType.UUID, allowNull: false })
  declare public location_id: string;

  // @BelongsTo(() => locations) // This establishes the BelongsTo relationship with locations
  // location?: locations; // Property to hold the associated location

  @Index({ name: 'uq_major_inspections_location_date', unique: true })
  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare public inspection_date: string;

  @Column({
    allowNull: true,
    type: DataType.STRING,
  })
  declare public general_notes?: string;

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

  /*
  // --- Associations for Hive Inspections ---
  @HasMany(() => hive_inspections, {
    foreignKey: 'major_inspection_id', // The foreign key in the 'hive_inspections' table that links back to 'major_inspections'
    as: 'hiveInspections', // Alias for when you include hive inspections with a major inspection
  })
  declare public hiveInspections?: hive_inspections;
  */
}
