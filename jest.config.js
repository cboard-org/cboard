// Set here so values from the shell can't change how the tests run.
process.env.BABEL_ENV = 'test';
process.env.NODE_ENV = 'test';
process.env.PUBLIC_URL = '';

module.exports = {
  roots: ['<rootDir>/src'],
  testMatch: [
    '<rootDir>/src/**/__tests__/**/*.{js,jsx,ts,tsx}',
    '<rootDir>/src/**/*.{spec,test}.{js,jsx,ts,tsx}'
  ],
  testEnvironment: 'jsdom',
  resetMocks: true,
  setupFiles: ['react-app-polyfill/jsdom', '<rootDir>/src/setupPolyfills.js'],
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.js'],
  transform: {
    '\\.(js|jsx|mjs|cjs|ts|tsx)$':
      'react-scripts/config/jest/babelTransform.js',
    '^(?!.*\\.(js|jsx|mjs|cjs|ts|tsx|css|json)$)':
      'react-scripts/config/jest/fileTransform.js'
  },
  transformIgnorePatterns: [
    'node_modules/(?!idb|microsoft-cognitiveservices-speech-sdk)'
  ],
  moduleNameMapper: {
    '\\.module\\.css$': 'identity-obj-proxy',
    '\\.(css|less)$': '<rootDir>/src/__mocks__/styleMock.js',
    '^ogv$': '<rootDir>/__mocks__/ogv.js'
  },
  watchPlugins: [
    'jest-watch-typeahead/filename',
    'jest-watch-typeahead/testname'
  ],
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/config.js',
    '!src/index.js',
    '!src/common/renderHook.js',
    '!src/components/**/index.js',
    '!src/providers/**/index.js',
    '!src/components/**/*.messages.js',
    '!src/components/**/*.container.js',
    '!src/components/**/*.helpers.js',
    '!src/components/Board/SymbolSearch/SymbolSearch.component.js',
    '!src/components/Board/TileEditor/TileEditor.component.js',
    '!src/registerServiceWorker.js'
  ]
};
