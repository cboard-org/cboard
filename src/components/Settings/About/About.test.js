import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import About from './About.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderAbout(history = { goBack: jest.fn() }) {
  render(
    <IntlProvider locale="en">
      <About history={history} />
    </IntlProvider>
  );
  return history;
}

describe('About', () => {
  it('shows the title, intro and license section', () => {
    renderAbout();

    expect(screen.getByRole('heading', { name: 'About' })).toBeInTheDocument();
    expect(
      screen.getByText(/Cboard is an augmentative and alternative/)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'License' })
    ).toBeInTheDocument();
  });

  it('links to the project and its licenses in a new tab', () => {
    renderAbout();

    const links = {
      'Cboard Github': 'https://github.com/cboard-org/cboard/',
      GPLv3: 'https://github.com/shayc/cboard/blob/master/LICENSE',
      'CC BY-SA': 'https://creativecommons.org/licenses/by-sa/2.0/uk/',
      'Creative Commons License BY-NC-SA': 'https://arasaac.org/terms-of-use/'
    };
    Object.entries(links).forEach(([name, href]) => {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute('href', href);
      expect(link).toHaveAttribute('target', '_blank');
    });
  });

  it('shows the Cboard logo and the sponsor logos', () => {
    renderAbout();

    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      '/images/logo-violet.svg'
    );
    expect(screen.getByRole('img', { name: 'UNICEF' })).toHaveAttribute(
      'src',
      '/images/sponsers/unicef.png'
    );
    expect(screen.getByRole('img', { name: 'Microsoft' })).toHaveAttribute(
      'src',
      '/images/sponsers/microsoft.png'
    );
  });

  it('goes back when the back button is clicked', async () => {
    const user = userEvent.setup();
    const history = renderAbout();

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(history.goBack).toHaveBeenCalledTimes(1);
  });
});
