import { createClient } from 'redis';
import config from '../config/index.js';

const redisClient = createClient({
  url: config.redisUrl,
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));

export const connectRedis = async (): Promise<void> => {
  if (redisClient.isOpen) {
    return;
  }

  try {
    await redisClient.connect();
    await redisClient.ping();
    console.log('✅ Redis connected and health check passed.');
  } catch (error) {
    console.error('❌ Redis connection or health check failed:', error);

    // Redis is required for refresh sessions, token revocation and OAuth state.
    // Do not allow the API to start in a partially functional authentication state.
    if (redisClient.isOpen) {
      try {
        await redisClient.quit();
      } catch {
        // Preserve the original connection/health-check error.
      }
    }

    throw error;
  }
};

export const disconnectRedis = async (): Promise<void> => {
  if (!redisClient.isOpen) {
    return;
  }

  await redisClient.quit();
  console.log('✅ Redis disconnected successfully');
};

export default redisClient;
