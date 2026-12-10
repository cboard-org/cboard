import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import Subscribe from './Subscribe.component';

jest.unmock('react-intl');
jest.mock('./SubscriptionPlans', () => () => 'Subscription plans');
jest.mock('./SubscriptionInfo', () => () => 'Subscription info');

function renderSubscribe(props) {
  const defaultProps = {
    isLogged: true,
    onClose: jest.fn(),
    onSubscribe: jest.fn(),
    onSubscribeCancel: jest.fn(),
    onCancelSubscription: jest.fn(),
    cancelSubscriptionStatus: '',
    updatingStatus: false,
    subscription: { isSubscribed: false }
  };

  return render(
    <IntlProvider locale="en">
      <Subscribe {...defaultProps} {...props} />
    </IntlProvider>
  );
}

describe('Subscribe', () => {
  test('shows a loading indicator while the status is updating', () => {
    renderSubscribe({ updatingStatus: true });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByText('Subscription plans')).not.toBeInTheDocument();
    expect(screen.queryByText('Subscription info')).not.toBeInTheDocument();
  });

  test('shows the plans when the user is not subscribed', () => {
    renderSubscribe({ subscription: { isSubscribed: false } });

    expect(screen.getByText('Subscription plans')).toBeInTheDocument();
    expect(screen.queryByText('Subscription info')).not.toBeInTheDocument();
  });

  test('shows the subscription info when the user is subscribed', () => {
    renderSubscribe({ subscription: { isSubscribed: true } });

    expect(screen.getByText('Subscription info')).toBeInTheDocument();
    expect(screen.queryByText('Subscription plans')).not.toBeInTheDocument();
  });

  test('calls onClose when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderSubscribe({ onClose });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
