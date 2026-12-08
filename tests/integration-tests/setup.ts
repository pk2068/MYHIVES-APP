import { beforeAll, beforeEach, afterAll } from 'vitest';
import { sequelizeInstance } from '#database/connect.js'; // Y
import { connectDB } from '#database/connect.js'; // You might need to adjust the path based on your project structure
import { connectRedis, disconnectRedis } from '#utils/redis.js'; // Import the connectRedis function

beforeAll(async () => {
  // Establish and verify the connection to db_test on port 5433
  // Use db.connect() if using raw 'pg' Pool
  //await sequelizeInstance.authenticate();
  await connectDB();
  await connectRedis(); // Ensure Redis is connected before running tests
});

beforeEach(async () => {
  // // Wipe all data and reset auto-incrementing IDs before every single test
  // // Add all your database tables to this list
  // const query = 'TRUNCATE TABLE users, locations, hives RESTART IDENTITY CASCADE;';
  // // Execute the raw query
  // await sequelizeInstance.query(query);
});

afterAll(async () => {
  // Terminate the connection pool so Jest exits cleanly without hanging
  // Use db.end() if using raw 'pg' Pool
  await sequelizeInstance.close();
  await disconnectRedis(); // Ensure Redis is disconnected after running tests
});
