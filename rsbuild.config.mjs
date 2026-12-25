import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from '@rsbuild/core';
import { pluginNodePolyfill } from '@rsbuild/plugin-node-polyfill';
import { pluginReact } from '@rsbuild/plugin-react';

const { homepage } = JSON.parse(readFileSync('./package.json', 'utf8'));

export default defineConfig(({ command, envMode }) => {
  const isBuild = command === 'build';
  // Don't take the mode from NODE_ENV: with NODE_ENV=development in the shell,
  // `npm run build` would make a development build.
  const mode = isBuild ? 'production' : 'development';
  // The native apps load the build from disk, so their build (ccboard) sets
  // homepage to "." to get relative paths.
  const publicUrl = isBuild && homepage === '.' ? '.' : '';

  return {
    mode,
    // Node polyfills: mime-types needs `path`.
    plugins: [pluginReact(), pluginNodePolyfill()],
    source: {
      // Compile dependencies too, or their newer syntax breaks older devices.
      // Only in builds: in dev it breaks hot reload, and the app doesn't start.
      include: isBuild ? [{ and: [/node_modules/, { not: /core-js/ }] }] : [],
      define: {
        ...loadEnv({ mode, prefixes: ['REACT_APP_'] }).publicVars,
        'process.env.PUBLIC_URL': JSON.stringify(publicUrl)
      }
    },
    html: { template: './public/index.html' },
    output: {
      distPath: 'build',
      assetPrefix: `${publicUrl}/`,
      // sw-precache-config.js looks for 8-character hashes.
      filenameHash: 'contenthash:8',
      minify: envMode !== 'cordova-debug',
      sourceMap: true
    },
    // Keep one main bundle, as sw-precache and the CI size check expect.
    splitChunks: false,
    tools: {
      // Fonts load relative to the CSS file, so they also work from disk.
      cssExtract: { loaderOptions: { publicPath: 'auto' } },
      rspack: {
        // Keep .md files as files. With `assetsInclude`, small ones become data:
        // URLs, which the CSP blocks, so "More languages" would show no text.
        module: { rules: [{ test: /\.md$/, type: 'asset/resource' }] }
      }
    }
  };
});
