import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Get the current file's path
const __filename = fileURLToPath(import.meta.url);

console.log('Current file path:', __filename);
console.log(import.meta.url);

// Get the current directory's path
const __configDirname = path.dirname(__filename);
console.log('Current directory path:', __configDirname);

const envFile = process.env.NODE_ENV === 'test' ? '../../.env.test' : '../../.env';
console.log('Using environment file:', envFile);

// Load environment variables from .env file
const dotEnvConfigObject = dotenv.config({ path: path.resolve(__configDirname, envFile), override: false });
// console.log('dotenv config object:', dotEnvConfigObject);
// console.log('#############################-');
// Define the IConfig interface
interface IConfig {
  port: number;
  nodeEnv: string;
  databaseUrl: string;
  testDatabaseUrl: string;
  dbName: string;
  dbNameTest: string;
  dbUser: string;
  dbPassword: string;
  dbHost: string;
  dbPort: number;
  dbDialect: string;
  jwtSecret: string;
  refreshTokenSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  googleCallbackUrl: string;
  linkedinClientId: string;
  linkedinClientSecret: string;
  frontendUrl: string; // For CORS and OAuth redirects
  redisUrl: string; // Optional Redis URL
  tokenExpiry: string; // e.g., '1h', '15m'
  refreshTokenExpiry: string; // e.g., '7d'
}

// Map environment variables to the IConfig interface
const config: IConfig = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/beehive_db',
  testDatabaseUrl: process.env.TEST_DATABASE_URL || 'postgresql://user:password@localhost:5433/beehive_db_test',
  dbName: process.env.DB_NAME || 'myhives_db',
  dbNameTest: process.env.DB_NAME_TEST || 'myhives_db_test',
  dbUser: process.env.DB_USER || 'postgres',
  dbPassword: process.env.DB_PASSWORD || 'password',
  dbHost: process.env.DB_HOST || 'localhost',
  dbPort: parseInt(process.env.DB_PORT || '5432', 10),
  dbDialect: process.env.DB_DIALECT || 'postgres',
  jwtSecret: process.env.JWT_SECRET || 'supersecretjwtkeythatshouldbeverylongandrandom',
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET || 'supersecretrefreshjwtokenkeythatshouldbeverylongandrandom',
  googleClientId: process.env.GOOGLE_CLIENT_ID || 'foobar',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || 'foobarsecret',
  googleCallbackUrl: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/api/v1/auth/google-login/callback',
  linkedinClientId: process.env.LINKEDIN_CLIENT_ID || '',
  linkedinClientSecret: process.env.LINKEDIN_CLIENT_SECRET || '',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173', // My React default port
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379', // Default Redis URL
  tokenExpiry: process.env.TOKEN_EXPIRY || '15m',
  refreshTokenExpiry: process.env.REFRESH_TOKEN_EXPIRY || '7d',
};

// Production must never start with example JWT secrets or weak signing keys.
const defaultJwtSecret = 'supersecretjwtkeythatshouldbeverylongandrandom';
const defaultRefreshSecret = 'supersecretrefreshjwtokenkeythatshouldbeverylongandrandom';

if (
  config.nodeEnv === 'production' &&
  (
    config.jwtSecret === defaultJwtSecret ||
    config.refreshTokenSecret === defaultRefreshSecret ||
    config.jwtSecret.length < 32 ||
    config.refreshTokenSecret.length < 32 ||
    config.jwtSecret === config.refreshTokenSecret
  )
) {
  throw new Error('Production requires distinct, randomly generated JWT_SECRET and REFRESH_TOKEN_SECRET values of at least 32 characters.');
}

// Basic validation for critical environment variables
if (!config.jwtSecret || config.jwtSecret === 'supersecretjwtkeythatshouldbeverylongandrandom') {
  console.warn('WARNING: JWT_SECRET is not set or using default. Please set a strong secret in your .env file!');
}
if (!config.refreshTokenSecret || config.refreshTokenSecret === 'supersecretrefreshjwtokenkeythatshouldbeverylongandrandom') {
  console.warn('WARNING: REFRESH_TOKEN_SECRET is not set or using default. Please set a strong secret in your .env file!');
}

if (!config.databaseUrl || config.databaseUrl === 'unknown') {
  console.warn('WARNING: DATABASE_URL is not set or using default. Please configure your PostgreSQL connection in your .env file!');
}
if (config.nodeEnv === 'production' && (!config.googleClientId || !config.googleClientSecret || !config.linkedinClientId || !config.linkedinClientSecret)) {
  console.warn(
    'WARNING: OAuth client IDs/secrets are not set for production. Ensure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, LINKEDIN_CLIENT_ID, LINKEDIN_CLIENT_SECRET are configured.'
  );
}

export default config;
