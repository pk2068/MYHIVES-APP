import { beforeAll, afterAll } from 'vitest';
import { sequelizeInstance, connectDB } from '#database/connect.js';
import { connectRedis, disconnectRedis } from '#utils/redis.js';
import { seedInitialData } from '#database/seeders/initial-data.js';

beforeAll(async () => {
  // Integration tests require a database created from myhives_db_schema.sql.
  // The test runner must never create or migrate the schema implicitly.
  await connectDB();
  await seedInitialData();
  await connectRedis();
});

afterAll(async () => {
  await sequelizeInstance.close();
  await disconnectRedis();
});
