import { defineConfig } from 'vitest/config';
import path from 'path';

// The application config loads .env.test when NODE_ENV is "test".
process.env.NODE_ENV = 'test';

export default defineConfig({
  root: path.resolve(__dirname, '..'),
  resolve: {
    tsconfigPaths: true,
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
