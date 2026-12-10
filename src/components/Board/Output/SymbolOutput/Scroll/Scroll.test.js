import React from 'react';
import { shallow } from 'enzyme';

import Scroll, { Scroll as ScrollComponent } from './Scroll';

it('renders without crashing', () => {
  shallow(<Scroll />);
});

it('names the output region for assistive technology', () => {
  const wrapper = shallow(<ScrollComponent theme={{ direction: 'ltr' }} />);
  const region = wrapper.find('.Scroll__container');

  expect(region.prop('role')).toBe('region');
  expect(region.prop('aria-label')).toBe('Output phrase');
});
