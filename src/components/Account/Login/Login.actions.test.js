import * as actions from './Login.actions';
import { LOGIN_SUCCESS, LOGOUT } from './Login.constants';
import { CHANGE_VOICE } from './../../../providers/SpeechProvider/SpeechProvider.constants';
import {
  CHANGE_PITCH,
  CHANGE_RATE
} from '../../../providers/SpeechProvider/SpeechProvider.constants';
import API from '../../../api';
import { clearCachedMedia } from '../../../idb/media/imageCache';
import appReducer from '../../App/App.reducer';
import configureMockStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import { waitFor } from '@testing-library/react';
const middlewares = [thunk];
const mockStore = configureMockStore(middlewares);

rs.mock('../../../api/api');
rs.mock('../../../idb/media/imageCache');

rs.mock('../../../appInsights', () => ({
  appInsights: {
    setAuthenticatedUserContext: rs.fn(),
    clearAuthenticatedUserContext: rs.fn()
  }
}));

// isCordova is now derived from the URL protocol at module load, so window.cordova
// no longer toggles it. Mock the util to drive the packaged-app branches in tests.
rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  isCordova: rs.fn(() => false),
  isElectron: rs.fn(() => false)
}));

const { appInsights } = require('../../../appInsights');
const cordovaUtil = require('../../../cordova-util');

const mockBoard = {
  name: 'tewt',
  id: '12345678901234567',
  tiles: [{ id: '1234', loadBoard: '456456456456456456456' }],
  isPublic: false,
  email: 'asd@qwe.com',
  markToUpdate: true
};

const createInitialState = () => ({
  app: {
    userData: {
      authToken: 'eyJlbWFybCI6ImFueXRo',
      email: 'anything@cboard.io',
      id: '5bcfa4ed494b20000f8ab98b',
      lastlogin: '2018-10-23T22:47:09.367Z',
      locale: 'en-US',
      name: 'martin bedouret',
      provider: '',
      role: 'user'
    }
  },
  language: { lang: 'en-US' },
  communicator: {
    activeCommunicatorId: 'cboard_default',
    communicators: [
      {
        author: 'Cboard Team',
        boards: ['root'],
        description: "Cboard's default communicator",
        email: 'support@cboard.io',
        id: 'cboard_default',
        name: "Cboard's Communicator",
        rootBoard: 'root'
      }
    ]
  },
  speech: {
    voices: [],
    ttsEngines: [],
    ttsDefaultEngine: {},
    ttsEngine: {},
    langs: [],
    options: {
      lang: '',
      voiceURI: null,
      pitch: 1.0,
      rate: 1.0,
      volume: 1
    },
    isSpeaking: false
  },
  board: {
    boards: [mockBoard]
  }
});

const voicesMock = [
  {
    lang: 'es-ES',
    voiceURI: 'Español-español-mock',
    voiceSource: 'local',
    name: 'ESPAÑOL ES'
  },
  {
    lang: 'en-GB',
    voiceURI:
      'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB',
    voiceSource: 'local',
    name: 'Microsoft Hazel Desktop - English (Great Britain)'
  }
];

const userData = {
  authToken: 'eyJhbGciOiJIUzcCI6IkpXVCJ9-Pifi0ZUKqyGcjTSLDV0UoPKUY99bo',
  birthdate: '2018-10-23T22:47:09.367Z',
  boards: [{}],
  communicators: [{}],
  email: 'anything@cboaryd.io',
  id: '5bcfa4ed494b20000f8ab98b',
  lastlogin: '2018-10-23T22:47:09.367Z',
  locale: 'en-US',
  name: 'martin bedouret'
};
describe('actions', () => {
  it('should create an action to loginSuccess', () => {
    const store = mockStore(createInitialState());
    const expectedAction = {
      type: LOGIN_SUCCESS,
      payload: userData
    };
    store.dispatch(actions.loginSuccess(userData));
    const loginActions = store.getActions();
    expect(loginActions).toContainEqual(expectedAction);
  });
  it('should create an action to logout', async () => {
    const store = mockStore(createInitialState());
    const expectedAction = {
      type: LOGOUT
    };
    await store.dispatch(actions.logout());
    const logoutActions = store.getActions();
    expect(logoutActions).toContainEqual(expectedAction);
  });
  it('should log in and don t change voice', async () => {
    const initialSpeech = {
      voices: [
        {
          lang: 'en-GB',
          voiceURI:
            'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB',
          voiceSource: 'local',
          name: 'Microsoft Hazel Desktop - English (Great Britain)'
        }
      ],
      options: {
        voiceURI:
          'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB',
        lang: 'en-GB'
      }
    };
    const state = { ...createInitialState(), speech: initialSpeech };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };

    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();

    expect(dispatchedActions[dispatchedActions.length - 1].type).not.toBe(
      CHANGE_VOICE
    );
  });
  it('should log in and change voice corresponding to the app language', async () => {
    const initialSpeech = {
      voices: voicesMock,
      options: {
        voiceURI:
          'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB',
        lang: 'en-GB'
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: 'es-ES' }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).toBe(CHANGE_VOICE);
    expect(changeVoiceAction.lang.substring(0, 2)).toBe(
      state.language.lang.substring(0, 2)
    );
    expect(changeVoiceAction.voiceURI).toBe('Español-español-mock');
  });
  it('should log in and change voice corresponding to the app language even if the voice dialect is not equal to the app dialect', async () => {
    const initialSpeech = {
      voices: [
        {
          lang: 'es-CO',
          voiceURI: 'Español-Colombian-mock',
          voiceSource: 'local',
          name: 'ESPAÑOL Colombian'
        },
        {
          lang: 'en-GB',
          voiceURI:
            'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB',
          voiceSource: 'local',
          name: 'Microsoft Hazel Desktop - English (Great Britain)'
        }
      ],
      options: {
        voiceURI:
          'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB',
        lang: 'en-GB'
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: 'es-ES' }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).toBe(CHANGE_VOICE);
    expect(changeVoiceAction.lang.substring(0, 2)).toBe(
      state.language.lang.substring(0, 2)
    );
    expect(changeVoiceAction.voiceURI).toBe('Español-Colombian-mock');
    expect(changeVoiceAction.lang).not.toBe(state.language.lang);
  });
  it('should log in and change voice to voice stored on DB', async () => {
    const initialSpeech = {
      voices: voicesMock,
      options: {
        voiceURI: 'Español-Colombiano-mock',
        lang: 'es-ES'
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: 'en-GB' }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).toBe(CHANGE_VOICE);
    expect(changeVoiceAction.lang.substring(0, 2)).toBe(
      state.language.lang.substring(0, 2)
    );
  });
  it('should log in and change voice to voice stored on DB even if the voice dialect is not equal to the app dialect', async () => {
    const initialSpeech = {
      voices: voicesMock,
      options: {
        voiceURI: 'Español-Colombiano-mock',
        lang: 'es-ES'
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: 'en-US' }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).toBe(CHANGE_VOICE);
    expect(changeVoiceAction.lang.substring(0, 2)).toBe(
      state.language.lang.substring(0, 2)
    );
    expect(changeVoiceAction.voiceURI).toBe(
      'urn:moz-tts:sapi:Microsoft Hazel Desktop - English (Great Britain)?en-GB'
    );
    expect(changeVoiceAction.lang).not.toBe(state.language.lang);
  });
  it('should set empty voice if voices are unavailable for the app language', async () => {
    const initialSpeech = {
      voices: [
        {
          lang: 'es-ES',
          voiceURI: 'Español-Colombiano-mock',
          voiceSource: 'local',
          name: 'Español-Colombiano-mock'
        }
      ],
      options: {
        voiceURI: 'Español-Colombiano-mock',
        lang: 'es-ES'
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: 'en-GB' }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).toBe(CHANGE_VOICE);
    expect(changeVoiceAction.lang.substring(0, 2)).not.toBe(
      state.language.lang.substring(0, 2)
    );
    expect(changeVoiceAction.voiceURI).toBe('empty voices');
  });
  it('if speech options lang is null set the initial state', async () => {
    const initialSpeech = {
      voices: [],
      options: {
        voiceURI: 'empty voices',
        lang: null
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: null }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).toBe(CHANGE_VOICE);
    expect(changeVoiceAction.lang).toBe('');
    expect(changeVoiceAction.voiceURI).toBe('empty voices');
  });
  it('if any voice is available and speech options lang is the initial state should not dispatch change voice', async () => {
    const initialSpeech = {
      voices: [],
      options: {
        voiceURI: 'empty voices',
        lang: ''
      }
    };
    const state = {
      ...createInitialState(),
      speech: initialSpeech,
      language: { lang: 'en-US' }
    };
    const storeWithSpeech = mockStore(state);
    const user = { email: 'test', password: '1122' };
    await storeWithSpeech.dispatch(actions.login(user, 'local'));

    const dispatchedActions = storeWithSpeech.getActions();
    const changeVoiceAction = dispatchedActions[dispatchedActions.length - 1];
    expect(changeVoiceAction.type).not.toBe(CHANGE_VOICE);
  });
});
it('should set google analytics user id after login - WEB', async () => {
  window.gtag = rs.fn();
  const store = mockStore(createInitialState());
  const user = { email: 'test', password: '1122' };

  await store.dispatch(actions.login(user, 'local'));
  expect(window.gtag).toHaveBeenCalledWith('set', { user_id: userData.id });
});

it('should set google analytics user id after login - ANDROID IOS', async () => {
  cordovaUtil.isCordova.mockReturnValue(true);
  cordovaUtil.isElectron.mockReturnValue(false);
  window.FirebasePlugin = {
    setUserId: rs.fn(),
    logEvent: rs.fn()
  };

  const store = mockStore(createInitialState());
  const user = { email: 'test', password: '1122' };

  await store.dispatch(actions.login(user, 'local'));
  expect(window.FirebasePlugin.setUserId).toHaveBeenCalledWith(userData.id);

  cordovaUtil.isCordova.mockReturnValue(false);
});

it('should set App Insights authenticated user context with the user id on login', async () => {
  appInsights.setAuthenticatedUserContext.mockClear();
  const store = mockStore(createInitialState());

  store.dispatch(actions.loginSuccess(userData));

  expect(appInsights.setAuthenticatedUserContext).toHaveBeenCalledWith(
    userData.id
  );
});

it('should clear App Insights authenticated user context on logout', async () => {
  appInsights.clearAuthenticatedUserContext.mockClear();
  const store = mockStore(createInitialState());

  await store.dispatch(actions.logout());

  expect(appInsights.clearAuthenticatedUserContext).toHaveBeenCalled();
});

describe('what login and logout decide', () => {
  const voice = { voiceURI: 'en-voice', lang: 'en-US', voiceSource: 'local' };
  const state = {
    app: { userData: {}, unloggedUserLocation: null },
    language: { lang: 'en-US' },
    speech: {
      voices: [voice, { voiceURI: 'other', lang: 'en-GB' }],
      options: { lang: 'en-GB', voiceURI: 'other' }
    }
  };

  async function loginWith(account, type) {
    const store = mockStore(state);
    await store.dispatch(
      actions.login({ activatedData: { id: 'u1', ...account } }, type)
    );
    return store.getActions();
  }

  const loginPayload = (dispatched) =>
    dispatched.find((action) => action.type === LOGIN_SUCCESS).payload;

  it('discards local changes when the account has communicators', async () => {
    const dispatched = await loginWith({ communicators: [{ id: 'c1' }] });

    expect(loginPayload(dispatched).discardLocalChanges).toBe(true);
  });

  it('keeps local changes when the account has no communicators', async () => {
    const dispatched = await loginWith({ communicators: [] });

    expect(loginPayload(dispatched).discardLocalChanges).toBe(false);
  });

  // Azure lists Cantonese voices as zh-HK.
  it.each([
    ['yue-HK', 'yue-HK'],
    ['zh-CN', 'zh-HK']
  ])(
    "restores the account's Hong Kong voice for %s",
    async (lang, savedVoiceLang) => {
      const store = mockStore({
        ...state,
        language: { lang },
        speech: {
          voices: [
            { voiceURI: 'mandarin', lang: 'zh-CN', voiceSource: 'local' },
            { voiceURI: 'default', lang: 'zh-HK', voiceSource: 'cloud' },
            { voiceURI: 'hong-kong', lang: 'zh-HK', voiceSource: 'cloud' }
          ],
          options: { lang: 'zh-CN', voiceURI: 'mandarin' }
        }
      });

      await store.dispatch(
        actions.login({
          activatedData: {
            id: 'u1',
            settings: { speech: { voiceURI: 'hong-kong' } }
          }
        })
      );

      expect(store.getActions()).toContainEqual(
        expect.objectContaining({
          type: CHANGE_VOICE,
          voiceURI: 'hong-kong',
          lang: savedVoiceLang
        })
      );
    }
  );

  it.each([
    ['yue-HK', 'zh-HK', 'yue-HK'],
    ['zh-CN', 'yue-HK', 'zh-HK']
  ])(
    'saves a shared Hong Kong voice for the account language, %s',
    async (lang, deviceVoiceLang, savedVoiceLang) => {
      const store = mockStore({
        ...state,
        language: { lang },
        speech: {
          voices: [
            { voiceURI: 'hong-kong', lang: 'zh-HK', voiceSource: 'cloud' }
          ],
          options: { lang: deviceVoiceLang, voiceURI: 'hong-kong' }
        }
      });

      await store.dispatch(
        actions.login({
          activatedData: {
            id: 'u1',
            settings: { speech: { voiceURI: 'hong-kong' } }
          }
        })
      );

      expect(store.getActions()).toContainEqual(
        expect.objectContaining({
          type: CHANGE_VOICE,
          voiceURI: 'hong-kong',
          lang: savedVoiceLang
        })
      );
    }
  );

  it("restores the account's voice, pitch and rate", async () => {
    const dispatched = await loginWith({
      settings: { speech: { voiceURI: 'en-voice', pitch: 1.5, rate: 0.75 } }
    });

    expect(dispatched).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: CHANGE_VOICE, voiceURI: 'en-voice' }),
        expect.objectContaining({ type: CHANGE_PITCH, pitch: 1.5 }),
        expect.objectContaining({ type: CHANGE_RATE, rate: 0.75 })
      ])
    );
  });

  describe.each(['local', 'google', 'facebook', 'apple'])(
    'guided tours after login with %s',
    (type) => {
      const boardTourEnabled = (dispatched) =>
        dispatched.reduce(appReducer, undefined).liveHelp
          .isRootBoardTourEnabled;

      it('are off for a returning user', async () => {
        const dispatched = await loginWith({ isFirstLogin: false }, type);

        expect(boardTourEnabled(dispatched)).toBe(false);
      });

      it('are on for a new user', async () => {
        const dispatched = await loginWith({ isFirstLogin: true }, type);

        await waitFor(() => expect(boardTourEnabled(dispatched)).toBe(true));
      });
    }
  );

  it('clears cached media on logout', async () => {
    const store = mockStore(state);

    await store.dispatch(actions.logout());

    expect(clearCachedMedia).toHaveBeenCalledTimes(1);
  });
});

describe('saving the chosen language in the account', () => {
  const login = async (account, chosenLang = 'es-ES') => {
    const updateSettings = rs.spyOn(API, 'updateSettings');
    const store = mockStore({
      ...createInitialState(),
      language: { lang: 'es-ES', chosenLang }
    });
    await store.dispatch(
      actions.login({ activatedData: { ...userData, ...account } })
    );
    return updateSettings;
  };

  it('saves it on the first login', async () => {
    const updateSettings = await login({ isFirstLogin: true, settings: {} });

    expect(updateSettings).toHaveBeenCalledExactlyOnceWith({
      language: { lang: 'es-ES' }
    });
  });

  it('does not save a language that the person did not choose', async () => {
    const updateSettings = await login(
      { isFirstLogin: true, settings: {} },
      null
    );

    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('keeps a language that the account already has', async () => {
    const updateSettings = await login({
      isFirstLogin: true,
      settings: { language: { lang: 'fr-FR' } }
    });

    expect(updateSettings).not.toHaveBeenCalled();
  });

  it('does not save it on later logins', async () => {
    const updateSettings = await login({ isFirstLogin: false, settings: {} });

    expect(updateSettings).not.toHaveBeenCalled();
  });
});
