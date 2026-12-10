import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import Subscribe from './Subscribe.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');
jest.mock('./SubscriptionPlans', () => () => 'Subscription plans');
jest.mock('./SubscriptionInfo', () => () => 'Subscription info');

function renderSubscribe(props) {
  render(
    <IntlProvider locale="en">
      <Subscribe
        isLogged
        onSubscribe={jest.fn()}
        onSubscribeCancel={jest.fn()}
        onCancelSubscription={jest.fn()}
        cancelSubscriptionStatus=""
        updatingStatus={false}
        subscription={{ isSubscribed: false }}
        {...props}
      />
    </IntlProvider>
  );
}

describe('Subscribe', () => {
  it('shows a loading indicator while the status is updating', () => {
    renderSubscribe({ updatingStatus: true });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows the plans when the user is not subscribed', () => {
    renderSubscribe({ subscription: { isSubscribed: false } });

    expect(screen.getByText('Subscription plans')).toBeInTheDocument();
  });

  it('shows the subscription info when the user is subscribed', () => {
    renderSubscribe({ subscription: { isSubscribed: true } });

    expect(screen.getByText('Subscription info')).toBeInTheDocument();
  });

  it('calls onClose when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderSubscribe({ onClose });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
