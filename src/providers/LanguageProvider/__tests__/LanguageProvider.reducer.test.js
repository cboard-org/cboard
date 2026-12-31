import languageProviderReducer from '../LanguageProvider.reducer';
import * as actions from '../LanguageProvider.actions';
import {
  LOGIN_SUCCESS,
  LOGOUT
} from '../../../components/Account/Login/Login.constants';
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
    const setLangs = actions.setLangs(['de-DE', 'en-GB', 'en-US']);
    expect(languageProviderReducer(initialState, setLangs)).toEqual({
      ...initialState,
      langsFetched: true,
      langs: ['de-DE', 'en-GB', 'en-US']
    });
  });
  it('should handle changeLang ', () => {
    const changeLang = actions.changeLang('de-DE');
    expect(languageProviderReducer(initialState, changeLang)).toEqual({
      ...initialState,
      lang: 'de-DE',
      dir: 'ltr'
    });
  });
  it('remembers the language that the person chose', () => {
    const chosen = languageProviderReducer(
      initialState,
      actions.chooseLang('es-ES')
    );
    expect(chosen).toEqual({
      ...initialState,
      lang: 'es-ES',
      chosenLang: 'es-ES'
    });
    // The app changes the language itself when it has no voice for it.
    expect(
      languageProviderReducer(chosen, actions.changeLang('en-US'))
    ).toEqual({ ...chosen, lang: 'en-US' });
  });
  it('forgets the chosen language on logout', () => {
    const chosen = languageProviderReducer(
      initialState,
      actions.chooseLang('es-ES')
    );
    expect(languageProviderReducer(chosen, { type: LOGOUT })).toEqual({
      ...initialState,
      lang: 'es-ES'
    });
  });
  it('sets right-to-left for Arabic', () => {
    const changeLang = actions.changeLang('ar-SA');
    expect(languageProviderReducer(initialState, changeLang)).toEqual({
      ...initialState,
      lang: 'ar-SA',
      dir: 'rtl'
    });
  });
});
