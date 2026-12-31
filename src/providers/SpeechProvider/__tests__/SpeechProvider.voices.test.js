import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import speechReducer from '../SpeechProvider.reducer';
import languageReducer from '../../LanguageProvider/LanguageProvider.reducer';
import {
  changeVoice,
  getVoices,
  updateLangSpeechStatus
} from '../SpeechProvider.actions';
import { changeLang } from '../../LanguageProvider/LanguageProvider.actions';
import { login } from '../../../components/Account/Login/Login.actions';
import tts from '../tts';

// tts.js and the API client load the app store on import; keep the real one out.
rs.mock('../../../store');

const english = {
  voiceURI: 'en-voice',
  lang: 'en-US',
  name: 'English',
  voiceSource: 'local'
};
const spanish = {
  voiceURI: 'es-voice',
  lang: 'es-ES',
  name: 'Español',
  voiceSource: 'local'
};

function storeWith({
  lang = 'en-US',
  voiceLang = 'en-US',
  voiceURI = 'en-voice',
  voices = []
} = {}) {
  const reducer = combineReducers({
    speech: speechReducer,
    language: languageReducer
  });
  const initial = reducer(undefined, { type: '@@init' });
  return createStore(
    reducer,
    {
      language: { ...initial.language, lang },
      speech: {
        ...initial.speech,
        voices,
        options: { ...initial.speech.options, lang: voiceLang, voiceURI }
      }
    },
    applyMiddleware(thunk)
  );
}

afterEach(() => rs.restoreAllMocks());

describe('getVoices', () => {
  it('gives device and cloud voices one shape', async () => {
    rs.spyOn(tts, 'getVoices').mockResolvedValue([
      { voiceURI: 'en-voice', lang: 'en-US', name: 'English' },
      {
        ShortName: 'es-ES-ElenaNeural',
        Locale: 'es-ES',
        DisplayName: 'Elena',
        Gender: 'Female'
      }
    ]);
    const store = storeWith();

    const voices = await store.dispatch(getVoices());

    expect(voices).toEqual([
      english,
      {
        voiceURI: 'es-ES-ElenaNeural',
        lang: 'es-ES',
        name: 'Elena (es-ES) - Female',
        voiceSource: 'cloud'
      }
    ]);
    expect(store.getState().speech.voices).toEqual(voices);
  });

  it('drops a voice whose language ends in a dash', async () => {
    rs.spyOn(tts, 'getVoices').mockResolvedValue([
      english,
      { voiceURI: 'broken', lang: 'en-', name: 'Broken' }
    ]);
    const store = storeWith();

    expect(await store.dispatch(getVoices())).toEqual([english]);
  });
});

describe('updateLangSpeechStatus', () => {
  // The voices are in the store and passed to the thunk, as at app start:
  // getVoices stores them, then the caller passes them on.
  it('picks a voice in the app language when the current voice speaks another', async () => {
    const store = storeWith({
      lang: 'es-ES',
      voiceLang: 'en-US',
      voiceURI: 'en-voice',
      voices: [english, spanish]
    });

    await store.dispatch(updateLangSpeechStatus([english, spanish]));

    expect(store.getState().language.lang).toBe('es-ES');
    expect(store.getState().speech.options.voiceURI).toBe('es-voice');
  });

  it('switches to a language the device can speak when it has no voice for the app language', async () => {
    const store = storeWith({
      lang: 'es-ES',
      voiceLang: 'es-ES',
      voiceURI: 'es-voice',
      voices: [english]
    });

    await store.dispatch(updateLangSpeechStatus([english]));

    expect(store.getState().language.lang).toBe('en-US');
    expect(store.getState().speech.options.voiceURI).toBe('en-voice');
  });

  it('marks langsFetched as true with empty langs when no voices are available', async () => {
    const store = storeWith({ voices: [] });

    await expect(store.dispatch(updateLangSpeechStatus([]))).rejects.toThrow(
      'TTS engine does not have a supported language.'
    );

    expect(store.getState().language.langsFetched).toBe(true);
    expect(store.getState().language.langs).toEqual([]);
    expect(store.getState().language.localLangs).toEqual([]);
  });

  it('marks langsFetched as true with empty langs when voices only have unsupported languages', async () => {
    const unsupported = {
      voiceURI: 'xx-voice',
      lang: 'xx-XX',
      name: 'Unsupported',
      voiceSource: 'local'
    };
    const store = storeWith({ voices: [unsupported] });

    await expect(
      store.dispatch(updateLangSpeechStatus([unsupported]))
    ).rejects.toThrow('TTS engine does not have a supported language.');

    expect(store.getState().language.langsFetched).toBe(true);
    expect(store.getState().language.langs).toEqual([]);
  });
});

describe('voice across refreshes', () => {
  const british = { voiceURI: 'gb-voice', lang: 'en-GB', name: 'British' };
  const serbian = { voiceURI: 'sr-voice', lang: 'sr-RS', name: 'Serbian' };
  const mexican = { voiceURI: 'mx-voice', lang: 'es-MX', name: 'Mexican' };

  const loadVoices = (store, voices) => {
    rs.spyOn(tts, 'getVoices').mockResolvedValue(voices);
    return store.dispatch(getVoices());
  };
  // What SpeechProvider does on every app start.
  const refresh = async (store, voices) =>
    store.dispatch(updateLangSpeechStatus(await loadVoices(store, voices)));
  // Then saves the same language again in Settings, which is not a switch.
  const logIn = async (store, settings) => {
    await store.dispatch(login({ activatedData: { id: 'u1', settings } }));
    store.dispatch(changeLang(store.getState().language.lang));
  };

  const appAndVoice = (store) => {
    const { language, speech } = store.getState();
    const { voiceURI, lang } = speech.options;
    return { appLang: language.lang, voiceURI, voiceLang: lang };
  };
  const americanVoice = {
    appLang: 'en-GB',
    voiceURI: 'en-voice',
    voiceLang: 'en-US'
  };

  it('keeps the chosen voice when the app language loses its voices', async () => {
    const australian = { voiceURI: 'au-voice', lang: 'en-AU', name: 'Aussie' };
    const chosenVoice = { voiceURI: 'au-voice', voiceLang: 'en-AU' };
    const store = storeWith();
    await refresh(store, [british, english, australian]);
    store.dispatch(changeLang('en-GB'));
    store.dispatch(changeVoice('au-voice', 'en-AU'));

    await refresh(store, [english, australian]);
    expect(appAndVoice(store)).toEqual({ appLang: 'en-US', ...chosenVoice });

    await refresh(store, [british, english, australian]);
    expect(appAndVoice(store)).toEqual({ appLang: 'en-US', ...chosenVoice });

    // The voice still follows a region the user picks.
    store.dispatch(changeLang('en-GB'));
    expect(store.getState().speech.options.voiceURI).toBe('gb-voice');
  });

  it.each(['sr-SP', 'sr-RS'])(
    "keeps the account's voice after a login when the guest used %s",
    async (guestLang) => {
      const voices = [serbian, english, british];
      const store = storeWith();
      await refresh(store, voices);
      store.dispatch(changeLang(guestLang));
      expect(store.getState().speech.options.voiceURI).toBe('sr-voice');
      const allLangs = ['en-GB', 'en-US', 'sr-RS', 'sr-SP'];
      expect(store.getState().speech.langs).toEqual(allLangs);

      await logIn(store, {
        language: { lang: 'en-GB' },
        speech: { voiceURI: 'en-voice' }
      });
      expect(appAndVoice(store)).toEqual(americanVoice);
      expect(store.getState().speech.langs).toEqual(allLangs);

      await refresh(store, voices);
      expect(appAndVoice(store)).toEqual(americanVoice);
    }
  );

  it.each([
    ['sr-SP', 'sr-RS'],
    ['sr-RS', 'sr-SP']
  ])(
    'keeps a Montenegrin voice after a login from %s to %s',
    async (guestLang, accountLang) => {
      const montenegrin = { voiceURI: 'me-voice', lang: 'sr-ME', name: 'ME' };
      const voices = [montenegrin, serbian];
      const store = storeWith();
      await refresh(store, voices);
      store.dispatch(changeLang(guestLang));
      expect(store.getState().speech.options.voiceURI).toBe('sr-voice');

      const chosenVoice = { voiceURI: 'me-voice', voiceLang: 'sr-ME' };
      await logIn(store, {
        language: { lang: accountLang },
        speech: { voiceURI: 'me-voice' }
      });
      expect(appAndVoice(store)).toEqual({
        appLang: accountLang,
        ...chosenVoice
      });
      await refresh(store, voices);
      expect(appAndVoice(store)).toEqual({
        appLang: accountLang,
        ...chosenVoice
      });

      // Switching, installing a voice or losing the chosen one picks sr-RS.
      const serbianVoice = { voiceURI: 'sr-voice', voiceLang: 'sr-RS' };
      store.dispatch(changeLang(guestLang));
      expect(appAndVoice(store)).toEqual({
        appLang: guestLang,
        ...serbianVoice
      });
      store.dispatch(changeVoice('me-voice', 'sr-ME'));
      store.dispatch(changeLang(guestLang, true));
      expect(appAndVoice(store)).toEqual({
        appLang: guestLang,
        ...serbianVoice
      });
      store.dispatch(changeVoice('me-voice', 'sr-ME'));
      await refresh(store, [serbian]);
      expect(appAndVoice(store)).toEqual({
        appLang: guestLang,
        ...serbianVoice
      });
    }
  );

  it('keeps the voice when the app does not support the account language', async () => {
    const voices = [british, english, mexican];
    const store = storeWith({ lang: 'en-GB' });
    await refresh(store, voices);

    await logIn(store, { language: { lang: 'es-MX' } });
    expect(appAndVoice(store)).toEqual(americanVoice);

    await refresh(store, voices);
    expect(appAndVoice(store)).toEqual(americanVoice);

    // The voice still follows the languages the user picks.
    store.dispatch(changeLang('en-US'));
    store.dispatch(changeLang('en-GB'));
    expect(store.getState().speech.options.voiceURI).toBe('gb-voice');
  });

  // Speech settings reload the voices without updating the app's languages.
  it('keeps the voice when a reload added voices in the account language', async () => {
    const store = storeWith({ lang: 'en-GB' });
    await refresh(store, [british, english]);
    const voices = await loadVoices(store, [british, english, spanish]);

    await logIn(store, { language: { lang: 'es-ES' } });
    expect(appAndVoice(store)).toEqual(americanVoice);

    await refresh(store, voices);
    expect(appAndVoice(store)).toEqual(americanVoice);
  });

  it('keeps the voice when a reload lost the voices in the account language', async () => {
    const store = storeWith({ lang: 'en-US' });
    await refresh(store, [british, english]);
    await loadVoices(store, [english]);

    await logIn(store, { language: { lang: 'en-GB' } });
    expect(appAndVoice(store)).toEqual(americanVoice);

    await refresh(store, [british, english]);
    expect(appAndVoice(store)).toEqual(americanVoice);
  });
});
