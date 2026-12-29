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

describe('getDefaultLang', () => {
  afterEach(() => {
    rs.restoreAllMocks();
  });

  const setDeviceLang = (lang) =>
    rs.spyOn(window.navigator, 'language', 'get').mockReturnValue(lang);

  it.each(APP_LANGS)('should pick %s on a device set to it', (lang) => {
    setDeviceLang(lang);

    expect(i18n.getDefaultLang(APP_LANGS)).toBe(lang);
  });

  it('should ignore the letter case of the device language', () => {
    setDeviceLang('pt-pt');

    expect(i18n.getDefaultLang(APP_LANGS)).toBe('pt-PT');
  });

  it.each([
    ['es-GT', 'es-ES'],
    ['pt', 'pt-BR'],
    ['zh-Hans-CN', 'zh-CN']
  ])(
    'should pick the same language if %s is not available',
    (deviceLang, expected) => {
      setDeviceLang(deviceLang);

      expect(i18n.getDefaultLang(APP_LANGS)).toBe(expected);
    }
  );

  it('should pick another region if the device region has no voice', () => {
    setDeviceLang('pt-PT');

    expect(i18n.getDefaultLang(['en-US', 'pt-BR'])).toBe('pt-BR');
  });

  it('should not mistake Filipino for Finnish', () => {
    setDeviceLang('fil-PH');

    expect(i18n.getDefaultLang(APP_LANGS)).toBe('en-US');
  });

  it('should fall back to English, or to the first language without it', () => {
    setDeviceLang('is-IS');

    expect(i18n.getDefaultLang(APP_LANGS)).toBe('en-US');
    expect(i18n.getDefaultLang(['de-DE', 'fr-FR'])).toBe('de-DE');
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
