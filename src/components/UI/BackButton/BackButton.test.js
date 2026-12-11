import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import ArrowForwardIcon from '@material-ui/icons/ArrowForward';

import BackButton from './BackButton';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderBackButton(props = {}, theme = createTheme()) {
  return render(
    <IntlProvider locale="en">
      <MuiThemeProvider theme={theme}>
        <BackButton onClick={jest.fn()} {...props} />
      </MuiThemeProvider>
    </IntlProvider>
  );
}

describe('BackButton', () => {
  it('calls onClick when the user clicks Go back', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    renderBackButton({ onClick });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled is set', () => {
    renderBackButton({ disabled: true });

    expect(screen.getByRole('button', { name: 'Go back' })).toBeDisabled();
  });

  it('points the arrow left in a left-to-right layout', () => {
    renderBackButton();

    const button = screen.getByRole('button', { name: 'Go back' });
    expect(button).toContainHTML(renderToStaticMarkup(<ArrowBackIcon />));
    expect(button).not.toContainHTML(
      renderToStaticMarkup(<ArrowForwardIcon />)
    );
  });

  it('points the arrow right in a right-to-left layout', () => {
    renderBackButton({}, createTheme({ direction: 'rtl' }));

    const button = screen.getByRole('button', { name: 'Go back' });
    expect(button).toContainHTML(renderToStaticMarkup(<ArrowForwardIcon />));
    expect(button).not.toContainHTML(renderToStaticMarkup(<ArrowBackIcon />));
  });
});
