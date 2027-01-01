import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';
import { MemoryRouter, Router, Route, Switch } from 'react-router-dom';
import { createMemoryHistory } from 'history';

import ErrorBoundary from './ErrorBoundary';
import RouterErrorBoundary from './RouterErrorBoundary';
import RouteErrorBoundary from './RouteErrorBoundary';
import { App } from '../App/App.component';
import { AnalyticsContainer } from '../Analytics/Analytics.container';
import { reportError } from '../../utils/reportError';
import API from '../../api';

rs.mock('../../utils/reportError', () => ({
  reportError: rs.fn()
}));

rs.mock('../../api', () => ({
  __esModule: true,
  default: {
    analyticsReport: rs.fn()
  }
}));

const routeErrors = {
  settings: null,
  analytics: null
};

rs.mock('../Settings', () => () => {
  if (routeErrors.settings) {
    throw routeErrors.settings;
  }
  return <div>Settings OK</div>;
});

rs.mock('../Analytics', () => () => {
  if (routeErrors.analytics) {
    throw routeErrors.analytics;
  }
  return <div>Analytics OK</div>;
});

const mockSpeak = rs.fn();

rs.mock('../Board', () => () => (
  <button type="button" onClick={() => mockSpeak('yes')}>
    yes
  </button>
));

rs.mock('../Notifications', () => () => null);
rs.mock('../PremiumFeature', () => ({ children }) => <>{children}</>);
rs.mock('../PremiumFeature/PremiumRequiredModal', () => () => null);
rs.mock('../LoggedInFeature/LoginRequiredModal', () => () => null);
rs.mock('../OfflineNotification', () => () => null);
rs.mock('../../providers/GazeSwitchProvider', () => () => null);
rs.mock('../Analytics/Analytics.component', () => () => (
  <div>Analytics Screen</div>
));

const AnalyticsContainerWithIntl = injectIntl(AnalyticsContainer);

function renderAppAt(route) {
  return render(
    <ErrorBoundary>
      <IntlProvider locale="en">
        <MuiThemeProvider theme={createTheme()}>
          <RouterErrorBoundary>
            <MemoryRouter initialEntries={[route]}>
              <App lang="en-US" dir="ltr" isLogged />
            </MemoryRouter>
          </RouterErrorBoundary>
        </MuiThemeProvider>
      </IntlProvider>
    </ErrorBoundary>
  );
}

describe('RouteErrorBoundary', () => {
  let consoleErrorSpy;
  let consoleLogSpy;
  // jsdom prints an uncaught error unless a listener cancels the event.
  const cancelError = (event) => event.preventDefault();

  beforeEach(() => {
    routeErrors.settings = null;
    routeErrors.analytics = null;
    mockSpeak.mockClear();
    reportError.mockClear();
    API.analyticsReport.mockReset();
    consoleErrorSpy = rs.spyOn(console, 'error').mockImplementation(() => {});
    consoleLogSpy = rs.spyOn(console, 'log').mockImplementation(() => {});
    window.addEventListener('error', cancelError);
  });

  afterEach(() => {
    rs.useRealTimers();
    window.removeEventListener('error', cancelError);
    consoleErrorSpy.mockRestore();
    consoleLogSpy.mockRestore();
  });

  it.each([
    ['/settings', 'settings', 'Settings'],
    ['/analytics', 'analytics', 'Analytics']
  ])(
    'catches a crash on %s, reports once with boundary %s, and returns to a speaking board',
    async (route, area, label) => {
      const user = userEvent.setup();
      const error = new Error(`${label} render crash`);
      routeErrors[area] = error;

      renderAppAt(route);

      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Reload' })
      ).not.toBeInTheDocument();
      const backButton = screen.getByRole('button', { name: 'Back to board' });
      expect(backButton).toHaveFocus();

      expect(reportError).toHaveBeenCalledTimes(1);
      expect(reportError).toHaveBeenCalledWith(
        error,
        {
          boundary: area,
          componentStack: expect.any(String)
        },
        { flush: true }
      );

      await user.click(backButton);

      expect(window.location.reload).not.toHaveBeenCalled();
      const tileButton = screen.getByRole('button', { name: 'yes' });
      await user.click(tileButton);
      expect(mockSpeak).toHaveBeenCalledTimes(1);
      expect(mockSpeak).toHaveBeenCalledWith('yes');
    }
  );

  it('does not trigger the boundary or reportError when AnalyticsContainer download fails', async () => {
    rs.useFakeTimers();
    const showNotification = rs.fn();
    const originalGtag = window.gtag;
    window.gtag = (_cmd, _id, _field, callback) => callback('client-123');
    API.analyticsReport.mockRejectedValue(new Error('network down'));

    try {
      render(
        <IntlProvider locale="en">
          <MuiThemeProvider theme={createTheme()}>
            <MemoryRouter initialEntries={['/analytics']}>
              <RouteErrorBoundary area="analytics">
                <AnalyticsContainerWithIntl
                  isLogged
                  user={{ name: 'Tester' }}
                  boards={[]}
                  logout={rs.fn()}
                  showNotification={showNotification}
                />
              </RouteErrorBoundary>
            </MemoryRouter>
          </MuiThemeProvider>
        </IntlProvider>
      );

      await act(async () => {
        rs.advanceTimersByTime(800);
      });

      await waitFor(() => expect(showNotification).toHaveBeenCalledTimes(1));
      expect(screen.getByText('Analytics Screen')).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(reportError).not.toHaveBeenCalled();
    } finally {
      window.gtag = originalGtag;
    }
  });

  it('calls history.goBack and resets the boundary when returning to AccessViewer mode', async () => {
    const user = userEvent.setup();
    const history = createMemoryHistory({
      initialEntries: [
        '/access/shared-slug/1234',
        { pathname: '/settings', state: { isAccessViewerMode: true } }
      ],
      initialIndex: 1
    });
    const goBackSpy = rs.spyOn(history, 'goBack');
    const replaceSpy = rs.spyOn(history, 'replace');
    routeErrors.settings = new Error('Settings crash from AccessViewer');

    render(
      <IntlProvider locale="en">
        <MuiThemeProvider theme={createTheme()}>
          <Router history={history}>
            <RouteErrorBoundary area="settings">
              <Switch>
                <Route
                  path="/settings"
                  render={() => {
                    throw routeErrors.settings;
                  }}
                />
                <Route
                  path="/access/:slug/:code"
                  render={() => <div>AccessViewer OK</div>}
                />
              </Switch>
            </RouteErrorBoundary>
          </Router>
        </MuiThemeProvider>
      </IntlProvider>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to board' }));

    expect(goBackSpy).toHaveBeenCalledTimes(1);
    expect(replaceSpy).not.toHaveBeenCalled();
    expect(history.location.pathname).toBe('/access/shared-slug/1234');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('AccessViewer OK')).toBeInTheDocument();
  });

  it('calls history.replace("/") when isAccessViewerMode is not set', async () => {
    const user = userEvent.setup();
    const history = createMemoryHistory({
      initialEntries: ['/other', '/settings'],
      initialIndex: 1
    });
    const goBackSpy = rs.spyOn(history, 'goBack');
    const replaceSpy = rs.spyOn(history, 'replace');
    routeErrors.settings = new Error('Settings crash');

    render(
      <IntlProvider locale="en">
        <MuiThemeProvider theme={createTheme()}>
          <Router history={history}>
            <RouteErrorBoundary area="settings">
              <App lang="en-US" dir="ltr" isLogged />
            </RouteErrorBoundary>
          </Router>
        </MuiThemeProvider>
      </IntlProvider>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to board' }));

    expect(replaceSpy).toHaveBeenCalledWith('/');
    expect(goBackSpy).not.toHaveBeenCalled();
    expect(history.location.pathname).toBe('/');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
