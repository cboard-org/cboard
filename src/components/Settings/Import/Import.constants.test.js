import { IMPORT_CONFIG_BY_EXTENSION } from './Import.constants';

rs.mock('../../../api', () => ({}));

// Import.helpers imports this module back, so the first one the app loads
// decides whether they work.
it('has an importer for every extension when it loads first', () => {
  expect(IMPORT_CONFIG_BY_EXTENSION).toEqual({
    json: expect.any(Function),
    zip: expect.any(Function),
    obz: expect.any(Function),
    obf: expect.any(Function)
  });
});
