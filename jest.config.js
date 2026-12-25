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
  setupFiles: ['<rootDir>/src/setupPolyfills.js'],
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.js'],
  transform: {
    '\\.(js|jsx|mjs|cjs|ts|tsx)$': [
      'babel-jest',
      {
        presets: [['babel-preset-react-app', { runtime: 'automatic' }]],
        babelrc: false,
        configFile: false
      }
    ],
    '^(?!.*\\.(js|jsx|mjs|cjs|ts|tsx|css|json)$)':
      '<rootDir>/jest.fileTransform.js'
  },
  transformIgnorePatterns: [
    'node_modules/(?!idb|microsoft-cognitiveservices-speech-sdk)'
  ],
  moduleNameMapper: {
    '\\.(css|less)$': '<rootDir>/src/__mocks__/styleMock.js',
    '^ogv$': '<rootDir>/__mocks__/ogv.js'
  },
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
