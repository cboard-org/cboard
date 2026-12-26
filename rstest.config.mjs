import { pluginReact } from '@rsbuild/plugin-react';
import { defineConfig } from '@rstest/core';

// Set here so values from the shell can't change how the tests run.
process.env.NODE_ENV = 'test';
process.env.PUBLIC_URL = '';

export default defineConfig({
  plugins: [pluginReact()],
  include: [
    'src/**/__tests__/**/*.{js,jsx,ts,tsx}',
    'src/**/*.{spec,test}.{js,jsx,ts,tsx}'
  ],
  testEnvironment: 'jsdom',
  // In the default pool, `window` is Node's global, not the jsdom Window.
  pool: 'vmForks',
  globals: true,
  resetMocks: true,
  // Run afterEach and afterAll in declaration order, as Jest does.
  sequence: { hooks: 'list' },
  setupFiles: ['./src/setupPolyfills.js', './src/setupTests.js'],
  resolve: { alias: { ogv$: './__mocks__/ogv.js' } },
  // Keep .md files as files, as rsbuild.config.mjs does.
  tools: {
    rspack: { module: { rules: [{ test: /\.md$/, type: 'asset/resource' }] } }
  }
});
