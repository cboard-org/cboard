/**
 * Polyfills that need to be available before any test modules are loaded.
 * This file runs first in Rstest's `setupFiles`, before setupTests.js.
 */
const { TextDecoder, TextEncoder } = require('util');
if (!global.TextDecoder) global.TextDecoder = TextDecoder;
if (!global.TextEncoder) global.TextEncoder = TextEncoder;
