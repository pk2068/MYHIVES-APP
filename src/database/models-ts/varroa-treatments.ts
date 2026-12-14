import { Model, Table, Column, DataType, Index, Sequelize, ForeignKey } from 'sequelize-typescript';

export interface varroa_treatmentsAttributes {
  treatment_id?: number;
  treatment_name: string;
  is_active: boolean;
}

@Table({
  tableName: 'varroa_treatments',
  schema: 'public',
  timestamps: false,
})
export class Varroa_treatments extends Model<varroa_treatmentsAttributes, varroa_treatmentsAttributes> implements varroa_treatmentsAttributes {
  @Column({
    primaryKey: true,
    autoIncrement: true,
    type: DataType.INTEGER,
    // defaultValue: Sequelize.literal("nextval('varroa_treatments_treatment_id_seq'::regclass)"),
  })
  declare public treatment_id?: number;

  @Column({ type: DataType.STRING(100), allowNull: false, unique: true })
  declare public treatment_name: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  })
  declare public is_active: boolean;
}
