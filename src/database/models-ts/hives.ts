import { Model, Table, Column, DataType, Index, Sequelize, ForeignKey, BelongsTo, HasMany } from 'sequelize-typescript';
import { Locations } from './locations.js';
//import { Hive_inspections } from './hive_inspections.js'; // Import hive_inspections model

export interface hivesAttributes {
  hive_id?: string;
  location_id: string;
  hive_name: string;
  description?: string;
  is_active?: boolean;
  deactivated_by_location?: boolean;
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

  @BelongsTo(() => Locations)
  declare public location?: Locations;

  @Index({ name: 'uq_hives_location_name', unique: true })
  @Column({ type: DataType.STRING(255), allowNull: false })
  declare public hive_name: string;

  @Column({
    allowNull: true,
    type: DataType.STRING(255),
  })
  declare public description?: string;

  @Column({
    allowNull: false,
    type: DataType.BOOLEAN,
    defaultValue: Sequelize.literal('true'),
  })
  declare public is_active?: boolean;

  /**
   * True only when the hive was deactivated automatically because its location
   * was deactivated. It allows location reactivation to restore only affected
   * hives, without reactivating hives that were already inactive.
   */
  @Column({
    allowNull: false,
    type: DataType.BOOLEAN,
    defaultValue: false,
  })
  declare public deactivated_by_location?: boolean;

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
}
