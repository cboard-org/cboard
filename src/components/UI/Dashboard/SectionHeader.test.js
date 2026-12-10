import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import SectionHeader from './SectionHeader';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderHeader(props) {
  return render(
    <IntlProvider locale="en">
      <SectionHeader
        title="QR codes"
        hint="Print, download, share"
        chipLabel="3 QR codes"
        {...props}
      />
    </IntlProvider>
  );
}

describe('SectionHeader', () => {
  it('renders the title as a heading with its hint', () => {
    renderHeader();

    expect(
      screen.getByRole('heading', { level: 2, name: 'QR codes' })
    ).toBeInTheDocument();
    expect(screen.getByText('Print, download, share')).toBeInTheDocument();
  });

  it('renders the count chip', () => {
    renderHeader();

    expect(screen.getByText('3 QR codes')).toBeInTheDocument();
  });

  it('omits the chip and hint when not given', () => {
    const { container } = renderHeader({
      chipLabel: undefined,
      hint: undefined
    });

    // The MUI Chip has no role or accessible name, so look for its root class.
    expect(container.querySelector('.MuiChip-root')).not.toBeInTheDocument();
    // An empty hint has no text to query, so check the heading stands alone.
    expect(
      screen.getByRole('heading', { name: 'QR codes' }).parentElement.children
    ).toHaveLength(1);
  });

  it('hides the navigation button without onOpenNav', () => {
    renderHeader();

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('opens the navigation from its button', async () => {
    const user = userEvent.setup();
    const onOpenNav = jest.fn();
    renderHeader({ onOpenNav });

    await user.click(screen.getByRole('button', { name: 'Navigation' }));

    expect(onOpenNav).toHaveBeenCalled();
  });
});
