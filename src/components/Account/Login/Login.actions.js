import API from '../../../api';
import { LOGIN_SUCCESS, LOGOUT } from './Login.constants';
import { clearCachedMedia } from '../../../idb/media/imageCache';
import {
  changeVoice,
  changePitch,
  changeRate,
  changeElevenLabsApiKey,
  getVoices
} from '../../../providers/SpeechProvider/SpeechProvider.actions';
import {
  disableTour,
  setUnloggedUserLocation,
  updateUnloggedUserLocation,
  enableAllTours,
  updateNavigationSettings
} from '../../App/App.actions';
import { getVoiceURI, isVoiceInLang, stripRegionCode } from '../../../i18n';
import { isCordova, isElectron } from '../../../cordova-util';
import tts from '../../../providers/SpeechProvider/tts';
import { appInsights } from '../../../appInsights';

export function loginSuccess(payload) {
  return (dispatch, getState) => {
    dispatch({
      type: LOGIN_SUCCESS,
      payload
    });
    if (payload.isFirstLogin) {
      firstLoginActions(dispatch, payload);
      saveLanguage(payload, getState().language?.chosenLang);
    }

    if (isCordova() && !isElectron()) {
      try {
        window.FirebasePlugin.setUserId(payload.id);
      } catch (err) {
        console.error(err);
      }
    }
    if (!isCordova() && typeof window?.gtag === 'function')
      window.gtag('set', { user_id: payload.id });

    try {
      appInsights.setAuthenticatedUserContext(payload.id);
    } catch (err) {
      console.error(err);
    }
  };
}

async function firstLoginActions(dispatch, payload) {
  try {
    await API.updateUser({ ...payload, isFirstLogin: false });
  } catch (err) {
    console.error(err);
  }
  dispatch(enableAllTours());
}

// A language picked before the first login is not in the account yet. The device
// default is not saved, because it would replace the language of other devices.
async function saveLanguage({ settings }, lang) {
  if (!lang || settings?.language?.lang) return;
  try {
    await API.updateSettings({ language: { lang } });
  } catch (err) {
    console.error(err);
  }
}

export function logout() {
  if (isCordova() && !isElectron())
    try {
      window.FirebasePlugin.setUserId(undefined);
    } catch (err) {
      console.error(err);
    }

  if (!isCordova() && typeof window?.gtag === 'function') {
    window.gtag('set', { user_id: null });
  }

  try {
    appInsights.clearAuthenticatedUserContext();
  } catch (err) {
    console.error(err);
  }

  return async (dispatch) => {
    dispatch(updateNavigationSettings({ improvePhraseActive: false }));
    dispatch(setUnloggedUserLocation(null));
    dispatch(updateUnloggedUserLocation());
    dispatch(logoutSuccess());
    clearCachedMedia();
  };
}

function logoutSuccess() {
  return {
    type: LOGOUT
  };
}

export function login({ email, password, activatedData }, type = 'local') {
  const setAVoice = async ({ loginData, dispatch, getState }) => {
    const elevenLabsApiKey = loginData?.settings?.speech?.elevenLabsApiKey;

    if (elevenLabsApiKey) {
      dispatch(changeElevenLabsApiKey(elevenLabsApiKey));
      tts.initElevenLabsInstance(elevenLabsApiKey);
      await dispatch(getVoices());
    }

    const {
      language: { lang: appLang },
      speech: {
        voices,
        options: { lang: deviceVoiceLang, voiceURI: deviceVoiceUri }
      }
    } = getState(); //ATENTION speech options on DB is under Speech directly. on state is under options
    const emptyVoiceString = 'empty voices';
    const appLanguageCode = appLang && stripRegionCode(appLang);
    const deviceVoiceLanguageCode =
      deviceVoiceLang && stripRegionCode(deviceVoiceLang);

    if (voices.length) {
      const uris = voices.map((v) => {
        return v.voiceURI;
      });

      if (loginData.settings?.speech) {
        const userVoiceUri = loginData.settings.speech.voiceURI; //ATENTION speech options on DB is under Speech directly. on state is under options

        const userVoiceLanguage = voices.filter(
          (voice) => voice.voiceURI === userVoiceUri
        )[0]?.lang;

        if (
          appLang &&
          userVoiceLanguage &&
          isVoiceInLang(userVoiceLanguage, appLang)
        ) {
          // A zh-HK voice can be saved on the device for Chinese and in the
          // account for Cantonese, or the other way around.
          if (
            userVoiceUri !== deviceVoiceUri ||
            deviceVoiceLanguageCode !== appLanguageCode
          ) {
            dispatch(changeVoice(userVoiceUri, userVoiceLanguage));
          }
          if (loginData.settings.speech.pitch) {
            dispatch(changePitch(loginData.settings.speech.pitch));
          }
          if (loginData.settings.speech.rate) {
            dispatch(changeRate(loginData.settings.speech.rate));
          }
          return;
        }
      }

      if (
        deviceVoiceUri &&
        deviceVoiceLanguageCode === appLanguageCode &&
        uris.includes(deviceVoiceUri)
      ) {
        return;
      }

      const defaultVoiceUri = getVoiceURI(appLang, voices);

      if (defaultVoiceUri === emptyVoiceString) {
        dispatch(changeVoice(emptyVoiceString, ''));
        return;
      }
      //if the api stored voice is unavailable. Set default voice
      const defaultVoiceLanguage = voices.filter(
        (voice) => voice.voiceURI === defaultVoiceUri
      )[0]?.lang;
      dispatch(changeVoice(defaultVoiceUri, defaultVoiceLanguage));
      return;
    }
    if (deviceVoiceLang === null) {
      dispatch(changeVoice(emptyVoiceString, ''));
      return;
    }
  };

  return async (dispatch, getState) => {
    try {
      const apiMethod = type === 'local' ? 'login' : 'oAuthLogin';
      const loginData = activatedData
        ? activatedData
        : await API[apiMethod](email, password);

      const hasRemoteCommunicators =
        loginData.communicators && loginData.communicators.length > 0;
      const discardLocalChanges = hasRemoteCommunicators;

      // loginSuccess turns the tours back on if this is the user's first login.
      dispatch(
        disableTour({
          isRootBoardTourEnabled: false,
          isUnlockedTourEnabled: false,
          isSettingsTourEnabled: false,
          isAnalyticsTourEnabled: false,
          isSymbolSearchTourEnabled: false
        })
      );
      dispatch(loginSuccess({ ...loginData, discardLocalChanges }));
      await setAVoice({ loginData, dispatch, getState });
    } catch (e) {
      console.error(e);
      if (e.response != null) {
        return Promise.reject(e.response.data);
      }
      var disonnected = {
        message: 'Unable to contact server. Try in a moment'
      };
      return Promise.reject(disonnected);
    }
  };
}
