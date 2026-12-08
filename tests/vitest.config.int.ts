import { defineConfig } from 'vitest/config';
// import tsconfigPaths from 'vite-tsconfig-paths';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables before test execution
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.DB_PORT = process.env.DB_PORT_TEST || '5433';
process.env.DB_NAME = 'myhives_db_test';
process.env.NODE_ENV = 'test';

export default defineConfig({
  // plugins: [
  //   tsconfigPaths({
  //     projects: ['./tsconfig.test.json'],
  //   }),
  // ],
  root: path.resolve(__dirname, '..'),
  resolve: {
    tsconfigPaths: true, // ADD THIS
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/integration-tests/**/*.test.ts'],
    setupFiles: ['./tests/integration-tests/setup.ts'],

    pool: 'forks',
    fileParallelism: false,
    maxWorkers: 1,

    teardownTimeout: 5000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
    },
  },
});
