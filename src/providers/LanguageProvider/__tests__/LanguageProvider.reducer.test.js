import languageProviderReducer from '../LanguageProvider.reducer';
import { CHANGE_LANG, SET_LANGS } from '../LanguageProvider.constants';
import { LOGIN_SUCCESS } from '../../../components/Account/Login/Login.constants';
import { DEFAULT_LANG } from '../../../components/App/App.constants';
let initialState;

describe('reducer', () => {
  beforeEach(() => {
    initialState = {
      lang: DEFAULT_LANG,
      dir: 'ltr',
      langs: [],
      localLangs: [],
      langsFetched: false,
      downloadingLang: {
        isdownloading: false
      }
    };
  });
  it('should return the initial state', () => {
    expect(languageProviderReducer(undefined, {})).toEqual(initialState);
  });
  it('adopts the account language on login', () => {
    const state = { ...initialState, langs: ['en-US', 'he-IL'] };
    const login = {
      type: LOGIN_SUCCESS,
      payload: { settings: { language: { lang: 'he-IL' } } }
    };
    expect(languageProviderReducer(state, login)).toEqual({
      ...state,
      lang: 'he-IL',
      dir: 'rtl'
    });
  });
  it('keeps the language when the account language is not available', () => {
    const state = {
      ...initialState,
      lang: 'he-IL',
      dir: 'rtl',
      langs: ['en-US', 'he-IL']
    };
    const login = {
      type: LOGIN_SUCCESS,
      payload: { settings: { language: { lang: 'xx-XX' } } }
    };
    expect(languageProviderReducer(state, login)).toEqual(state);
  });
  it('keeps the language on login when the account has no settings', () => {
    const state = {
      ...initialState,
      lang: 'he-IL',
      dir: 'rtl',
      langs: ['en-US', 'he-IL']
    };
    expect(
      languageProviderReducer(state, { type: LOGIN_SUCCESS, payload: {} })
    ).toEqual(state);
  });
  it('should handle setLangs ', () => {
    const setLangs = {
      type: SET_LANGS,
      langs: ['de-DE', 'en-GB', 'en-US']
    };
    expect(languageProviderReducer(initialState, setLangs)).toEqual({
      ...initialState,
      langsFetched: true,
      langs: ['de-DE', 'en-GB', 'en-US']
    });
  });
  it('should handle changeLang ', () => {
    const changeLang = {
      type: CHANGE_LANG,
      lang: 'de-DE'
    };
    expect(languageProviderReducer(initialState, changeLang)).toEqual({
      ...initialState,
      lang: 'de-DE',
      dir: 'ltr'
    });
  });
  it('sets right-to-left for Arabic', () => {
    const changeLang = {
      type: CHANGE_LANG,
      lang: 'ar-SA'
    };
    expect(languageProviderReducer(initialState, changeLang)).toEqual({
      ...initialState,
      lang: 'ar-SA',
      dir: 'rtl'
    });
  });
});
