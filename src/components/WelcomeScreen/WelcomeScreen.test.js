import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import { WelcomeScreen } from './WelcomeScreen.container';

const WelcomeScreenWithIntl = injectIntl(WelcomeScreen);

function renderWelcomeScreen(props) {
  // The Login and ResetPassword dialogs are Redux containers.
  render(
    <Provider store={createStore(() => ({}))}>
      <IntlProvider locale="en">
        <WelcomeScreenWithIntl
          classes={{}}
          finishFirstVisit={rs.fn()}
          {...props}
        />
      </IntlProvider>
    </Provider>
  );
}

describe('WelcomeScreen', () => {
  it('opens the login dialog', async () => {
    const user = userEvent.setup();
    renderWelcomeScreen();

    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(screen.getByRole('dialog', { name: 'Login' })).toBeInTheDocument();
  });

  it('opens the sign up dialog', async () => {
    const user = userEvent.setup();
    renderWelcomeScreen();

    await user.click(screen.getByRole('button', { name: 'Sign Up' }));

    expect(screen.getByRole('dialog', { name: 'Sign Up' })).toBeInTheDocument();
  });

  it('lets the user skip signing in', async () => {
    const user = userEvent.setup();
    const finishFirstVisit = rs.fn();
    renderWelcomeScreen({ finishFirstVisit });

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(finishFirstVisit).toHaveBeenCalledTimes(1);
  });

  it('keeps the Apple button opaque on hover, so its label stays readable', async () => {
    const user = userEvent.setup();
    renderWelcomeScreen();
    const button = screen.getByRole('button', { name: 'Sign in with Apple' });

    await user.hover(button);

    expect(button).toHaveStyle({ background: 'rgb(239, 240, 238)' });
  });

  describe('on iOS', () => {
    const signIn = {
      Google: rs.fn(),
      Facebook: rs.fn(),
      Apple: rs.fn()
    };

    beforeEach(() => {
      window.cordova = {
        platformId: 'ios',
        plugins: { SignInWithApple: { signin: signIn.Apple } }
      };
      window.FirebasePlugin = { authenticateUserWithGoogle: signIn.Google };
      window.facebookConnectPlugin = { login: signIn.Facebook };
    });

    afterEach(() => {
      delete window.cordova;
      delete window.FirebasePlugin;
      delete window.facebookConnectPlugin;
      rs.clearAllMocks();
    });

    it.each(Object.keys(signIn))('signs in with %s', async (provider) => {
      const user = userEvent.setup();
      renderWelcomeScreen();

      await user.click(
        screen.getByRole('button', { name: `Sign in with ${provider}` })
      );

      for (const [name, plugin] of Object.entries(signIn)) {
        expect(plugin).toHaveBeenCalledTimes(name === provider ? 1 : 0);
      }
    });
  });

  it('finishes first visit and calls onClose when closed', async () => {
    const user = userEvent.setup();
    const finishFirstVisit = rs.fn();
    const onClose = rs.fn();
    renderWelcomeScreen({ finishFirstVisit, onClose });

    await user.click(screen.getByRole('button', { name: 'close' }));

    expect(finishFirstVisit).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
