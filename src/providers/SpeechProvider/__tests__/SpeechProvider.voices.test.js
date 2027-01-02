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

  it('switches away from a Finnish voice when Filipino is selected', async () => {
    const voices = [
      { voiceURI: 'fi-voice', lang: 'fi-FI', voiceSource: 'local' },
      { voiceURI: 'fil-voice', lang: 'fil_PHL', voiceSource: 'local' }
    ];
    const store = storeWith({
      lang: 'fil-PH',
      voiceLang: 'fi-FI',
      voiceURI: 'fi-voice',
      voices
    });

    await store.dispatch(updateLangSpeechStatus(voices));

    expect(store.getState().language.localLangs).toEqual(['fi-FI', 'fil-PH']);
    expect(store.getState().speech.options).toMatchObject({
      lang: 'fil-PH',
      voiceURI: 'fil-voice'
    });
  });

  it('falls back to English when a saved Filipino voice is unavailable on an English device', async () => {
    const voices = [
      { voiceURI: 'fi-voice', lang: 'fi-FI', voiceSource: 'local' },
      english
    ];
    const store = storeWith({
      lang: 'fil-PH',
      voiceLang: 'fil-PH',
      voiceURI: 'fil-voice',
      voices
    });

    await store.dispatch(updateLangSpeechStatus(voices));

    expect(store.getState().language.langs).not.toContain('fil-PH');
    expect(store.getState().language.lang).toBe('en-US');
    expect(store.getState().speech.options.voiceURI).toBe('en-voice');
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

describe('Cantonese voices', () => {
  const mandarin = { voiceURI: 'cmn', lang: 'zh-CN', voiceSource: 'local' };
  const mainland = { voiceURI: 'yue-cn', lang: 'yue-CN', voiceSource: 'cloud' };
  const hongKong = { voiceURI: 'zh-hk', lang: 'zh-HK', voiceSource: 'cloud' };
  const hongKong2 = {
    voiceURI: 'zh-hk-2',
    lang: 'zh-HK',
    voiceSource: 'cloud'
  };
  const azure = [mainland, hongKong, hongKong2];
  const inCantonese = (voices) =>
    storeWith({
      lang: 'yue-HK',
      voiceLang: 'yue-HK',
      voiceURI: voices[0].voiceURI,
      voices
    });
  const speechOptions = (store) => store.getState().speech.options;

  it.each(['yue-HK', 'zh-HK', 'zho_HKG'])(
    'lists Cantonese as a device language for a %s voice',
    async (lang) => {
      const voices = [mandarin, { ...hongKong, lang, voiceSource: 'local' }];
      const store = storeWith({ lang: 'zh-CN', voiceLang: 'zh-CN', voices });

      await store.dispatch(updateLangSpeechStatus(voices));

      const { langs, localLangs } = store.getState().language;
      expect(langs).toEqual(['yue-HK', 'zh-CN']);
      expect([...localLangs].sort()).toEqual(['yue-HK', 'zh-CN']);
    }
  );

  it('lists Cantonese as online when only Azure has a voice', async () => {
    const voices = [mandarin, ...azure];
    const store = storeWith({ lang: 'zh-CN', voiceLang: 'zh-CN', voices });

    await store.dispatch(updateLangSpeechStatus(voices));

    expect(store.getState().language.langs).toContain('yue-HK');
    expect(store.getState().language.localLangs).toEqual(['zh-CN']);
  });

  it('does not list Cantonese for other Chinese voices', async () => {
    const voices = [mandarin, { ...mandarin, voiceURI: 'tw', lang: 'zh-TW' }];
    const store = storeWith({ lang: 'zh-CN', voiceLang: 'zh-CN', voices });

    await store.dispatch(updateLangSpeechStatus(voices));

    expect(store.getState().language.langs).toEqual(['zh-CN']);
  });

  it('starts with a Hong Kong voice, not a mainland or Mandarin one', () => {
    const store = storeWith({ voices: [english, mandarin, ...azure] });

    store.dispatch(changeLang('yue-HK'));

    expect(speechOptions(store)).toMatchObject({
      lang: 'yue-HK',
      voiceURI: 'zh-hk'
    });
  });

  it('keeps the chosen voice at the next start', async () => {
    const voices = [mandarin, ...azure];
    const store = inCantonese(azure);

    store.dispatch(changeVoice('zh-hk-2', 'zh-HK'));
    await store.dispatch(updateLangSpeechStatus(voices));

    expect(store.getState().language.lang).toBe('yue-HK');
    expect(speechOptions(store).voiceURI).toBe('zh-hk-2');
  });

  it('stops using the chosen voice after switching to Chinese', () => {
    const store = inCantonese([mandarin, ...azure]);

    store.dispatch(changeVoice('zh-hk-2', 'zh-HK'));
    store.dispatch(changeLang('zh-CN'));

    expect(speechOptions(store)).toMatchObject({
      lang: 'zh-CN',
      voiceURI: 'cmn'
    });
  });

  it.each(['zh-CN', 'en-US'])(
    'does not switch from %s to Cantonese when only Hong Kong voices load',
    async (lang) => {
      const voices = [{ ...hongKong, voiceSource: 'local' }];
      const saved = { lang, voiceURI: 'cloud-voice' };
      const store = storeWith({
        lang,
        voiceLang: saved.lang,
        voiceURI: saved.voiceURI,
        voices
      });

      await store.dispatch(updateLangSpeechStatus(voices));

      expect(store.getState().language.lang).toBe(lang);
      expect(store.getState().language.langs).toEqual(['yue-HK']);
      expect(speechOptions(store)).toMatchObject(saved);
    }
  );

  it('keeps a Hong Kong voice chosen by someone who uses the app in Chinese', async () => {
    const voices = [mandarin, ...azure];
    const store = storeWith({ lang: 'zh-CN', voiceLang: 'zh-CN', voices });

    store.dispatch(changeVoice('zh-hk', 'zh-HK'));
    await store.dispatch(updateLangSpeechStatus(voices));

    expect(store.getState().language.lang).toBe('zh-CN');
    expect(speechOptions(store)).toMatchObject({
      lang: 'zh-HK',
      voiceURI: 'zh-hk'
    });
  });
});
