import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import speechReducer from '../SpeechProvider.reducer';
import languageReducer from '../../LanguageProvider/LanguageProvider.reducer';
import { getVoices, updateLangSpeechStatus } from '../SpeechProvider.actions';
import { EMPTY_VOICES } from '../SpeechProvider.constants';
import { getSelectableLangs } from '../../../i18n';
import tts from '../tts';

// tts.js and the API client load the app store on import; keep the real one out.
jest.mock('../../../store');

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

afterEach(() => jest.restoreAllMocks());

describe('getVoices', () => {
  it('gives device and cloud voices one shape', async () => {
    jest.spyOn(tts, 'getVoices').mockResolvedValue([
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
    jest
      .spyOn(tts, 'getVoices')
      .mockResolvedValue([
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

  it('keeps the app language and the saved voice when that voice is missing', async () => {
    const store = storeWith({
      lang: 'es-ES',
      voiceLang: 'es-ES',
      voiceURI: 'es-voice',
      voices: [english]
    });

    await store.dispatch(updateLangSpeechStatus([english]));

    expect(store.getState().language.lang).toBe('es-ES');
    expect(store.getState().speech.options.voiceURI).toBe('es-voice');
  });

  it('never uses a voice in another language', async () => {
    const store = storeWith({ lang: 'km-KH', voices: [english] });

    await store.dispatch(updateLangSpeechStatus([english]));

    expect(store.getState().language.lang).toBe('km-KH');
    expect(store.getState().speech.options.voiceURI).toBe(EMPTY_VOICES);
  });

  it('starts using a voice that was installed after choosing the language', async () => {
    const store = storeWith({
      lang: 'es-ES',
      voiceLang: 'es-ES',
      voiceURI: EMPTY_VOICES,
      voices: [english, spanish]
    });

    await store.dispatch(updateLangSpeechStatus([english, spanish]));

    expect(store.getState().speech.options.voiceURI).toBe('es-voice');
  });

  it('replaces a language the app does not offer', async () => {
    const store = storeWith({ lang: 'zu-ZA', voices: [english] });

    await store.dispatch(updateLangSpeechStatus([english]));

    expect(store.getState().language.lang).toBe('en-US');
  });

  it('offers every language when there are no voices', async () => {
    const store = storeWith({ voices: [] });

    await store.dispatch(updateLangSpeechStatus([]));

    const { language } = store.getState();
    expect(language.langsFetched).toBe(true);
    expect(language.langs).toEqual(getSelectableLangs().sort());
    expect(language.localLangs).toEqual([]);
    expect(language.voiceLangs).toEqual([]);
  });

  it('keeps the languages that have a voice apart', async () => {
    const store = storeWith({ voices: [english] });

    await store.dispatch(updateLangSpeechStatus([english]));

    const { language } = store.getState();
    expect(language.langs).toEqual(getSelectableLangs().sort());
    expect(language.localLangs).toEqual(['en-US']);
    expect(language.voiceLangs).toEqual(['en-US']);
  });
});
