/** @type {import('lint-staged').Configuration} */
const config = {
  // Globs must not overlap: lint-staged runs globs in parallel, and ESLint
  // must not read a file while Prettier is rewriting it.
  'src/**/*.{js,jsx,ts,tsx}': [
    'prettier --write --ignore-unknown',
    'eslint --max-warnings=0'
  ],
  '!(src/**/*.{js,jsx,ts,tsx})': 'prettier --write --ignore-unknown'
};

export default config;
