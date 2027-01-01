import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import BoardShare from './BoardShare.component';

const BOARD_URL = 'https://app.cboard.io/board/abc';
const BoardShareWithIntl = injectIntl(BoardShare);

function renderBoardShare(props) {
  const store = createStore(() => ({
    app: { userData: {} },
    subscription: { isInFreeCountry: true, lastUpdated: Date.now() }
  }));
  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <BoardShareWithIntl
          open
          label="Share"
          isLogged
          url={BOARD_URL}
          onShareClick={() => {}}
          {...props}
        />
      </IntlProvider>
    </Provider>
  );
}

describe('BoardShare', () => {
  const { location } = window;

  beforeEach(() => {
    // Without it, withMobileDialog renders nothing.
    window.matchMedia = () => ({
      matches: true,
      addListener() {},
      removeListener() {}
    });
    delete window.location;
    window.location = { href: '', protocol: 'https:' };
  });

  afterEach(() => {
    window.location = location;
    delete window.matchMedia;
  });

  it('puts the board link in the email once', async () => {
    const user = userEvent.setup();
    renderBoardShare({ isPublic: true });

    await user.click(screen.getByRole('button', { name: 'Email' }));

    const body = new URL(window.location.href).searchParams.get('body');
    expect(body.split(BOARD_URL)).toHaveLength(2);
  });

  it.each(['Email', 'Facebook', 'Twitter', 'Whatsapp', 'Reddit'])(
    'disables %s while the board is private',
    (name) => {
      renderBoardShare({ isPublic: false });

      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  );
});
