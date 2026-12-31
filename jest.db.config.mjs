import base from './jest.config.ts';

// The tests that use a real PostgreSQL: npm run test:db
/** @type {import('jest').Config} */
const config = {
  ...base,
  testPathIgnorePatterns: ['/node_modules/'],
  testMatch: ['<rootDir>/tests/db/**/*.test.ts'],
  globalSetup: '<rootDir>/tests/db/global-setup.ts',
  setupFiles: ['<rootDir>/tests/db/env.ts'],
  // They share one database
  maxWorkers: 1,
  testTimeout: 15_000,
};

export default config;
