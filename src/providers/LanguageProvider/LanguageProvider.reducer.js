import {
  CHANGE_LANG,
  SET_LANGS,
  SET_DOWNLOADING_LANG
} from './LanguageProvider.constants';
import {
  LOGIN_SUCCESS,
  LOGOUT
} from '../../components/Account/Login/Login.constants';
import { APP_LANGS } from '../../components/App/App.constants';
import { getDefaultLang, stripRegionCode } from '../../i18n';

export function getDir(lang) {
  const locale = stripRegionCode(lang);
  return locale === 'ar' || locale === 'he' ? 'rtl' : 'ltr';
}

const initialState = {
  lang: getDefaultLang(APP_LANGS),
  dir: 'ltr',
  langs: [],
  localLangs: [],
  langsFetched: false,
  downloadingLang: { isdownloading: false }
};

function languageProviderReducer(state = initialState, action) {
  switch (action.type) {
    case LOGIN_SUCCESS:
      const settings = action.payload.settings || {};
      const { language } = settings;

      const lang =
        language && language.lang && state.langs.indexOf(language.lang) >= 0
          ? language.lang
          : state.lang;
      return {
        ...state,
        lang,
        dir: getDir(lang)
      };
    case CHANGE_LANG:
      return {
        ...state,
        lang: action.lang ? action.lang : state.lang,
        dir: action.lang ? getDir(action.lang) : state.dir,
        chosenLang: action.isChosen ? action.lang : state.chosenLang
      };
    case LOGOUT:
      // The next person to log in on this device did not make this choice.
      return { ...state, chosenLang: undefined };
    case SET_LANGS:
      return {
        ...state,
        langs: action.langs.sort(),
        localLangs: action.localLangs || [],
        langsFetched: true
      };
    case SET_DOWNLOADING_LANG:
      return { ...state, downloadingLang: action.downloadingLangData };

    default:
      return state;
  }
}

export default languageProviderReducer;
