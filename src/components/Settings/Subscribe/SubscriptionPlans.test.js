import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import SubscriptionPlans from './SubscriptionPlans';
import {
  PRIVACY_POLICY_URL,
  TERMS_OF_SERVICE_URL,
  APPLE_STANDARD_EULA_URL
} from './Subscribe.constants';
import { isElectron, isIOS } from '../../../cordova-util';

rs.mock('@paypal/react-paypal-js', () => ({
  PayPalButtons: () => null
}));

rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  isElectron: rs.fn(),
  isIOS: rs.fn()
}));

const product = {
  id: 'one_year_subscription',
  title: 'Cboard Pro',
  billingPeriod: 'P1Y',
  price: { currencyCode: 'USD', units: '50' }
};

function renderSubscriptionPlans({ products = [] } = {}) {
  render(
    <IntlProvider locale="en">
      <MemoryRouter>
        <SubscriptionPlans
          subscription={{ status: 'not_subscribed', error: {}, products }}
          onRefreshSubscription={rs.fn()}
          isLogged
          onSubscribe={rs.fn()}
          onSubscribeCancel={rs.fn()}
          onPaypalApprove={rs.fn()}
        />
      </MemoryRouter>
    </IntlProvider>
  );
}

describe('SubscriptionPlans', () => {
  beforeEach(() => {
    isElectron.mockReturnValue(false);
    isIOS.mockReturnValue(false);
  });

  it('names the subscription refresh button', () => {
    renderSubscriptionPlans({ products: [product] });
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });

  it('links to the privacy policy and the terms of service', () => {
    renderSubscriptionPlans();

    expect(
      screen.getByRole('link', { name: 'Privacy Policy' })
    ).toHaveAttribute('href', PRIVACY_POLICY_URL);
    expect(
      screen.getByRole('link', { name: 'Terms of Service' })
    ).toHaveAttribute('href', TERMS_OF_SERVICE_URL);
    expect(
      screen.queryByRole('link', { name: 'Terms of Use (EULA)' })
    ).not.toBeInTheDocument();
  });

  it("links to Apple's standard EULA next to the plans on iOS", () => {
    isIOS.mockReturnValue(true);

    renderSubscriptionPlans({ products: [product] });

    expect(screen.getByText('Cboard Pro')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Terms of Use (EULA)' })
    ).toHaveAttribute('href', APPLE_STANDARD_EULA_URL);
  });

  it('opens the links in the system browser on Electron', async () => {
    isElectron.mockReturnValue(true);
    const open = rs.fn();
    window.cordova = { plugins: { DefaultBrowser: { open } } };
    const user = userEvent.setup();

    renderSubscriptionPlans();
    await user.click(screen.getByRole('link', { name: 'Privacy Policy' }));

    expect(open).toHaveBeenCalledWith(PRIVACY_POLICY_URL);
    delete window.cordova;
  });
});
