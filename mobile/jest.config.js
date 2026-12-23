/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts?(x)'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  moduleNameMapper: {
    '^react-native$': '<rootDir>/src/__tests__/react-native-mock.ts',
    '^expo-crypto$': '<rootDir>/src/__tests__/expo-crypto-mock.ts',
    '^expo-secure-store$': '<rootDir>/src/__tests__/expo-secure-store-mock.ts',
    '^@sentry/react-native$':
      '<rootDir>/src/__tests__/sentry-react-native-mock.ts',
    '^react-native-svg$': '<rootDir>/src/__tests__/react-native-svg-mock.ts',
  },
  clearMocks: true,
  collectCoverageFrom: [
    '{app,src}/**/*.{ts,tsx}',
    '!**/__tests__/**',
    '!**/*.d.ts',
  ],
  coverageDirectory: '../coverage/mobile',
  coverageReporters: ['text-summary'],
  // Measured 2026-12-05: 97.22 / 93.89 / 95.1 / 98.33. Raise as coverage grows.
  coverageThreshold: {
    global: { statements: 96, branches: 92, functions: 94, lines: 97 },
  },
};
