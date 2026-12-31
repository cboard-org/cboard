import { addLocaleData } from 'react-intl';
import { APP_LANGS } from '../components/App/App.constants';

rs.mock('react-intl', () => ({
  ...rs.requireActual('react-intl'),
  addLocaleData: rs.fn()
}));

describe('react-intl locale data', () => {
  let registered;

  beforeAll(() => {
    require('../i18n');
    registered = new Set(
      addLocaleData.mock.calls.flat(2).map((data) => data.locale)
    );
  });

  it.each(APP_LANGS)('%s has its locale data registered', (lang) => {
    expect(registered).toContain(lang.split('-')[0]);
  });
});
