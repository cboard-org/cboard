import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import CropFreeIcon from '@material-ui/icons/CropFree';
import CardMembershipIcon from '@material-ui/icons/CardMembership';
import DashboardNav from './DashboardNav';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

const sections = [
  {
    key: 'qrCodes',
    label: 'QR codes',
    hint: 'Print, download, share',
    icon: CropFreeIcon
  },
  {
    key: 'plan',
    label: 'Plan',
    hint: 'Your subscription',
    icon: CardMembershipIcon
  }
];

const STORAGE_KEY = 'test-nav-collapsed';

function renderNav(props) {
  render(
    <IntlProvider locale="en">
      <DashboardNav
        sections={sections}
        section="qrCodes"
        onChange={jest.fn()}
        idPrefix="AccessDashboard"
        {...props}
      />
    </IntlProvider>
  );
}

// The permanent and the temporary drawer both render (CSS decides which one
// shows); the docked list is the one the collapse toggle controls.
function dockedList() {
  const toggle = screen.getByRole('button', { expanded: true });
  return within(document.getElementById(toggle.getAttribute('aria-controls')));
}

describe('DashboardNav', () => {
  afterEach(() => {
    window.localStorage.removeItem(STORAGE_KEY);
  });

  it('renders one item per section with its label and hint', () => {
    renderNav();
    const items = dockedList().getAllByRole('button');

    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('QR codes');
    expect(items[0]).toHaveTextContent('Print, download, share');
    expect(items[1]).toHaveTextContent('Plan');
  });

  it('prefixes the item ids so tours can target them', () => {
    renderNav();

    expect(screen.getByRole('button', { expanded: true })).toHaveAttribute(
      'aria-controls',
      'AccessDashboard__nav-list'
    );
    expect(dockedList().getByRole('button', { name: /Plan/ })).toHaveAttribute(
      'id',
      'AccessDashboard__nav-plan'
    );
  });

  it('marks the current section with aria-current', () => {
    renderNav();
    const list = dockedList();

    expect(list.getByRole('button', { name: /QR codes/ })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(list.getByRole('button', { name: /Plan/ })).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('calls onChange with the section key', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderNav({ onChange });

    await user.click(dockedList().getByRole('button', { name: /Plan/ }));

    expect(onChange).toHaveBeenCalledWith('plan');
  });

  it('closes the mobile drawer after choosing a section', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const onMobileClose = jest.fn();
    renderNav({ onChange, onMobileClose, mobileOpen: true });

    // The open mobile drawer is modal and hides the docked one from assistive
    // tech, so this finds only the mobile drawer's item.
    await user.click(screen.getByRole('button', { name: /Plan/ }));

    expect(onChange).toHaveBeenCalledWith('plan');
    expect(onMobileClose).toHaveBeenCalled();
  });

  it('persists the collapsed state under the given storage key', async () => {
    const user = userEvent.setup();
    renderNav({ collapsedStorageKey: STORAGE_KEY });

    await user.click(
      screen.getByRole('button', { name: 'Collapse navigation' })
    );

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('true');
    expect(
      screen.getByRole('button', { name: 'Expand navigation' })
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('restores the collapsed state from storage', () => {
    window.localStorage.setItem(STORAGE_KEY, 'true');
    renderNav({ collapsedStorageKey: STORAGE_KEY });

    expect(
      screen.getByRole('button', { name: 'Expand navigation' })
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not touch storage without a storage key', async () => {
    const user = userEvent.setup();
    renderNav();

    await user.click(
      screen.getByRole('button', { name: 'Collapse navigation' })
    );

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Expand navigation' })
    ).toBeInTheDocument();
  });
});
