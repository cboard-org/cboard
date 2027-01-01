import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import PhraseShare from './PhraseShare.component';

const PHRASE = '50% & more #1\nאֲנִי رُ 👍🏽';
const PhraseShareWithIntl = injectIntl(PhraseShare);

function renderPhraseShare(messages) {
  const store = createStore(() => ({
    app: { userData: {} },
    subscription: { isInFreeCountry: true, lastUpdated: Date.now() }
  }));
  render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={messages}>
        <PhraseShareWithIntl open phrase={PHRASE} onShareClick={() => {}} />
      </IntlProvider>
    </Provider>
  );
}

describe('PhraseShare', () => {
  const { location } = window;

  beforeEach(() => {
    window.open = rs.fn();
    delete window.location;
    window.location = { href: '' };
  });

  afterEach(() => {
    window.location = location;
  });

  it('emails exactly the phrase', async () => {
    const user = userEvent.setup();
    renderPhraseShare();

    await user.click(screen.getByRole('button', { name: 'Email' }));

    const { searchParams } = new URL(window.location.href);
    expect(searchParams.get('body')).toBe(PHRASE);
  });

  it.each(['{Enter}', ' '])(
    'opens one window with exactly the phrase when pressing "%s"',
    async (key) => {
      const user = userEvent.setup();
      renderPhraseShare();

      screen.getByRole('button', { name: 'Whatsapp' }).focus();
      await user.keyboard(key);

      expect(window.open).toHaveBeenCalledTimes(1);
      const { searchParams } = new URL(window.open.mock.calls[0][0]);
      expect(searchParams.get('text')).toBe(PHRASE);
    }
  );

  it('names the buttons in the app language', () => {
    renderPhraseShare({
      'cboard.components.PhraseShare.email': 'Correo electrónico'
    });

    expect(
      screen.getByRole('button', { name: 'Correo electrónico' })
    ).toBeInTheDocument();
  });
});
