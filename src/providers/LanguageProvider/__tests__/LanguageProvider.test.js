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
import speechProviderReducer from '../../SpeechProvider/SpeechProvider.reducer';
import { DEFAULT_LANG } from '../../../components/App/App.constants';

function renderLanguageProvider(props) {
  render(
    <LanguageProvider
      lang="es-ES"
      changeLang={jest.fn()}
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
