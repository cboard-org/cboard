import * as i18n from '../i18n';
import { APP_LANGS } from '../components/App/App.constants';

describe('i18n', () => {
  it('should strip Region Code', () => {
    expect(i18n.stripRegionCode('es-ES')).toBe('es');
  });
  it('should normalize Language Code', () => {
    expect(i18n.normalizeLanguageCode('ES-ES')).toBe('es-ES');
    expect(i18n.normalizeLanguageCode('es-es')).toBe('es-ES');
  });
  it('should normalize Language Code for two', () => {
    expect(i18n.normalizeLanguageCode('ES')).toBe('es');
    expect(i18n.normalizeLanguageCode('es')).toBe('es');
  });
});

describe('supported languages', () => {
  it.each(APP_LANGS)(
    '%s has a translation file with messages',
    async (lang) => {
      const { default: messages } = await i18n.importTranslation(lang);

      expect(Object.keys(messages).length).toBeGreaterThan(0);
    }
  );

  it.each(APP_LANGS)('%s has react-intl locale data', (lang) => {
    const locale = lang.slice(0, 2);
    const localeData = require(`react-intl/locale-data/${locale}`);

    expect(localeData.map((data) => data.locale)).toContain(locale);
  });
});
