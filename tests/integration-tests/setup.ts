import { beforeAll, beforeEach, afterAll } from '@jest/globals';
import { sequelizeInstance } from '../../src/database/connect'; // Y

beforeAll(async () => {
  // Establish and verify the connection to db_test on port 5433
  // Use db.connect() if using raw 'pg' Pool
  await sequelizeInstance.authenticate();
});

beforeEach(async () => {
  // Wipe all data and reset auto-incrementing IDs before every single test
  // Add all your database tables to this list
  const query = 'TRUNCATE TABLE users, locations, hives RESTART IDENTITY CASCADE;';

  // Execute the raw query
  await sequelizeInstance.query(query);
});

afterAll(async () => {
  // Terminate the connection pool so Jest exits cleanly without hanging
  // Use db.end() if using raw 'pg' Pool
  //await sequelizeInstance.close();
});
