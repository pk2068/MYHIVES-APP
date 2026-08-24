import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.DB_PORT = process.env.DB_PORT_TEST || '5433';
process.env.DB_NAME = 'myhives_db_test';
process.env.NODE_ENV = 'test';

/** @type {import('jest').Config} */
const config = {
  rootDir: '../',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/integration-tests/**/*.test.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/integration-tests/setup.ts'],
  forceExit: true,
  maxWorkers: 1,

  transformIgnorePatterns: [],

  moduleNameMapper: {
    // Alias matching with .js extension
    '^#config/(.*)\\.js$': '<rootDir>/src/config/$1',
    '^#controllers/(.*)\\.js$': '<rootDir>/src/controllers/$1',
    '^#database/(.*)\\.js$': '<rootDir>/src/database/$1',
    '^#middleware/(.*)\\.js$': '<rootDir>/src/middleware/$1',
    '^#repositories/(.*)\\.js$': '<rootDir>/src/repositories/$1',
    '^#routes/(.*)\\.js$': '<rootDir>/src/routes/$1',
    '^#services/(.*)\\.js$': '<rootDir>/src/services/$1',
    '^#types/(.*)\\.js$': '<rootDir>/src/types/$1',
    '^#utils/(.*)\\.js$': '<rootDir>/src/utils/$1',

    // Fallback without .js extension
    '^#config/(.*)$': '<rootDir>/src/config/$1',
    '^#controllers/(.*)$': '<rootDir>/src/controllers/$1',
    '^#database/(.*)$': '<rootDir>/src/database/$1',
    '^#middleware/(.*)$': '<rootDir>/src/middleware/$1',
    '^#repositories/(.*)$': '<rootDir>/src/repositories/$1',
    '^#routes/(.*)$': '<rootDir>/src/routes/$1',
    '^#services/(.*)$': '<rootDir>/src/services/$1',
    '^#types/(.*)$': '<rootDir>/src/types/$1',
    '^#utils/(.*)$': '<rootDir>/src/utils/$1',


    // Catch-all for any generic path alias or subpath import ending in .js
    '^@/(.*)\\.js$': '<rootDir>/../src/$1',
    '^@/(.*)$': '<rootDir>/../src/$1',
    '^#(.*)\\.js$': '<rootDir>/../src/$1',
    '^#(.*)$': '<rootDir>/../src/$1',
    
    // Strip .js from relative imports
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },

  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      {
        swcrc: false,
        jsc: {
          target: 'es2022',
          parser: {
            syntax: 'typescript',
            tsx: false,
            decorators: true,
          },
          transform: {
            legacyDecorator: true,
            decoratorMetadata: true,
          },
        },
        module: {
          type: 'commonjs',
          noInterop: false,
        },
      },
    ],
  },

  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
};

export default config;