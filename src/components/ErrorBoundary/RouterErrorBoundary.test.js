import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';
import { MemoryRouter } from 'react-router-dom';

import ErrorBoundary from './ErrorBoundary';
import RouterErrorBoundary from './RouterErrorBoundary';
import { reportError } from '../../utils/reportError';

rs.mock('../../utils/reportError', () => ({
  reportError: rs.fn()
}));

function BrokenChild({ error }) {
  throw error;
}

function BrokenProvider({ error, children }) {
  if (error) {
    throw error;
  }
  return children;
}

describe('RouterErrorBoundary', () => {
  let consoleErrorSpy;
  // jsdom prints an uncaught error unless a listener cancels the event.
  const cancelError = (event) => event.preventDefault();

  beforeEach(() => {
    consoleErrorSpy = rs.spyOn(console, 'error').mockImplementation(() => {});
    window.addEventListener('error', cancelError);
  });

  afterEach(() => {
    window.removeEventListener('error', cancelError);
    consoleErrorSpy.mockRestore();
  });

  it.each([
    [
      'light',
      createTheme(),
      { backgroundColor: 'rgb(250, 250, 250)', color: 'rgba(0, 0, 0, 0.87)' }
    ],
    [
      'dark',
      createTheme({ palette: { type: 'dark', primary: { main: '#78909c' } } }),
      { backgroundColor: 'rgb(48, 48, 48)', color: 'rgb(255, 255, 255)' }
    ]
  ])(
    'shows the themed Reload screen in %s theme and reports once with boundary router',
    async (_, theme, expectedColors) => {
      const user = userEvent.setup();
      const error = new Error('router boom');

      render(
        <ErrorBoundary>
          <IntlProvider locale="en">
            <MuiThemeProvider theme={theme}>
              <RouterErrorBoundary>
                <MemoryRouter>
                  <BrokenChild error={error} />
                </MemoryRouter>
              </RouterErrorBoundary>
            </MuiThemeProvider>
          </IntlProvider>
        </ErrorBoundary>
      );

      const main = screen.getByRole('main');
      expect(main).not.toHaveClass('ErrorBoundary');
      const style = window.getComputedStyle(main);
      expect(style.backgroundColor).toBe(expectedColors.backgroundColor);
      expect(style.color).toBe(expectedColors.color);

      expect(screen.getByRole('alert')).toBeInTheDocument();
      const reloadButton = screen.getByRole('button', { name: 'Reload' });
      expect(reloadButton).toHaveFocus();

      expect(reportError).toHaveBeenCalledTimes(1);
      expect(reportError).toHaveBeenCalledWith(
        error,
        {
          boundary: 'router',
          componentStack: expect.stringContaining('BrokenChild')
        },
        { flush: true }
      );

      await user.click(reloadButton);
      expect(window.location.reload).toHaveBeenCalledTimes(1);
    }
  );

  it('lets the outer root boundary handle failures in a provider above the router', () => {
    const error = new Error('provider boom');

    render(
      <ErrorBoundary>
        <IntlProvider locale="en">
          <MuiThemeProvider theme={createTheme()}>
            <BrokenProvider error={error}>
              <RouterErrorBoundary>
                <MemoryRouter>
                  <div>App content</div>
                </MemoryRouter>
              </RouterErrorBoundary>
            </BrokenProvider>
          </MuiThemeProvider>
        </IntlProvider>
      </ErrorBoundary>
    );

    const main = screen.getByRole('main');
    expect(main).toHaveClass('ErrorBoundary');
    expect(screen.getByRole('button', { name: 'Reload' })).toHaveFocus();

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      error,
      {
        boundary: 'root',
        componentStack: expect.stringContaining('BrokenProvider')
      },
      { flush: true }
    );
    expect(reportError).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ boundary: 'router' }),
      expect.anything()
    );
  });
});
