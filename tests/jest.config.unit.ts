import type { Config } from 'jest';

const config: Config = {
  rootDir: '../',
  testEnvironment: 'node',
  //   extensionsToTreatAsEsm: ['.ts'],
  testMatch: ['<rootDir>/tests/unit-tests/**/*.test.ts', '<rootDir>/src/**/*.test.ts'],
  transformIgnorePatterns: [],

  moduleNameMapper: {
    '^#config/(.*)$': '<rootDir>/src/config/$1',
    '^#controllers/(.*)$': '<rootDir>/src/controllers/$1',
    '^#database/(.*)$': '<rootDir>/src/database/$1',
    '^#middleware/(.*)$': '<rootDir>/src/middleware/$1',
    '^#repositories/(.*)$': '<rootDir>/src/repositories/$1',
    '^#routes/(.*)$': '<rootDir>/src/routes/$1',
    '^#services/(.*)$': '<rootDir>/src/services/$1',
    '^#types/(.*)$': '<rootDir>/src/types/$1',
    '^#utils/(.*)$': '<rootDir>/src/utils/$1',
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
          type: 'es6',
        },
      },
    ],
  },

  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
};

export default config;
