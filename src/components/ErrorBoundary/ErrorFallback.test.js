import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';

import ErrorFallback from './ErrorFallback';

function renderFallback(props, theme = createTheme()) {
  return render(
    <IntlProvider locale="en">
      <MuiThemeProvider theme={theme}>
        <ErrorFallback {...props} />
      </MuiThemeProvider>
    </IntlProvider>
  );
}

describe('ErrorFallback', () => {
  it('renders the reload variant with focused Reload button and reloads by default', async () => {
    const user = userEvent.setup();

    renderFallback({ variant: 'reload' });

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Something went wrong' })
    ).toBeInTheDocument();

    const button = screen.getByRole('button', { name: 'Reload' });
    expect(button).toHaveFocus();

    await user.click(button);
    expect(window.location.reload).toHaveBeenCalledTimes(1);
  });

  it('renders the route variant and calls onAction when Back to board is clicked', async () => {
    const user = userEvent.setup();
    const onAction = rs.fn();

    renderFallback({ variant: 'route', onAction });

    expect(screen.getByRole('alert')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Back to board' });
    expect(button).toHaveFocus();

    await user.click(button);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders the dialog variant and calls onAction when Close is clicked', async () => {
    const user = userEvent.setup();
    const onAction = rs.fn();

    renderFallback({ variant: 'dialog', onAction });

    expect(
      screen.getByRole('dialog', { name: 'Something went wrong' })
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Close' });
    expect(button).toHaveFocus();

    await user.click(button);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('uses rtl direction from the theme', () => {
    renderFallback(
      { variant: 'route', onAction: rs.fn() },
      createTheme({ direction: 'rtl' })
    );

    expect(screen.getByRole('main')).toHaveAttribute('dir', 'rtl');
  });

  it('uses light and dark theme palette tokens', () => {
    const lightTheme = createTheme();
    const darkTheme = createTheme({
      palette: {
        type: 'dark',
        primary: { main: '#78909c' }
      }
    });

    const { unmount } = renderFallback({ variant: 'reload' }, lightTheme);
    const lightMain = screen.getByRole('main');
    const lightStyle = window.getComputedStyle(lightMain);
    expect(lightStyle.backgroundColor).toBe('rgb(250, 250, 250)');
    expect(lightStyle.color).toBe('rgba(0, 0, 0, 0.87)');
    unmount();

    renderFallback({ variant: 'reload' }, darkTheme);
    const darkMain = screen.getByRole('main');
    const darkStyle = window.getComputedStyle(darkMain);
    expect(darkStyle.backgroundColor).toBe('rgb(48, 48, 48)');
    expect(darkStyle.color).toBe('rgb(255, 255, 255)');
  });
});
