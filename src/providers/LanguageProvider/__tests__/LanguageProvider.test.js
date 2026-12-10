import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { FormattedMessage } from 'react-intl';

import { LanguageProvider } from '../LanguageProvider.container';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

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
});
