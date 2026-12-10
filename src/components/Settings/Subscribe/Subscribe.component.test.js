import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import Subscribe from './Subscribe.component';
import SubscriptionPlans from './SubscriptionPlans';
import SubscriptionInfo from './SubscriptionInfo';

jest.unmock('react-intl');
jest.mock('./SubscriptionPlans', () => jest.fn());
jest.mock('./SubscriptionInfo', () => jest.fn());

const lastProps = (component) => component.mock.calls.at(-1)[0];

function renderSubscribe(props) {
  const defaultProps = {
    isLogged: true,
    onClose: jest.fn(),
    onSubscribe: jest.fn(),
    onSubscribeCancel: jest.fn(),
    onPaypalApprove: jest.fn(),
    onRefreshSubscription: jest.fn(),
    onCancelSubscription: jest.fn(),
    cancelSubscriptionStatus: 'cancelling',
    updatingStatus: false,
    subscription: { isSubscribed: false }
  };
  const allProps = { ...defaultProps, ...props };

  render(
    <IntlProvider locale="en">
      <Subscribe {...allProps} />
    </IntlProvider>
  );

  return allProps;
}

describe('Subscribe', () => {
  beforeEach(() => {
    // CRA's resetMocks clears mock implementations before each test.
    SubscriptionPlans.mockImplementation(() => 'Subscription plans');
    SubscriptionInfo.mockImplementation(() => 'Subscription info');
  });

  test('shows a loading indicator while the status is updating', () => {
    renderSubscribe({ updatingStatus: true });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(SubscriptionPlans).not.toHaveBeenCalled();
    expect(SubscriptionInfo).not.toHaveBeenCalled();
  });

  test('shows the plans with their props when the user is not subscribed', () => {
    const props = renderSubscribe({ subscription: { isSubscribed: false } });

    expect(screen.getByText('Subscription plans')).toBeInTheDocument();
    expect(SubscriptionInfo).not.toHaveBeenCalled();
    expect(lastProps(SubscriptionPlans)).toEqual({
      subscription: props.subscription,
      onRefreshSubscription: props.onRefreshSubscription,
      isLogged: props.isLogged,
      onSubscribe: props.onSubscribe,
      onSubscribeCancel: props.onSubscribeCancel,
      onPaypalApprove: props.onPaypalApprove
    });
  });

  test('shows the subscription info with its props when the user is subscribed', () => {
    const props = renderSubscribe({ subscription: { isSubscribed: true } });

    expect(screen.getByText('Subscription info')).toBeInTheDocument();
    expect(SubscriptionPlans).not.toHaveBeenCalled();
    expect(lastProps(SubscriptionInfo)).toEqual({
      onRefreshSubscription: props.onRefreshSubscription,
      onCancelSubscription: props.onCancelSubscription,
      cancelSubscriptionStatus: props.cancelSubscriptionStatus
    });
  });

  test('calls onClose when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderSubscribe({ onClose });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
