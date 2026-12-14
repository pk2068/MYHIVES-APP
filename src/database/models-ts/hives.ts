import { Model, Table, Column, DataType, Index, Sequelize, ForeignKey, BelongsTo, HasMany } from 'sequelize-typescript';
import { Locations } from './locations.js';
//import { Hive_inspections } from './hive_inspections.js'; // Import hive_inspections model

export interface hivesAttributes {
  hive_id?: string;
  location_id: string;
  hive_name: string;
  description?: string;
  is_active?: boolean;
  created_at?: Date;
  updated_at?: Date;
}

@Table({
  tableName: 'hives',
  schema: 'public',
  timestamps: false,
})
export class Hives extends Model<hivesAttributes, hivesAttributes> implements hivesAttributes {
  @Column({
    primaryKey: true,
    type: DataType.UUID,
    defaultValue: Sequelize.literal('gen_random_uuid()'),
  })
  declare public hive_id?: string;

  @Index({ name: 'uq_hives_location_name', unique: true })
  @ForeignKey(() => Locations)
  @Column({ type: DataType.UUID, allowNull: false })
  declare public location_id: string;

  @BelongsTo(() => Locations) // This establishes the BelongsTo relationship with locations
  declare public location?: Locations; // Property to hold the associated location

  @Index({ name: 'uq_hives_location_name', unique: true })
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare public hive_name: string;

  @Column({
    allowNull: true,
    type: DataType.STRING,
  })
  declare public description?: string;

  @Column({
    allowNull: false,
    type: DataType.BOOLEAN,
    defaultValue: Sequelize.literal('true'),
  })
  declare public is_active?: boolean;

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

  //   // --- Associations for Hive Inspections ---
  //   @HasMany(() => hive_inspections, {
  //     foreignKey: 'hive_id', // The foreign key in the 'hive_inspections' table that links back to 'hives'
  //     as: 'hiveInspections', // Alias for when you include hive inspections with a hive
  //   })
  //   hiveInspections?: hive_inspections[]; // Property to hold an array of associated hive inspections
}
