import { Model, Table, Column, DataType, ForeignKey, PrimaryKey, Sequelize } from 'sequelize-typescript';
import { Users } from './users.js';
import { Roles } from './roles.js';

export interface UserRolesAttributes {
  user_id: string;
  role_id: number;
  created_at?: Date;
  updated_at?: Date;
}

@Table({
  tableName: 'user_roles',
  schema: 'public',
  timestamps: true, // Useful for auditing when a role was assigned
  createdAt: 'created_at',
  updatedAt: 'updated_at',
})
export class UserRoles extends Model<UserRolesAttributes, UserRolesAttributes> implements UserRolesAttributes {
  @PrimaryKey
  @ForeignKey(() => Users)
  @Column({
    type: DataType.UUID,
    allowNull: false,
  })
  declare user_id: string;

  @PrimaryKey
  @ForeignKey(() => Roles)
  @Column({
    type: DataType.INTEGER,
    allowNull: false,
  })
  declare role_id: number;

  @Column({
    allowNull: true,
    type: DataType.DATE,
    defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
  })
  declare created_at?: Date;

  @Column({
    allowNull: true,
    type: DataType.DATE,
    defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
  })
  declare updated_at?: Date;
}
