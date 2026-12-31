import * as i18n from '../i18n';
import { APP_LANGS } from '../components/App/App.constants';
import { EMPTY_VOICES } from '../providers/SpeechProvider/SpeechProvider.constants';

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

describe('getVoiceURI', () => {
  const voice = (voiceURI, lang, voiceSource = 'local', rest = {}) => ({
    voiceURI,
    name: voiceURI,
    lang,
    voiceSource,
    ...rest
  });

  it.each([
    ['en-GB', 'en-US', 'en-GB'],
    ['pt-PT', 'pt-BR', 'pt-PT'],
    ['en-GB', 'en_US', 'en_GB'],
    ['en-GB', 'eng-USA', 'eng-GBR']
  ])('picks the %s voice when %s is listed before %s', (lang, other, same) => {
    const voices = [voice('other', other), voice('same', same)];
    expect(i18n.getVoiceURI(lang, voices)).toBe('same');
  });

  it('falls back to the first voice of the language', () => {
    const voices = [
      voice('de', 'de-DE'),
      voice('us', 'en-US'),
      voice('au', 'en-AU')
    ];
    expect(i18n.getVoiceURI('en-GB', voices)).toBe('us');
  });

  it('reports when no voice speaks the language', () => {
    expect(i18n.getVoiceURI('en-GB', [voice('de', 'de-DE')])).toBe(
      EMPTY_VOICES
    );
    expect(i18n.getVoiceURI('en-GB', [])).toBe(EMPTY_VOICES);
  });

  it('keeps a device voice over a cloud voice of the exact region', () => {
    const voices = [
      voice('us-local', 'en-US'),
      voice('gb-cloud', 'en-GB', 'cloud')
    ];
    expect(i18n.getVoiceURI('en-GB', voices)).toBe('us-local');
  });

  it('matches the region among cloud voices when there is no device voice', () => {
    const voices = [
      voice('us-cloud', 'en-US', 'cloud'),
      voice('gb-cloud', 'en-GB', 'cloud')
    ];
    expect(i18n.getVoiceURI('en-GB', voices)).toBe('gb-cloud');
  });

  it('keeps an offline voice over a browser voice that needs a connection', () => {
    const voices = [
      voice('us-offline', 'en-US', 'local', { localService: true }),
      voice('gb-online', 'en-GB', 'local', { localService: false })
    ];
    expect(i18n.getVoiceURI('en-GB', voices)).toBe('us-offline');
  });

  it.each([
    ['pt-BR', 'pt-PT'],
    ['pt_BR', 'pt_PT']
  ])('prefers a Portugal voice for Tetum (%s, %s)', (brazil, portugal) => {
    const voices = [voice('br', brazil), voice('pt', portugal)];
    expect(i18n.getVoiceURI('pt-TL', voices)).toBe('pt');
    expect(i18n.getVoiceURI('pt-TL', voices.slice(0, 1))).toBe('br');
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
