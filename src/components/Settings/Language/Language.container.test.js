import { LanguageContainer } from './Language.container';
import API from '../../../api';

jest.mock('../../../api', () => ({ updateSettings: jest.fn() }));
jest.mock('../../../idb/arasaac/arasaacdb', () => ({
  getArasaacDB: () => ({ initTextStore: jest.fn() })
}));

describe('LanguageContainer', () => {
  beforeEach(() => {
    // The error dialog's accept button opens the TTS app through these Cordova
    // plugins.
    window.cordova = { plugins: { market: { open: jest.fn() } } };
    global.startApp = { set: () => ({ start: jest.fn() }) };
  });

  afterEach(() => {
    delete window.cordova;
    delete global.startApp;
  });

  it('switches to the downloading language when the error dialog is accepted', () => {
    const onLangChange = jest.fn();
    const container = new LanguageContainer({
      lang: 'en-US',
      langs: ['en-US', 'es-ES'],
      onLangChange,
      downloadingLang: {
        isdownloading: true,
        marketId: 'com.example.tts',
        selectedLang: 'es-ES',
        continueOnline: true
      }
    });
    container.setState = jest.fn();

    container.onErrorDialogAcepted();

    expect(onLangChange).toHaveBeenCalledWith('es-ES', false);
    expect(API.updateSettings).toHaveBeenCalledWith({
      language: { lang: 'es-ES' }
    });
  });
});
