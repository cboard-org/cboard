import React, { useContext } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { FormattedMessage, injectIntl } from 'react-intl';
import { Provider, connect } from 'react-redux';
import { combineReducers, createStore } from 'redux';
import { useTheme } from '@material-ui/core/styles';

import ConnectedLanguageProvider, {
  LanguageProvider,
  LoadedLanguageContext
} from '../LanguageProvider.container';
import { changeLang } from '../LanguageProvider.actions';
import languageProviderReducer from '../LanguageProvider.reducer';
import ThemeProvider from '../../ThemeProvider';
import appReducer from '../../../components/App/App.reducer';
import notificationsReducer from '../../../components/Notifications/Notifications.reducer';
import speechProviderReducer from '../../SpeechProvider/SpeechProvider.reducer';
import {
  CHANGE_VOICE,
  RECEIVE_VOICES
} from '../../SpeechProvider/SpeechProvider.constants';
import { DEFAULT_LANG } from '../../../components/App/App.constants';
import * as i18n from '../../../i18n';

function renderLanguageProvider(props) {
  render(
    <LanguageProvider
      lang="es-ES"
      changeLang={rs.fn()}
      showNotification={rs.fn()}
      {...props}
    >
      <FormattedMessage id="cboard.components.Board.boardIsEmpty" />
    </LanguageProvider>
  );
}

describe('LanguageProvider', () => {
  it('renders its children in the active language', async () => {
    renderLanguageProvider();

    expect(
      await screen.findByText('Este tablero está vacío')
    ).toBeInTheDocument();
  });

  it('switches to the default language when a translation is missing', async () => {
    const changeLang = rs.fn();
    const showNotification = rs.fn();
    renderLanguageProvider({ lang: 'xx-XX', changeLang, showNotification });

    await waitFor(() => expect(changeLang).toHaveBeenCalledWith(DEFAULT_LANG));
    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default language and keeps stored language lists when speech lacks it', async () => {
    const speechLangs = ['es-ES', 'fr-CA', 'pt-BR'];
    const store = createStore(
      combineReducers({
        language: languageProviderReducer,
        notification: notificationsReducer,
        speech: speechProviderReducer
      }),
      {
        language: {
          ...languageProviderReducer(undefined, {}),
          lang: 'xx-XX',
          langs: ['es-ES', 'pt-BR'],
          localLangs: ['es-ES']
        },
        speech: {
          ...speechProviderReducer(undefined, {}),
          langs: speechLangs
        }
      }
    );

    render(
      <Provider store={store}>
        <ConnectedLanguageProvider>
          <FormattedMessage id="cboard.components.Board.boardIsEmpty" />
        </ConnectedLanguageProvider>
      </Provider>
    );

    expect(await screen.findByText('This board is empty')).toBeInTheDocument();
    const { language, notification, speech } = store.getState();
    expect(language.lang).toBe(DEFAULT_LANG);
    expect(notification.open).toBe(true);
    expect(language.langs).toEqual(['es-ES', 'pt-BR']);
    expect(language.localLangs).toEqual(['es-ES']);
    expect(speech.langs).toEqual(['es-ES', 'fr-CA', 'pt-BR']);
  });
});

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ConnectedMessage = connect((state) => ({
  open: state.notification.open
}))(() => (
  <span data-testid="connected-text">
    <FormattedMessage id="cboard.components.Board.boardIsEmpty" />
  </span>
));

const Probe = injectIntl(({ intl }) => {
  const theme = useTheme();
  const loadedLanguage = useContext(LoadedLanguageContext);
  return (
    <div>
      <span data-testid="text">
        <FormattedMessage id="cboard.components.Board.boardIsEmpty" />
      </span>
      <ConnectedMessage />
      <span data-testid="intl-locale">{intl.locale}</span>
      <span data-testid="theme-dir">{theme.direction}</span>
      <span data-testid="loaded-lang">{loadedLanguage?.lang}</span>
      <span data-testid="loaded-dir">{loadedLanguage?.dir}</span>
    </div>
  );
});

function mockDeferredImports() {
  const deferreds = {};
  rs.spyOn(i18n, 'importTranslation').mockImplementation((lang) => {
    const d = createDeferred();
    deferreds[lang] = deferreds[lang] || [];
    deferreds[lang].push(d);
    return d.promise;
  });
  return deferreds;
}

describe('LanguageProvider async language switching', () => {
  afterEach(() => {
    rs.restoreAllMocks();
  });

  function setupConnected(initialLang = 'es-ES') {
    const store = createStore(
      combineReducers({
        app: appReducer,
        language: languageProviderReducer,
        notification: notificationsReducer,
        speech: speechProviderReducer
      }),
      {
        language: {
          ...languageProviderReducer(undefined, {}),
          lang: initialLang,
          dir:
            initialLang.startsWith('ar') || initialLang.startsWith('he')
              ? 'rtl'
              : 'ltr'
        }
      }
    );

    const view = render(
      <Provider store={store}>
        <ConnectedLanguageProvider>
          <ThemeProvider>
            <Probe />
          </ThemeProvider>
        </ConnectedLanguageProvider>
      </Provider>
    );

    return { store, ...view };
  }

  it('keeps the previous catalog, locale, and LTR direction on screen while an RTL translation is loading', async () => {
    const deferreds = mockDeferredImports();

    const { store, container } = setupConnected('es-ES');
    expect(container.firstChild).toBeNull();

    await act(async () => {
      deferreds['es-ES'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'Este tablero está vacío'
      });
    });

    expect(screen.getByTestId('text')).toHaveTextContent(
      'Este tablero está vacío'
    );
    expect(screen.getByTestId('intl-locale')).toHaveTextContent('es');
    expect(screen.getByTestId('theme-dir')).toHaveTextContent('ltr');
    expect(screen.getByTestId('loaded-lang')).toHaveTextContent('es-ES');

    act(() => {
      store.dispatch(changeLang('ar-SA'));
    });

    expect(store.getState().language.dir).toBe('rtl');
    expect(screen.getByTestId('text')).toHaveTextContent(
      'Este tablero está vacío'
    );
    expect(screen.getByTestId('intl-locale')).toHaveTextContent('es');
    expect(screen.getByTestId('theme-dir')).toHaveTextContent('ltr');
    expect(screen.getByTestId('loaded-lang')).toHaveTextContent('es-ES');
    expect(screen.getByTestId('loaded-dir')).toHaveTextContent('ltr');

    await act(async () => {
      deferreds['ar-SA'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'هذه اللوحة فارغة'
      });
    });

    expect(screen.getByTestId('text')).toHaveTextContent('هذه اللوحة فارغة');
    expect(screen.getByTestId('intl-locale')).toHaveTextContent('ar');
    expect(screen.getByTestId('theme-dir')).toHaveTextContent('rtl');
    expect(screen.getByTestId('loaded-lang')).toHaveTextContent('ar-SA');
    expect(screen.getByTestId('loaded-dir')).toHaveTextContent('rtl');
  });

  it('updates connected children when switching between regional variants sharing the same locale (pt-BR to pt-PT)', async () => {
    const deferreds = mockDeferredImports();

    const { store } = setupConnected('pt-BR');
    await act(async () => {
      deferreds['pt-BR'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'Este quadro está vazio (BR)'
      });
    });

    expect(screen.getByTestId('connected-text')).toHaveTextContent(
      'Este quadro está vazio (BR)'
    );

    act(() => {
      store.dispatch(changeLang('pt-PT'));
    });

    await act(async () => {
      deferreds['pt-PT'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'Este painel está vazio (PT)'
      });
    });

    expect(screen.getByTestId('connected-text')).toHaveTextContent(
      'Este painel está vazio (PT)'
    );
    expect(screen.getByTestId('intl-locale')).toHaveTextContent('pt');
    expect(screen.getByTestId('loaded-lang')).toHaveTextContent('pt-PT');
  });

  it('ignores stale resolved translations when another language finishes first', async () => {
    const deferreds = mockDeferredImports();

    const { store } = setupConnected('es-ES');
    await act(async () => {
      deferreds['es-ES'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'ES'
      });
    });

    act(() => {
      store.dispatch(changeLang('ar-SA'));
    });
    act(() => {
      store.dispatch(changeLang('he-IL'));
    });

    await act(async () => {
      deferreds['he-IL'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'כן'
      });
    });

    await act(async () => {
      deferreds['ar-SA'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'نعم'
      });
    });

    expect(screen.getByTestId('text')).toHaveTextContent('כן');
    expect(screen.getByTestId('intl-locale')).toHaveTextContent('he');
    expect(screen.getByTestId('loaded-lang')).toHaveTextContent('he-IL');
    expect(screen.getByTestId('theme-dir')).toHaveTextContent('rtl');
  });

  it('ignores stale rejections so a late error does not reset to the default language', async () => {
    const deferreds = mockDeferredImports();

    const { store } = setupConnected('es-ES');
    await act(async () => {
      deferreds['es-ES'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'ES'
      });
    });

    act(() => {
      store.dispatch(changeLang('ar-SA'));
    });
    act(() => {
      store.dispatch(changeLang('he-IL'));
    });

    await act(async () => {
      deferreds['he-IL'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'כן'
      });
    });

    await act(async () => {
      deferreds['ar-SA'][0].reject(new Error('missing ar'));
    });

    expect(store.getState().language.lang).toBe('he-IL');
    expect(store.getState().notification.open).toBe(false);
    expect(screen.getByTestId('text')).toHaveTextContent('כן');
  });

  it('keeps the chosen voice when a missing translation resets the language', async () => {
    const deferreds = mockDeferredImports();
    const { store } = setupConnected('en-GB');
    act(() => {
      store.dispatch({
        type: RECEIVE_VOICES,
        voices: ['en-US', 'en-GB', 'en-AU'].map((lang) => ({
          voiceURI: `${lang}-voice`,
          name: lang,
          lang,
          voiceSource: 'local'
        }))
      });
      store.dispatch(changeLang('en-GB'));
      store.dispatch({
        type: CHANGE_VOICE,
        voiceURI: 'en-AU-voice',
        lang: 'en-AU'
      });
    });

    await act(async () => {
      deferreds['en-GB'][0].reject(new Error('missing en-GB'));
    });

    const { language, speech } = store.getState();
    expect(language.lang).toBe(DEFAULT_LANG);
    expect(speech.options).toMatchObject({
      voiceURI: 'en-AU-voice',
      lang: 'en-AU'
    });
  });

  it('ignores stale requests for the same language code across an A -> B -> A switch', async () => {
    const deferreds = mockDeferredImports();

    const { store } = setupConnected('en-US');
    await act(async () => {
      deferreds['en-US'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'EN'
      });
    });

    act(() => {
      store.dispatch(changeLang('es-ES'));
    });
    act(() => {
      store.dispatch(changeLang('fr-FR'));
    });
    await act(async () => {
      deferreds['fr-FR'][0].resolve({
        'cboard.components.Board.boardIsEmpty': 'FR'
      });
    });

    act(() => {
      store.dispatch(changeLang('es-ES'));
    });

    await act(async () => {
      deferreds['es-ES'][0].reject(new Error('stale es failure'));
    });

    expect(store.getState().language.lang).toBe('es-ES');
    expect(store.getState().notification.open).toBe(false);
    expect(screen.getByTestId('text')).toHaveTextContent('FR');

    await act(async () => {
      deferreds['es-ES'][1].resolve({
        'cboard.components.Board.boardIsEmpty': 'ES-latest'
      });
    });

    expect(screen.getByTestId('text')).toHaveTextContent('ES-latest');
    expect(screen.getByTestId('loaded-lang')).toHaveTextContent('es-ES');
  });

  it('ignores pending resolutions and rejections after unmount', async () => {
    const deferreds = mockDeferredImports();

    const changeLangSpy = rs.fn();
    const showNotificationSpy = rs.fn();
    const errorSpy = rs.spyOn(console, 'error').mockImplementation(() => {});

    const { unmount } = render(
      <LanguageProvider
        lang="es-ES"
        changeLang={changeLangSpy}
        showNotification={showNotificationSpy}
      >
        <div>child</div>
      </LanguageProvider>
    );

    unmount();

    await act(async () => {
      deferreds['es-ES'][0].reject(new Error('late error'));
    });

    expect(changeLangSpy).not.toHaveBeenCalled();
    expect(showNotificationSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
