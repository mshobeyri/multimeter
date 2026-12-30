const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset({
  tsconfig: 'tsconfig.jest.json',
}).transform;

/** @type {import("jest").Config} **/
module.exports = {
  preset: 'ts-jest',
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  testMatch: [
    '<rootDir>/core/src/**/?(*.)+(test).[tj]s?(x)',
    '<rootDir>/src/**/?(*.)+(test).[tj]s?(x)',
    '<rootDir>/mmtview/src/**/?(*.)+(test).[tj]s?(x)',
    '<rootDir>/mmtmcp/src/**/?(*.)+(test).[tj]s?(x)',
    '<rootDir>/mmtcli/src/**/?(*.)+(test).[tj]s?(x)',
  ],
  testPathIgnorePatterns: [
    '/node_modules/',
  ],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    // Resolve workspace mmt-core imports for mmtview tests (package points at core/dist).
    '^mmt-core/(.*)$': '<rootDir>/core/src/$1',
    '^mmt-core$': '<rootDir>/core/src/index.ts',
  },
  collectCoverageFrom: [
    'core/src/**/*.{ts,tsx}',
    '!core/src/**/*.test.ts',
    '!core/src/**/*.d.ts',
  ],
};