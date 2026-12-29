import speechProviderReducer from '../SpeechProvider.reducer';
import {
  RECEIVE_VOICES,
  CHANGE_VOICE,
  CHANGE_PITCH,
  CHANGE_RATE,
  CHANGE_VOLUME,
  START_SPEECH,
  END_SPEECH
} from '../SpeechProvider.constants';

import { CHANGE_LANG } from '../../LanguageProvider/LanguageProvider.constants';
import {
  changeLang,
  changeLangKeepingVoice
} from '../../LanguageProvider/LanguageProvider.actions';
import { LOGIN_SUCCESS } from '../../../components/Account/Login/Login.constants';

let mockApSpeechProvider, initialState;

describe('reducer', () => {
  beforeEach(() => {
    initialState = {
      voices: [],
      ttsEngines: [],
      ttsDefaultEngine: {},
      ttsEngine: {},
      langs: [],
      appLang: '',
      options: {
        lang: '',
        voiceURI: null,
        isCloud: null,
        pitch: 1.0,
        rate: 1.0,
        volume: 1,
        elevenLabsStability: 0.5,
        elevenLabsSimilarity: 0.75,
        elevenLabsStyle: 0.0
      },
      isSpeaking: false,
      elevenLabsCache: {
        voices: [],
        timestamp: null,
        ttl: 24 * 60 * 60 * 1000
      },
      elevenLabsApiKey: '',
      elevenLabsVoiceSettings: {}
    };
    mockApSpeechProvider = {
      isSpeaking: true,
      langs: [
        'de-DE',
        'en-GB',
        'en-US',
        'es-ES',
        'es-US',
        'fr-FR',
        'hi-IN',
        'id-ID',
        'it-IT',
        'ja-JP',
        'ko-KR',
        'nl-NL',
        'pl-PL',
        'pt-BR',
        'ru-RU',
        'zh-CN',
        'zh-HK',
        'zh-TW'
      ],
      options: {
        lang: 'en-US',
        voiceURI: 'Microsoft David Desktop - English (United States)',
        pitch: 0.75,
        rate: 0.75,
        volume: 1
      },
      voices: [
        {
          voiceURI: 'Google UK English Female',
          lang: 'en-GB',
          name: 'Google UK English Female'
        },
        {
          voiceURI: 'Google UK English Male',
          lang: 'en-GB',
          name: 'Google UK English Male'
        },
        { voiceURI: 'Google español', lang: 'es-ES', name: 'Google español' }
      ]
    };
  });
  it('should return the initial state', () => {
    expect(speechProviderReducer(undefined, {})).toEqual(initialState);
  });
  it('restores saved pitch and rate on login', () => {
    const login = {
      type: LOGIN_SUCCESS,
      payload: { settings: { speech: { pitch: 1.5, rate: 0.5 } } }
    };
    expect(speechProviderReducer(initialState, login)).toEqual({
      ...initialState,
      options: { ...initialState.options, pitch: 1.5, rate: 0.5 }
    });
  });
  it('keeps pitch and rate on login when the account has none saved', () => {
    const state = {
      ...initialState,
      options: { ...initialState.options, pitch: 1.5, rate: 0.5 }
    };
    expect(
      speechProviderReducer(state, { type: LOGIN_SUCCESS, payload: {} })
    ).toEqual(state);
  });
  it('should handle endSpeech ', () => {
    const endSpeech = {
      type: END_SPEECH,
      isSpeaking: false
    };
    expect(
      speechProviderReducer({ ...initialState, isSpeaking: true }, endSpeech)
    ).toEqual({
      ...initialState,
      isSpeaking: false
    });
  });
  it('should handle startSpeech ', () => {
    const startSpeech = {
      type: START_SPEECH,
      isSpeaking: true
    };
    expect(speechProviderReducer(initialState, startSpeech)).toEqual({
      ...initialState,
      isSpeaking: true
    });
  });
  it('should handle changeVolume ', () => {
    const changeVolume = {
      type: CHANGE_VOLUME,
      volume: 0.5
    };
    expect(speechProviderReducer(initialState, changeVolume)).toEqual({
      ...initialState,
      options: { ...initialState.options, volume: 0.5 }
    });
  });
  it('should handle changeRate ', () => {
    const changeRate = {
      type: CHANGE_RATE,
      rate: 0.5
    };
    expect(speechProviderReducer(initialState, changeRate)).toEqual({
      ...initialState,
      options: { ...initialState.options, rate: 0.5 }
    });
  });
  it('should handle changePitch ', () => {
    const changePitch = {
      type: CHANGE_PITCH,
      pitch: 0.5
    };
    expect(speechProviderReducer(initialState, changePitch)).toEqual({
      ...initialState,
      options: { ...initialState.options, pitch: 0.5 }
    });
  });
  it('should handle changeVoice ', () => {
    const changeVoice = {
      type: CHANGE_VOICE,
      voiceURI: 'test',
      lang: 'es-ES'
    };
    expect(speechProviderReducer(initialState, changeVoice)).toEqual({
      ...initialState,
      options: {
        ...initialState.options,
        voiceURI: 'test',
        lang: 'es-ES'
      }
    });
  });
  it('should handle changeLang ', () => {
    const changeLang = {
      type: CHANGE_LANG,
      voiceURI: 'test',
      lang: 'es-ES'
    };
    expect(speechProviderReducer(mockApSpeechProvider, changeLang)).toEqual({
      ...mockApSpeechProvider,
      appLang: 'es-ES',
      options: {
        ...mockApSpeechProvider.options,
        voiceURI: 'Google español',
        lang: 'es-ES'
      }
    });
  });
  it('keeps the chosen voice when the language is refreshed', () => {
    const voices = [
      { voiceURI: 'first-en', name: 'First', lang: 'en-US' },
      { voiceURI: 'second-en', name: 'Second', lang: 'en-US' }
    ];
    const state = {
      ...initialState,
      voices,
      options: { ...initialState.options, lang: 'en-US', voiceURI: 'second-en' }
    };
    // What updateLangSpeechStatus dispatches to refresh the language.
    const refreshed = speechProviderReducer(
      state,
      changeLangKeepingVoice('en-US')
    );
    expect(refreshed.options.voiceURI).toBe('second-en');
  });
  describe('voice region on a language change', () => {
    const voice = (voiceURI, lang, voiceSource = 'local') => ({
      voiceURI,
      name: voiceURI,
      lang,
      voiceSource
    });
    const voices = [
      voice('de', 'de-DE'),
      voice('us', 'en-US'),
      voice('us-2', 'en-US'),
      voice('gb', 'en-GB'),
      voice('gb-2', 'en-GB'),
      voice('br', 'pt-BR'),
      voice('pt', 'pt-PT'),
      voice('us-cloud', 'en-US', 'cloud'),
      voice('gb-cloud', 'en-GB', 'cloud')
    ];
    const stateWith = (voiceURI, lang, appLang, available = voices) => ({
      ...initialState,
      appLang,
      voices: available,
      options: { ...initialState.options, voiceURI, lang }
    });
    const change = (state, ...args) =>
      speechProviderReducer(state, changeLang(...args));

    it.each([
      ['en-GB', 'gb'],
      ['pt-PT', 'pt']
    ])('picks the %s voice coming from another language', (lang, voiceURI) => {
      const { options } = change(stateWith('de', 'de-DE', 'de-DE'), lang);
      expect(options).toMatchObject({ voiceURI, lang });
    });

    it('follows a switch between variants in both directions', () => {
      const british = change(stateWith('us', 'en-US', 'en-US'), 'en-GB');
      expect(british.options).toMatchObject({ voiceURI: 'gb', lang: 'en-GB' });

      const american = change(british, 'en-US');
      expect(american.options).toMatchObject({ voiceURI: 'us', lang: 'en-US' });
    });

    it('keeps a voice of another region when the language is refreshed', () => {
      const state = stateWith('us-2', 'en-US', 'en-GB');
      expect(change(state, 'en-GB').options).toEqual(state.options);
    });

    it('keeps the voice of a state saved without an app language', () => {
      const saved = stateWith('us-2', 'en-US', undefined);
      const refreshed = change(saved, 'en-GB');
      expect(refreshed.options).toEqual(saved.options);

      // The refresh records the language, so later switches are noticed.
      const american = change(refreshed, 'en-US');
      expect(american.options.voiceURI).toBe('us-2');
      expect(change(american, 'en-GB').options.voiceURI).toBe('gb');
    });

    it('keeps a chosen voice that already has the new region', () => {
      const state = stateWith('gb-2', 'en-GB', 'en-US');
      expect(change(state, 'en-GB').options).toEqual(state.options);
    });

    it('keeps the chosen voice when the new variant has none', () => {
      const available = [voice('us', 'en-US'), voice('us-2', 'en-US')];
      const state = stateWith('us-2', 'en-US', 'en-US', available);
      expect(change(state, 'en-GB').options).toEqual(state.options);
    });

    it('keeps the voice source when switching variants', () => {
      const cloud = stateWith('us-cloud', 'en-US', 'en-US');
      expect(change(cloud, 'en-GB').options.voiceURI).toBe('gb-cloud');

      const local = stateWith('us', 'en-US', 'en-US', [
        voice('us', 'en-US'),
        voice('gb-cloud', 'en-GB', 'cloud')
      ]);
      expect(change(local, 'en-GB').options).toEqual(local.options);
    });

    it('keeps a voice that is missing from the list on a variant switch', () => {
      const state = stateWith('not-loaded', 'en-US', 'en-US');
      expect(change(state, 'en-GB').options).toEqual(state.options);
    });

    it('uses a newly installed voice of the selected region', () => {
      const state = stateWith('us', 'en-US', 'en-GB');
      expect(change(state, 'en-GB', true).options).toMatchObject({
        voiceURI: 'gb',
        lang: 'en-GB'
      });
    });

    it('keeps the voice on the refresh after a login changed the variant', () => {
      const login = {
        type: LOGIN_SUCCESS,
        payload: { settings: { language: { lang: 'en-GB' } } },
        appLangs: ['en-GB', 'en-US']
      };
      const state = stateWith('us-2', 'en-US', 'en-US');
      const loggedIn = speechProviderReducer(state, login);
      expect(change(loggedIn, 'en-GB').options.voiceURI).toBe('us-2');

      // Login does not apply a language the app does not offer.
      const unsupported = { ...login, appLangs: ['en-US'] };
      expect(speechProviderReducer(state, unsupported).appLang).toBe('en-US');

      // Nor one it cannot check, when the action has no appLangs.
      const unknown = { type: login.type, payload: login.payload };
      expect(speechProviderReducer(state, unknown).appLang).toBe('en-US');
    });

    it('switches between Serbian variants', () => {
      const available = [voice('me', 'sr-ME'), voice('rs', 'sr-RS')];
      const state = stateWith('me', 'sr-ME', 'sr-ME', available);
      const serbian = change(state, 'sr-SP');
      expect(serbian.options).toMatchObject({ voiceURI: 'rs', lang: 'sr-RS' });
      expect(change(serbian, 'sr-ME').options).toMatchObject({
        voiceURI: 'me',
        lang: 'sr-ME'
      });
    });
  });
  it('should handle receiveVoices ', () => {
    const receiveVoices = {
      type: RECEIVE_VOICES,
      voices: mockApSpeechProvider.voices
    };
    expect(speechProviderReducer(initialState, receiveVoices)).toEqual({
      ...initialState,
      voices: mockApSpeechProvider.voices,
      langs: ['en-GB', 'es-ES']
    });
  });
});
