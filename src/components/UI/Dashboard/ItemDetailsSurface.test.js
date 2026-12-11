import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import ItemDetailsSurface from './ItemDetailsSurface';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

const setViewport = (matches) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches,
    media: query,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }));
};

const item = {
  selectedKey: 'b1',
  title: 'Comidas',
  meta: ['01/01/2026']
};

const element = (props) => (
  <IntlProvider locale="en">
    <ItemDetailsSurface
      label="Details"
      emptyMessage="Select an item"
      {...item}
      actions={[]}
      busy={false}
      onClose={jest.fn()}
      {...props}
    />
  </IntlProvider>
);

function renderSurface(props) {
  return render(element(props));
}

describe('ItemDetailsSurface', () => {
  afterEach(() => {
    delete window.matchMedia;
  });

  it('renders an inline panel on wide viewports', () => {
    setViewport(false);
    renderSurface();

    const panel = screen.getByRole('complementary', { name: 'Details' });
    expect(within(panel).getByText('01/01/2026')).toBeInTheDocument();
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
  });

  it('titles the panel with the label when nothing is selected', () => {
    setViewport(false);
    renderSurface({ selectedKey: null });

    expect(
      screen.getByRole('heading', { level: 2, name: 'Details' })
    ).toBeInTheDocument();
    expect(screen.getByText('Select an item')).toBeInTheDocument();
  });

  it('renders the details in a bottom sheet on narrow viewports', () => {
    setViewport(true);
    renderSurface();

    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    const sheet = screen.getByRole('presentation');
    expect(
      within(sheet).getByRole('heading', { level: 2, name: 'Comidas' })
    ).toBeInTheDocument();
    // The sheet's anchor is only visible in the Drawer's paper class.
    expect(
      sheet.querySelector('.MuiDrawer-paperAnchorBottom')
    ).toBeInTheDocument();
  });

  it('opens the sheet only when an item is selected', () => {
    setViewport(true);
    const { rerender } = renderSurface({ selectedKey: null });
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument();

    rerender(element());
    expect(screen.getByRole('presentation')).toBeInTheDocument();
  });

  it('closes the sheet from the close button', async () => {
    setViewport(true);
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderSurface({ onClose });

    await user.click(screen.getByRole('button', { name: 'Close details' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('closes on Escape', async () => {
    setViewport(false);
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderSurface({ onClose });

    // Put focus inside the panel ourselves, so this does not lean on the
    // effect that focuses the heading when an item is selected.
    screen.getByRole('button', { name: 'Close details' }).focus();
    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not re-take focus when the selected item data changes', () => {
    setViewport(false);
    const { rerender } = render(
      <>
        <button>Outside</button>
        {element()}
      </>
    );
    const outside = screen.getByRole('button', { name: 'Outside' });

    outside.focus();
    rerender(
      <>
        <button>Outside</button>
        {element({ meta: ['02/01/2026'] })}
      </>
    );

    expect(outside).toHaveFocus();
  });

  it('moves focus into the details when a different item is selected', () => {
    setViewport(false);
    const { rerender } = render(
      <>
        <button>Outside</button>
        {element()}
      </>
    );

    screen.getByRole('button', { name: 'Outside' }).focus();
    rerender(
      <>
        <button>Outside</button>
        {element({ selectedKey: 'b2', title: 'Escuela' })}
      </>
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Escuela' })
    ).toHaveFocus();
  });
});
