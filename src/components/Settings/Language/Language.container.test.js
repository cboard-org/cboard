import { LanguageContainer } from './Language.container';
import API from '../../../api';

rs.mock('../../../api', () => ({ updateSettings: rs.fn() }));
rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  onAndroidPause: rs.fn()
}));
rs.mock('../../../idb/arasaac/arasaacdb', () => ({
  getArasaacDB: () => ({ initTextStore: rs.fn() })
}));

function createContainer({
  downloadingLang = {},
  downloadingLangError = { ttsError: false, langError: true }
} = {}) {
  const onLangChange = rs.fn();
  const container = new LanguageContainer({
    lang: 'en-US',
    langs: ['en-US', 'es-ES'],
    onLangChange,
    downloadingLang: {
      isdownloading: true,
      marketId: 'com.example.tts',
      selectedLang: 'es-ES',
      continueOnline: true,
      ...downloadingLang
    }
  });
  container.state.downloadingLangError = downloadingLangError;
  container.setState = rs.fn();
  return { container, onLangChange };
}

describe('LanguageContainer', () => {
  let setStartApp;
  let startTtsApp;

  beforeEach(() => {
    // The error dialog's accept button opens Play Store or the TTS app through
    // these Cordova plugins.
    window.cordova = { plugins: { market: { open: rs.fn() } } };
    startTtsApp = rs.fn();
    setStartApp = rs.fn(() => ({ start: startTtsApp }));
    global.startApp = { set: setStartApp };
  });

  afterEach(() => {
    delete window.cordova;
    delete global.startApp;
  });

  it('switches to the downloading language when the error dialog is accepted', () => {
    const { container, onLangChange } = createContainer();

    container.onErrorDialogAcepted();

    expect(onLangChange).toHaveBeenCalledWith('es-ES', false);
    expect(API.updateSettings).toHaveBeenCalledWith({
      language: { lang: 'es-ES' }
    });
    expect(setStartApp).toHaveBeenCalledWith({
      application: 'com.example.tts'
    });
    expect(startTtsApp).toHaveBeenCalledTimes(1);
    expect(window.cordova.plugins.market.open).not.toHaveBeenCalled();
  });

  it('does not change language when continueOnline is false', () => {
    const { container, onLangChange } = createContainer({
      downloadingLang: { continueOnline: false }
    });

    container.onErrorDialogAcepted();

    expect(onLangChange).not.toHaveBeenCalled();
    expect(API.updateSettings).not.toHaveBeenCalled();
    expect(startTtsApp).toHaveBeenCalledTimes(1);
  });

  it('saves the downloading language and opens Play Store on a TTS engine error', () => {
    const { container, onLangChange } = createContainer({
      downloadingLangError: { ttsError: true, langError: false }
    });

    container.onErrorDialogAcepted();

    expect(onLangChange).toHaveBeenCalledWith('es-ES', false);
    expect(API.updateSettings).toHaveBeenCalledWith({
      language: { lang: 'es-ES' }
    });
    expect(window.cordova.plugins.market.open).toHaveBeenCalledWith(
      'com.example.tts'
    );
    expect(setStartApp).not.toHaveBeenCalled();
  });
});
