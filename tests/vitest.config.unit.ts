import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [
    tsconfigPaths({
      projects: ['./tsconfig.test.json'],
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
    // Target only unit test files
    include: ['tests/unit-tests/**/*.test.ts', 'src/**/*.test.ts'],
    // Exclude setupFiles meant for integration tests (database cleanup, etc.)
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
    },
  },
});
