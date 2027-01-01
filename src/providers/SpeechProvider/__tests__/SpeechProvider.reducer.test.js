import speechProviderReducer from '../SpeechProvider.reducer';
import {
  RECEIVE_VOICES,
  CHANGE_VOICE,
  CHANGE_PITCH,
  CHANGE_RATE,
  CHANGE_VOLUME,
  CHANGE_AZURE_STYLE,
  CHANGE_AZURE_STYLE_DEGREE,
  CHANGE_AZURE_ROLE,
  RESET_AZURE_SETTINGS,
  START_SPEECH,
  END_SPEECH
} from '../SpeechProvider.constants';

import { CHANGE_LANG } from '../../LanguageProvider/LanguageProvider.constants';
import { changeLang } from '../../LanguageProvider/LanguageProvider.actions';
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
      options: {
        lang: '',
        voiceURI: null,
        isCloud: null,
        pitch: 1.0,
        rate: 1.0,
        volume: 1,
        elevenLabsStability: 0.5,
        elevenLabsSimilarity: 0.75,
        elevenLabsStyle: 0.0,
        azureStyle: '',
        azureStyleDegree: 1,
        azureRole: ''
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
  it('stores the Azure style settings and resets them with pitch and rate', () => {
    const changed = [
      { type: CHANGE_AZURE_STYLE, style: 'cheerful' },
      { type: CHANGE_AZURE_STYLE_DEGREE, styleDegree: 1.5 },
      { type: CHANGE_AZURE_ROLE, role: 'Girl' },
      { type: CHANGE_PITCH, pitch: 1.2 },
      { type: CHANGE_RATE, rate: 1.5 }
    ].reduce(speechProviderReducer, initialState);

    expect(changed.options).toEqual({
      ...initialState.options,
      azureStyle: 'cheerful',
      azureStyleDegree: 1.5,
      azureRole: 'Girl',
      pitch: 1.2,
      rate: 1.5
    });
    expect(
      speechProviderReducer(changed, { type: RESET_AZURE_SETTINGS })
    ).toEqual(initialState);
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
    // updateLangSpeechStatus refreshes the language with changeLang(lang).
    const refreshed = speechProviderReducer(state, changeLang('en-US'));
    expect(refreshed.options.voiceURI).toBe('second-en');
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
