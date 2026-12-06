import React from 'react';
import { shallow } from 'enzyme';

import AccessViewerNavbar from './AccessViewerNavbar';

const defaultProps = {
  title: 'CIL demo',
  onBackClick: () => {},
  onHomeClick: () => {},
  onLockClick: () => {},
  onCloseClick: () => {}
};

it('exposes a board navigation landmark and the page title as h1', () => {
  const wrapper = shallow(<AccessViewerNavbar {...defaultProps} />);
  const nav = wrapper.find('nav.Navbar');
  const title = wrapper.find('h1.Navbar__title');

  expect(nav).toHaveLength(1);
  expect(nav.prop('aria-label')).toBe('Board navigation');
  expect(title).toHaveLength(1);
  expect(title.text()).toBe('CIL demo');
});
