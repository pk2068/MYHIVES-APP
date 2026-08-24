import type { Config } from 'jest';

const config: Config = {
  testEnvironment: 'node',
  extensionsToTreatAsEsm: ['.ts'],
  testRegex: '.*\\.test\\.ts$',

  transformIgnorePatterns: [],

  moduleNameMapper: {
    '^#config/(.*)$': '<rootDir>/src/config/$1',
    '^#utils/(.*)$': '<rootDir>/src/utils/$1',
    // Strips .js extension so Jest resolves TypeScript source files (.ts)
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },

  transform: {
    '^.+\\.ts$': [
      '@swc/jest',
      {
        swcrc: false, // Prevents SWC from treating tsconfig.json as an .swcrc file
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
          // type: 'es6',
          type: 'commonjs',
        },
      },
    ],
  },

  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.d.ts'],
};

export default config;
