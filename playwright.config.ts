import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright Configuration for Cboard E2E Tests
 *
 * Configuration optimized for fastest execution:
 * - Maximum parallel execution with optimal worker count
 * - Headless mode for faster execution
 * - Essential browser coverage only (Chrome + Firefox)
 * - Minimal media capture for speed
 * - Optimized timeouts
 *
 * @see https://playwright.dev/docs/test-configuration
 */

// Test credentials configuration
export const testCredentials = {
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || 'sk_0000000000000000000',
  email: process.env.TEST_USER_EMAIL || 'anything@cboard.io',
  password: process.env.TEST_USER_PASSWORD || 'lote10mza126'
};

// Set environment variables for backward compatibility
process.env.TEST_USER_EMAIL = testCredentials.email;
process.env.TEST_USER_PASSWORD = testCredentials.password;
process.env.ELEVENLABS_API_KEY = testCredentials.elevenLabsApiKey;

// Set PLAYWRIGHT_BASE_URL to test a deployed app, such as https://app.qa.cboard.io.
// Without it, the tests run against the local build/ (run `npm run build` first).
const localURL = 'http://127.0.0.1:4173';
const baseURL = process.env.PLAYWRIGHT_BASE_URL || localURL;

const config = defineConfig({
  /* Balanced timeout settings */
  expect: {
    timeout: 10 * 1000
  },

  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,

  /* Maximum parallel execution */
  fullyParallel: true,

  /* Essential browser coverage for fastest execution */
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome']
      }
    },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox']
      }
    },
    /* Single mobile project for mobile coverage */
    {
      name: 'mobile',
      use: {
        ...devices['Pixel 5']
      }
    }
  ],

  /* Minimal reporter for speed */
  reporter: [
    ['junit', { outputFile: 'test-results/results.xml' }],
    ['html', { open: 'never' }],
    ['list']
  ],

  /* Retry once on CI so one flaky test doesn't fail the job. No retries locally - let failures fail fast */
  retries: process.env.CI ? 1 : 0,

  testDir: './tests',

  /* Balanced timeout settings */
  timeout: 60 * 1000, // Increased test timeout for slower browsers,

  use: {
    /* Balanced timeout settings for reliability vs speed */
    actionTimeout: 15 * 1000,

    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,

    /* Longer navigation timeout for slow environments */
    navigationTimeout: 60 * 1000,

    /* Screenshots and traces of failures only, to keep runs fast */
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    video: 'off'
  },

  /* Optimal worker count for cross-browser stability */
  workers: process.env.CI ? 5 : 5, // Reduced for stability

  /* Serve the local build/ unless PLAYWRIGHT_BASE_URL points elsewhere */
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'node scripts/serve-build.js',
        reuseExistingServer: !process.env.CI,
        url: localURL
      }
});

export default config;
