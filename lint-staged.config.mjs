/** @type {import('lint-staged').Configuration} */
const config = {
  '*': 'prettier --write --ignore-unknown',
  'src/**/*.{js,jsx,ts,tsx}': 'eslint --max-warnings=0'
};

export default config;
