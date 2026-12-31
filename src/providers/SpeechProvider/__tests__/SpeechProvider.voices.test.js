import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import speechReducer from '../SpeechProvider.reducer';
import languageReducer from '../../LanguageProvider/LanguageProvider.reducer';
import { getVoices, updateLangSpeechStatus } from '../SpeechProvider.actions';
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
