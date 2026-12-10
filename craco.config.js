const NodePolyfillPlugin = require('node-polyfill-webpack-plugin');

module.exports = {
  webpack: {
    entry: './src/index.js',
    plugins: [new NodePolyfillPlugin({ excludeAliases: ['console'] })],
    resolve: {
      extensions: ['.web.js', '.mjs', '.js', '.json', '.web.jsx', '.jsx']
    },
    configure: (webpackConfig, { env, paths }) => {
      const isCordovaDebug = process.argv.includes('--cordova-debug');
      if (isCordovaDebug) {
        webpackConfig.mode = 'development';
        webpackConfig.optimization = { minimize: false };
        console.log('Cordova debug mode enabled');
      }

      if (
        process.env.CI &&
        Array.isArray(webpackConfig.optimization?.minimizer)
      ) {
        // Docker CI hosts expose host CPU count to os.availableParallelism(),
        // causing minimizer workers to OOM the 8 GiB container.
        webpackConfig.optimization.minimizer.forEach((plugin) => {
          if (plugin?.options && 'parallel' in plugin.options) {
            plugin.options.parallel = 2;
          }
        });
      }

      webpackConfig.ignoreWarnings = [
        function ignoreSourcemapsloaderWarnings(warning) {
          return (
            warning.module?.resource.includes('node_modules') &&
            warning.details?.includes('source-map-loader')
          );
        }
      ];

      return webpackConfig;
    }
  },
  babel: {
    plugins: ['babel-plugin-transform-import-meta']
  },
  jest: {
    configure: {
      setupFiles: ['<rootDir>/src/setupPolyfills.js']
    }
  }
};
