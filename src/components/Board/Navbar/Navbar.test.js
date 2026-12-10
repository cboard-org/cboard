import React from 'react';
import { shallow } from 'enzyme';

import Navbar, { Navbar as NavbarComponent } from './Navbar';

jest.mock('../Board.messages', () => ({
  boardNavigation: {
    id: 'cboard.components.Board.boardNavigation',
    defaultMessage: 'Board navigation'
  }
}));

const mockBoard = {
  name: 'tewt',
  id: '12345678901234567',
  tiles: [{ id: '1234', loadBoard: '456456456456456456456' }],
  isPublic: false,
  email: 'asd@qwe.com',
  markToUpdate: true
};

const intlStub = { formatMessage: ({ defaultMessage }) => defaultMessage };

describe('NavBar tests', () => {
  const COMPONENT_PROPS = {
    intl: {},
    board: mockBoard,
    userData: { email: 'qa@qa.com' },
    onLockNotify: jest.fn(),
    className: 'string',
    title: 'string',
    disabled: false,
    isLocked: false,
    onBackClick: jest.fn(),
    onLockClick: jest.fn(),
    isScannerActive: false,
    onDeactivateScannerClick: jest.fn()
  };

  it('renders without crashing', () => {
    const wrapper = shallow(<Navbar {...COMPONENT_PROPS} />);
    expect(wrapper).toMatchSnapshot();
  });
  it('renders without crashing locked', () => {
    const props = {
      ...COMPONENT_PROPS,
      isLocked: true
    };
    const wrapper = shallow(<Navbar {...props} />);
    expect(wrapper).toMatchSnapshot();
  });

  it('renders a nav landmark with an accessible name', () => {
    const wrapper = shallow(
      <NavbarComponent
        {...COMPONENT_PROPS}
        intl={intlStub}
        history={{}}
        isLocked
      />
    );
    const nav = wrapper.find('nav');
    expect(nav).toHaveLength(1);
    expect(nav.prop('aria-label')).toBe('Board navigation');
  });

  it('renders the board title as the only h1 when locked', () => {
    const wrapper = shallow(
      <NavbarComponent
        {...COMPONENT_PROPS}
        intl={intlStub}
        history={{}}
        isLocked
        title="My Board"
      />
    );
    expect(wrapper.find('h1.Navbar__title').text()).toBe('My Board');
    expect(wrapper.find('h2')).toHaveLength(0);
  });
});
