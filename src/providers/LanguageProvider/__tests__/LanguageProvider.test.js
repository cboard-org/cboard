import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { FormattedMessage } from 'react-intl';
import { Provider } from 'react-redux';
import { combineReducers, createStore } from 'redux';

import ConnectedLanguageProvider, {
  LanguageProvider
} from '../LanguageProvider.container';
import languageProviderReducer from '../LanguageProvider.reducer';
import notificationsReducer from '../../../components/Notifications/Notifications.reducer';
import { APP_LANGS, DEFAULT_LANG } from '../../../components/App/App.constants';

function renderLanguageProvider(props) {
  render(
    <LanguageProvider
      lang="es-ES"
      platformLangs={['en-US', 'es-ES']}
      changeLang={jest.fn()}
      setLangs={jest.fn()}
      showNotification={jest.fn()}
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
    const changeLang = jest.fn();
    const showNotification = jest.fn();
    renderLanguageProvider({ lang: 'xx-XX', changeLang, showNotification });

    await waitFor(() => expect(changeLang).toHaveBeenCalledWith('en-US'));
    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  describe('when a translation is missing and the platform lacks the default language', () => {
    it('falls back to the default language without touching the language lists', async () => {
      const platformLangs = ['es-ES', 'pt-BR'];
      const changeLang = jest.fn();
      const setLangs = jest.fn();
      const showNotification = jest.fn();
      renderLanguageProvider({
        lang: 'xx-XX',
        platformLangs,
        changeLang,
        setLangs,
        showNotification
      });

      await waitFor(() =>
        expect(changeLang).toHaveBeenCalledWith(DEFAULT_LANG)
      );
      expect(showNotification).toHaveBeenCalledTimes(1);
      expect(setLangs).not.toHaveBeenCalled();
      expect(platformLangs).toEqual(['es-ES', 'pt-BR']);
    });

    it('renders in the default language and keeps the stored language lists', async () => {
      const speechLangs = ['es-ES', 'pt-BR'];
      const store = createStore(
        combineReducers({
          language: languageProviderReducer,
          notification: notificationsReducer,
          speech: (state = { langs: speechLangs }) => state
        }),
        {
          language: {
            ...languageProviderReducer(undefined, {}),
            lang: 'xx-XX',
            langs: ['es-ES', 'pt-BR'],
            localLangs: ['es-ES']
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

      expect(
        await screen.findByText('This board is empty')
      ).toBeInTheDocument();
      const { language, notification, speech } = store.getState();
      expect(language.lang).toBe(DEFAULT_LANG);
      expect(notification.open).toBe(true);
      expect(language.langs).toEqual(['es-ES', 'pt-BR']);
      expect(language.localLangs).toEqual(['es-ES']);
      expect(
        language.langs.filter((lang) => !APP_LANGS.includes(lang))
      ).toEqual([]);
      expect(speech.langs).toEqual(['es-ES', 'pt-BR']);
    });
  });
});
