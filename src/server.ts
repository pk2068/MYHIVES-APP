// src/server.ts

import app from './appExpressInstance.js';
import config from './config/index.js';
import { connectDB } from './database/connect.js'; // You'll create this function later
import { connectRedis } from './utils/redis.js';

const startServer = async () => {
  try {
    const testVar: any = 'This should trigger a warning without breaking the build';
    // 1. Connect to the database
    console.log('Attempting to connect to the database...');
    await connectDB();
    console.log('Database connected successfully.');

    // 2. Run the redis from src/utils/redis.ts
    console.log('Attempting to connect to Redis...');
    await connectRedis(); // 2. Call it here!
    console.log('Redis client initialized.');

    // 3. Start the Express server
    console.log('Starting BeeHive API server... with app.listen');
    app.listen(config.port, () => {
      console.log(`⚡️[server]: Server is running on port ${config.port}`);
      console.log(`Environment: ${config.nodeEnv}`);
      console.log(`Frontend URL for CORS: ${config.frontendUrl}\n🙈-------------------------------------------\n\n`);
    });
  } catch (error) {
    console.error('❌ [server]: Failed to start server:', error);
    process.exit(1); // Exit the process with an error code
  }
};

console.log('startServer();');
startServer();
