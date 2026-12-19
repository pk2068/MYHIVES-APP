// src/server.ts

import app from './appExpressInstance.js';
import config from './config/index.js';
import { connectDB } from './database/connect.js';
import { connectRedis } from './utils/redis.js';

const startServer = async () => {
  try {
    console.log('Attempting to connect to the database...');
    await connectDB();
    console.log('Database connected successfully.');

    console.log('Attempting to connect to Redis...');
    await connectRedis();
    console.log('Redis client initialized.');

    console.log('Starting BeeHive API server...');
    app.listen(config.port, () => {
      console.log(`⚡️[server]: Server is running on port ${config.port}`);
      console.log(`Environment: ${config.nodeEnv}`);
      console.log(`Frontend URL for CORS: ${config.frontendUrl}\n🙈-------------------------------------------\n\n`);
    });
  } catch (error) {
    console.error('❌ [server]: Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
