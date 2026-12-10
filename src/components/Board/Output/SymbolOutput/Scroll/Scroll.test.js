import React from 'react';
import { shallow } from 'enzyme';

import Scroll, { Scroll as ScrollComponent } from './Scroll';

it('renders without crashing', () => {
  shallow(<Scroll />);
});

it('passes aria-label to the focusable scroll container', () => {
  const wrapper = shallow(
    <ScrollComponent
      theme={{ direction: 'ltr' }}
      aria-label="Selected symbols"
    />
  );
  expect(wrapper.find('.Scroll__container').prop('aria-label')).toBe(
    'Selected symbols'
  );
});
