import { Model, Table, Column, DataType, BelongsToMany } from 'sequelize-typescript';
import { Users } from './users.js';
import { UserRoles } from './user-roles.js';

export interface IRoleAttributes {
  role_id?: number;
  role_name: string;
  description?: string;
  is_active?: boolean;
}

@Table({
  tableName: 'roles',
  schema: 'public',
  timestamps: false,
})
export class Roles extends Model<IRoleAttributes, IRoleAttributes> implements IRoleAttributes {
  @Column({
    primaryKey: true,
    autoIncrement: true,
    type: DataType.INTEGER,
  })
  declare role_id?: number;

  @Column({
    type: DataType.STRING(50),
    unique: true,
    allowNull: false,
  })
  declare role_name: string;

  @Column({
    type: DataType.STRING(255),
    allowNull: true,
  })
  declare description?: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  })
  declare is_active: boolean;

  //@BelongsToMany(() => Users, () => UserRoles)
  declare users?: Users[];
}
